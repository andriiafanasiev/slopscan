const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : String(text));
const dim = paint(2);
const bold = paint(1);
const red = paint(31);
const yellow = paint(33);
const cyan = paint(36);
const green = paint(32);

const weightColor = (w) => (w >= 3 ? red : w === 2 ? yellow : dim);

export function formatPretty(result, { summaryOnly = false } = {}) {
  const out = [];
  out.push(`${bold("slopscan")} ${dim(`v${result.version}`)} ${dim("·")} ${result.files} files ${dim("·")} ${result.lines.toLocaleString("en-US")} lines`);
  out.push("");

  if (!summaryOnly) {
    let currentFile = null;
    for (const f of result.findings) {
      if (f.file !== currentFile) {
        if (currentFile !== null) out.push("");
        out.push(cyan(f.file));
        currentFile = f.file;
      }
      const loc = dim(`${f.line}:${f.column}`.padEnd(8));
      const rule = weightColor(f.weight)(f.rule.padEnd(28));
      out.push(`  ${loc}${rule}${f.message}`);
      if (f.suggestion) out.push(`  ${" ".repeat(36)}${green("→")} ${f.suggestion}`);
    }
    if (result.findings.length) out.push("");
  }

  const rows = Object.entries(result.byRule).sort((a, b) => b[1].count * b[1].weight - a[1].count * a[1].weight);
  if (rows.length) {
    out.push(bold("By rule"));
    for (const [rule, { count, weight }] of rows) {
      out.push(`  ${weightColor(weight)(rule.padEnd(28))}${String(count).padStart(4)}  ${dim(`× ${weight}`)}`);
    }
    out.push("");
  }

  for (const e of result.errors) out.push(red(`parse error in ${e.file}: ${e.error}`));

  if (result.findings.length === 0) {
    out.push(green("No slop found."));
  } else {
    out.push(
      `${bold("Findings")} ${result.findings.length}  ${dim("·")}  ${bold("Slop score")} ${result.score}  ${dim("·")}  ${bold("Density")} ${result.density} ${dim("per 1k lines")}`,
    );
  }
  return out.join("\n");
}

export function formatJson(result) {
  return JSON.stringify(result, null, 2);
}
