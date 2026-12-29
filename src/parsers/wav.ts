import type { AssetReport, BudgetConfig, Finding } from '../types.js';

export interface WavInfo {
  audioFormat: number;
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
}

export function parseWavBuffer(buf: Buffer): WavInfo {
  if (
    buf.length < 44 ||
    buf.toString('ascii', 0, 4) !== 'RIFF' ||
    buf.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    throw new Error('Invalid RIFF/WAVE header');
  }

  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;

    if (chunkId === 'fmt ') {
      if (chunkSize < 16 || dataStart + 16 > buf.length) {
        throw new Error('Truncated WAV fmt chunk');
      }
      const audioFormat = buf.readUInt16LE(dataStart);
      const channels = buf.readUInt16LE(dataStart + 2);
      const sampleRate = buf.readUInt32LE(dataStart + 4);
      const bitsPerSample = buf.readUInt16LE(dataStart + 14);
      return { audioFormat, channels, sampleRate, bitsPerSample };
    }

    // RIFF chunks are word-aligned (padded to even byte boundary)
    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  throw new Error('WAV missing fmt chunk');
}

function channelLabel(channels: number): string {
  if (channels === 1) return 'mono';
  if (channels === 2) return 'stereo';
  return `${channels}ch`;
}

export function lintWavBuffer(
  relPath: string,
  buf: Buffer,
  config: BudgetConfig,
): AssetReport {
  try {
    const info = parseWavBuffer(buf);
    const findings: Finding[] = [];

    const badSampleRate = info.sampleRate > config.audio.max_sample_rate;
    const badBitDepth = info.bitsPerSample > config.audio.max_bit_depth;
    const badChannels = config.audio.require_mono && info.channels > 1;

    if (badSampleRate || badBitDepth || badChannels) {
      const expectedParts: string[] = [];
      if (config.audio.require_mono) expectedParts.push('mono');
      expectedParts.push(`<= ${config.audio.max_sample_rate} Hz`);
      expectedParts.push(`${config.audio.max_bit_depth}-bit`);

      findings.push({
        rule: 'audio/wav-spec',
        severity: 'warn',
        message: `${channelLabel(info.channels)} ${info.sampleRate} Hz ${info.bitsPerSample}-bit (expected ${expectedParts.join(' ')})`,
      });
    }

    return {
      file: relPath,
      kind: 'audio',
      status: findings.some((f) => f.severity === 'fail')
        ? 'fail'
        : findings.length > 0
          ? 'warn'
          : 'pass',
      findings,
      metrics: {
        channels: info.channels,
        sampleRate: info.sampleRate,
        bitDepth: info.bitsPerSample,
      },
    };
  } catch (err) {
    return {
      file: relPath,
      kind: 'audio',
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
