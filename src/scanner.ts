import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { VERSION } from './config.js';
import { lintGltfBuffer } from './parsers/gltf.js';
import { lintImageBuffer } from './parsers/image.js';
import { lintWavBuffer } from './parsers/wav.js';
import type { AssetReport, BudgetConfig, Finding, ScanReport } from './types.js';

const SKIP_DIRS = new Set(['.git', 'node_modules', '.import', 'Library']);

const SUPPORTED_EXTENSIONS = new Set([
  '.glb',
  '.gltf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.wav',
]);

function toPosixPath(p: string): string {
  return p.replace(/\\/g, '/');
}

function collectFiles(rootDir: string): string[] {
  const results: string[] = [];

  function walk(dir: string): void {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(join(dir, entry.name));
      } else if (entry.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        if (SUPPORTED_EXTENSIONS.has(ext)) {
          results.push(join(dir, entry.name));
        }
      }
    }
  }

  walk(rootDir);
  results.sort((a, b) => toPosixPath(a).localeCompare(toPosixPath(b)));
  return results;
}

function lintSingleFile(absPath: string, relPath: string, config: BudgetConfig): AssetReport {
  const ext = extname(absPath).toLowerCase();
  const buf = readFileSync(absPath);

  if (ext === '.glb' || ext === '.gltf') {
    return lintGltfBuffer(relPath, buf, ext === '.glb', config);
  }
  if (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp') {
    return lintImageBuffer(relPath, buf, config);
  }
  return lintWavBuffer(relPath, buf, config);
}

export function scanDirectory(targetPath: string, config: BudgetConfig): ScanReport {
  const absTarget = resolve(targetPath);
  const stat = statSync(absTarget);

  const files: { abs: string; rel: string }[] = [];
  if (stat.isDirectory()) {
    for (const abs of collectFiles(absTarget)) {
      files.push({ abs, rel: toPosixPath(relative(absTarget, abs)) });
    }
  } else if (stat.isFile()) {
    const ext = extname(absTarget).toLowerCase();
    if (SUPPORTED_EXTENSIONS.has(ext)) {
      files.push({ abs: absTarget, rel: toPosixPath(targetPath) });
    }
  } else {
    throw new Error(`Target is neither a file nor directory: ${targetPath}`);
  }

  const assets: AssetReport[] = [];
  let totalVramMb = 0;

  for (const f of files) {
    const report = lintSingleFile(f.abs, f.rel, config);
    if (typeof report.metrics.vramMb === 'number') {
      totalVramMb += report.metrics.vramMb;
    }
    assets.push(report);
  }

  const globalFindings: Finding[] = [];
  if (totalVramMb > config.texture.max_total_vram_mb) {
    globalFindings.push({
      rule: 'tex/vram-budget',
      severity: 'fail',
      message: `Total estimated texture VRAM ${totalVramMb.toFixed(2)} MB exceeds max ${config.texture.max_total_vram_mb.toFixed(2)} MB`,
    });
  }

  let passed = 0;
  let warned = 0;
  let failed = 0;
  for (const asset of assets) {
    if (asset.status === 'fail') failed++;
    else if (asset.status === 'warn') warned++;
    else passed++;
  }

  const hasFailure = failed > 0 || globalFindings.some((f) => f.severity === 'fail');

  return {
    version: VERSION,
    target: targetPath,
    config,
    assets,
    globalFindings,
    summary: {
      totalFiles: assets.length,
      passed,
      warned,
      failed,
      totalVramMb: Number(totalVramMb.toFixed(4)),
      exitCode: hasFailure ? 1 : 0,
    },
  };
}
