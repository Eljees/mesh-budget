import type { OutputFormat, ScanReport } from './types.js';

const RULE_COL_WIDTH = 22;

function padRule(rule: string): string {
  const tag = `[${rule}]`;
  return tag.padEnd(RULE_COL_WIDTH, ' ');
}

export function formatTextReport(report: ScanReport): string {
  const lines: string[] = [];
  const fileLabel = report.summary.totalFiles === 1 ? 'file' : 'files';
  lines.push(
    `mesh-budget v${report.version} — scanning ${report.target} (${report.summary.totalFiles} ${fileLabel})`,
  );

  for (const asset of report.assets) {
    if (asset.status === 'pass') continue;
    lines.push('');
    const badge = asset.status === 'fail' ? 'FAIL' : 'WARN';
    lines.push(`${badge}  ${asset.file}`);
    for (const f of asset.findings) {
      lines.push(`      ${padRule(f.rule)} ${f.message}`);
    }
  }

  if (report.globalFindings.length > 0) {
    lines.push('');
    lines.push('FAIL  <project total>');
    for (const f of report.globalFindings) {
      lines.push(`      ${padRule(f.rule)} ${f.message}`);
    }
  }

  const { failed, warned, passed, exitCode } = report.summary;
  const warnWord = warned === 1 ? 'warning' : 'warnings';
  lines.push('');
  lines.push(
    `Result: ${failed} failed, ${warned} ${warnWord}, ${passed} passed (exit code ${exitCode})`,
  );

  return lines.join('\n');
}

export function formatJsonReport(report: ScanReport): string {
  return JSON.stringify(report, null, 2);
}

export function formatGithubReport(report: ScanReport): string {
  const lines: string[] = [];
  for (const asset of report.assets) {
    for (const f of asset.findings) {
      const level = f.severity === 'fail' ? 'error' : 'warning';
      lines.push(`::${level} file=${asset.file},title=${f.rule}::${f.message}`);
    }
  }
  for (const f of report.globalFindings) {
    const level = f.severity === 'fail' ? 'error' : 'warning';
    lines.push(`::${level} title=${f.rule}::${f.message}`);
  }
  if (lines.length === 0) {
    lines.push(
      `::notice title=mesh-budget::All ${report.summary.totalFiles} assets passed budget checks (${report.summary.totalVramMb.toFixed(2)} MB total VRAM).`,
    );
  }
  return lines.join('\n');
}

export function formatReport(report: ScanReport, format: OutputFormat): string {
  if (format === 'json') return formatJsonReport(report);
  if (format === 'github') return formatGithubReport(report);
  return formatTextReport(report);
}
