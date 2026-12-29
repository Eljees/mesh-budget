import type { AssetReport, BudgetConfig, Finding } from '../types.js';

export interface ImageInfo {
  format: 'png' | 'jpeg' | 'webp';
  width: number;
  height: number;
  bitDepth?: number;
  colorType?: number;
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MIPMAP_FACTOR = 1.333;
const BYTES_PER_PIXEL_RGBA = 4;

export function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

export function estimateVramMb(width: number, height: number): number {
  return (width * height * BYTES_PER_PIXEL_RGBA * MIPMAP_FACTOR) / (1024 * 1024);
}

function parsePng(buf: Buffer): ImageInfo {
  if (buf.length < 26 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature');
  }
  const chunkType = buf.toString('ascii', 12, 16);
  if (chunkType !== 'IHDR') {
    throw new Error(`Expected PNG IHDR chunk, found "${chunkType}"`);
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf.readUInt8(24);
  const colorType = buf.readUInt8(25);
  if (width === 0 || height === 0) {
    throw new Error('Invalid PNG dimensions (zero)');
  }
  return { format: 'png', width, height, bitDepth, colorType };
}

function parseJpeg(buf: Buffer): ImageInfo {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error('Invalid JPEG SOI header');
  }
  let offset = 2;
  while (offset + 1 < buf.length) {
    while (offset < buf.length && buf[offset] !== 0xff) offset++;
    while (offset < buf.length && buf[offset] === 0xff) offset++;
    if (offset >= buf.length) break;

    const marker = buf[offset++];
    // Standalone markers without payload length (RST0..RST7, SOI, EOI, TEM)
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      if (marker === 0xd9) break;
      continue;
    }
    if (offset + 2 > buf.length) break;
    const segmentLen = buf.readUInt16BE(offset);
    if (segmentLen < 2 || offset + segmentLen > buf.length) {
      throw new Error('Truncated JPEG marker segment');
    }

    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof) {
      if (segmentLen < 7) throw new Error('Truncated JPEG SOF segment');
      const bitDepth = buf.readUInt8(offset + 2);
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      if (width === 0 || height === 0) throw new Error('Invalid JPEG dimensions');
      return { format: 'jpeg', width, height, bitDepth };
    }

    offset += segmentLen;
  }
  throw new Error('No JPEG SOF frame header found');
}

function parseWebp(buf: Buffer): ImageInfo {
  if (
    buf.length < 30 ||
    buf.toString('ascii', 0, 4) !== 'RIFF' ||
    buf.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    throw new Error('Invalid WebP RIFF header');
  }

  const chunkType = buf.toString('ascii', 12, 16);
  const payload = 20;

  if (chunkType === 'VP8X') {
    const width = 1 + (buf[payload + 4] | (buf[payload + 5] << 8) | (buf[payload + 6] << 16));
    const height = 1 + (buf[payload + 7] | (buf[payload + 8] << 8) | (buf[payload + 9] << 16));
    return { format: 'webp', width, height };
  }

  if (chunkType === 'VP8 ') {
    if (buf[payload + 3] !== 0x9d || buf[payload + 4] !== 0x01 || buf[payload + 5] !== 0x2a) {
      throw new Error('Invalid WebP VP8 keyframe signature');
    }
    const width = buf.readUInt16LE(payload + 6) & 0x3fff;
    const height = buf.readUInt16LE(payload + 8) & 0x3fff;
    return { format: 'webp', width, height };
  }

  if (chunkType === 'VP8L') {
    if (buf[payload] !== 0x2f) {
      throw new Error('Invalid WebP VP8L signature');
    }
    const bits = buf.readUInt32LE(payload + 1);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return { format: 'webp', width, height };
  }

  throw new Error(`Unsupported WebP chunk "${chunkType}"`);
}

export function parseImageBuffer(buf: Buffer): ImageInfo {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIG)) {
    return parsePng(buf);
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8) {
    return parseJpeg(buf);
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return parseWebp(buf);
  }
  throw new Error('Unsupported or corrupted image header');
}

export function evaluateImageFindings(
  info: ImageInfo,
  config: BudgetConfig,
  labelPrefix = '',
): { findings: Finding[]; vramMb: number } {
  const findings: Finding[] = [];
  const prefix = labelPrefix ? `${labelPrefix}: ` : '';

  if (
    config.texture.require_power_of_two &&
    (!isPowerOfTwo(info.width) || !isPowerOfTwo(info.height))
  ) {
    findings.push({
      rule: 'tex/non-power-of-two',
      severity: 'fail',
      message: `${prefix}${info.width}x${info.height} is not power-of-two`,
    });
  }

  const vramMb = estimateVramMb(info.width, info.height);
  if (vramMb > config.texture.max_vram_mb_per_asset) {
    findings.push({
      rule: 'tex/vram-budget',
      severity: 'fail',
      message: `${prefix}${vramMb.toFixed(2)} MB estimated exceeds max ${config.texture.max_vram_mb_per_asset.toFixed(2)} MB`,
    });
  }

  return { findings, vramMb };
}

export function lintImageBuffer(
  relPath: string,
  buf: Buffer,
  config: BudgetConfig,
): AssetReport {
  try {
    const info = parseImageBuffer(buf);
    const { findings, vramMb } = evaluateImageFindings(info, config);
    return {
      file: relPath,
      kind: 'texture',
      status: findings.some((f) => f.severity === 'fail')
        ? 'fail'
        : findings.length > 0
          ? 'warn'
          : 'pass',
      findings,
      metrics: {
        width: info.width,
        height: info.height,
        vramMb: Number(vramMb.toFixed(4)),
      },
    };
  } catch (err) {
    return {
      file: relPath,
      kind: 'texture',
      status: 'fail',
      findings: [
        {
          rule: 'asset/parse-error',
          severity: 'fail',
          message: err instanceof Error ? err.message : String(err),
        },
      ],
      metrics: {},
    };
  }
}
