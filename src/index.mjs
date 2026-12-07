import { readFileSync } from "node:fs";
import { relative, extname } from "node:path";
import { parse, Lang } from "@ast-grep/napi";
import react from "./rules/react.mjs";
import next from "./rules/next.mjs";
import typescript from "./rules/typescript.mjs";
import general from "./rules/general.mjs";
import tailwind, { collectClassStrings } from "./rules/tailwind.mjs";
import design from "./rules/design.mjs";
import { collectFiles, detectProject } from "./files.mjs";
import { position, snippet } from "./util.mjs";

export const RULES = [...react, ...next, ...typescript, ...general, ...tailwind, ...design];
export const VERSION = "0.1.0";

const languageFor = (file) => ([".ts", ".mts", ".cts"].includes(extname(file)) ? Lang.TypeScript : Lang.Tsx);

function isSuppressed(lines, line, ruleId) {
  const matches = (text, marker) => {
    const idx = text.indexOf(marker);
    if (idx === -1) return false;
    const rest = text.slice(idx + marker.length).replace(/\*\/|\}/g, " ").trim();
    return rest === "" || rest.split(/[\s,]+/).includes(ruleId);
  };
  return matches(lines[line - 1] ?? "", "slopscan-ignore-line") ||
    matches(lines[line - 2] ?? "", "slopscan-ignore-next-line");
}

/**
 * Scan files or directories.
 * @returns {{ version, root, files, lines, findings, score, density, byRule }}
 */
export function scan(paths, options = {}) {
  const { rules: only, disable = [], includeTests = false, ignore = [], cwd = process.cwd(), design = false } = options;
  // Design rules change how a site looks when fixed, so they are opt-in (design: true or "only").
  const inScope = (r) =>
    only ? only.includes(r.id) : design === "only" ? r.category === "design" : design ? true : r.category !== "design";
  const active = RULES.filter((r) => inScope(r) && !disable.includes(r.id));
  const files = collectFiles(paths, { includeTests, ignore });
  const project = detectProject(paths[0] ?? cwd);
  const raw = new Map(active.map((r) => [r.id, []]));
  let totalLines = 0;
  const errors = [];

  for (const file of files) {
    const src = readFileSync(file, "utf8");
    const lines = src.split("\n");
    totalLines += lines.length;
    if (lines.slice(0, 5).some((l) => l.includes("slopscan-ignore-file"))) continue;
    let root;
    try {
      root = parse(languageFor(file), src).root();
    } catch (error) {
      errors.push({ file: relative(cwd, file), error: String(error) });
      continue;
    }
    const isTsx = languageFor(file) === Lang.Tsx;
    const ctx = { root, src, lines, file, project, isTsx, jsxRuntime: project.jsxRuntime, classStrings: collectClassStrings(root, isTsx) };
    for (const rule of active) {
      if (rule.jsx && !isTsx) continue;
      for (const hit of rule.check(ctx)) {
        const pos = position(hit.node);
        if (isSuppressed(lines, pos.line, rule.id)) continue;
        raw.get(rule.id).push({
          rule: rule.id,
          category: rule.category,
          weight: rule.weight,
          file: relative(cwd, file),
          ...pos,
          message: hit.message ?? rule.message,
          snippet: snippet(hit.node),
          ...(hit.suggestion ? { suggestion: hit.suggestion } : {}),
          ...(hit.pending ? { pending: hit.pending, token: hit.token } : {}),
        });
      }
    }
  }

  const findings = [];
  for (const rule of active) {
    const list = raw.get(rule.id);
    findings.push(...(rule.finalize ? rule.finalize(list) : list));
  }
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column);

  const byRule = {};
  for (const f of findings) {
    byRule[f.rule] ??= { count: 0, weight: f.weight, category: f.category };
    byRule[f.rule].count++;
  }
  const score = findings.reduce((sum, f) => sum + f.weight, 0);
  return {
    version: VERSION,
    project,
    files: files.length,
    lines: totalLines,
    findings,
    score,
    density: totalLines ? Math.round((score / totalLines) * 10000) / 10 : 0,
    byRule,
    errors,
  };
}
