#!/usr/bin/env node
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { scan, RULES, VERSION } from "../src/index.mjs";
import { formatJson, formatPretty } from "../src/report.mjs";

const HELP = `slopscan ${VERSION}
Find AI-generated slop in React, Next.js, TypeScript and Tailwind code.

Usage
  slopscan [paths...] [options]

Options
  --json                 Print machine-readable JSON (for agents and CI)
  --summary              Only print the per-rule summary and the score
  --rules <ids>          Only run these rules (comma-separated)
  --disable <ids>        Skip these rules (comma-separated)
  --ignore <parts>       Skip paths containing any of these strings (comma-separated)
  --design               Also run design rules (AI-looking UI: purple gradients, gradient text, emoji icons, ...)
  --design-only          Only run design rules
  --include-tests        Also scan *.test.*, *.spec.*, *.stories.* files
  --max-score <n>        Exit with code 1 if the slop score is above n (for CI)
  --list-rules           Print all rules and exit
  -v, --version          Print version
  -h, --help             Show this help

Suppress a finding
  // slopscan-ignore-next-line [rule-id]
  // slopscan-ignore-line [rule-id]
  // slopscan-ignore-file          (in the first 5 lines)
`;

const list = (value) => (value ? value.split(",").map((s) => s.trim()).filter(Boolean) : undefined);

let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: "boolean" },
      summary: { type: "boolean" },
      rules: { type: "string" },
      disable: { type: "string" },
      ignore: { type: "string" },
      "include-tests": { type: "boolean" },
      design: { type: "boolean" },
      "design-only": { type: "boolean" },
      "max-score": { type: "string" },
      "list-rules": { type: "boolean" },
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
    },
  });
} catch (error) {
  console.error(`${error.message}\n\n${HELP}`);
  process.exit(2);
}

const { values, positionals } = args;
if (values.help) {
  console.log(HELP);
  process.exit(0);
}
if (values.version) {
  console.log(VERSION);
  process.exit(0);
}
if (values["list-rules"]) {
  for (const r of RULES) console.log(`${r.id.padEnd(28)}${r.category.padEnd(12)}weight ${r.weight}  ${r.message}`);
  process.exit(0);
}

const known = new Set(RULES.map((r) => r.id));
const unknown = [...(list(values.rules) ?? []), ...(list(values.disable) ?? [])].filter((id) => !known.has(id));
if (unknown.length) {
  console.error(`Unknown rule(s): ${unknown.join(", ")}. Run --list-rules to see all rules.`);
  process.exit(2);
}

const paths = positionals.length ? positionals : ["."];
const missing = paths.filter((p) => !existsSync(p));
if (missing.length) {
  console.error(`Path not found: ${missing.join(", ")}`);
  process.exit(2);
}

const result = scan(paths, {
  rules: list(values.rules),
  disable: list(values.disable),
  ignore: list(values.ignore),
  includeTests: values["include-tests"],
  design: values["design-only"] ? "only" : Boolean(values.design),
});

console.log(values.json ? formatJson(result) : formatPretty(result, { summaryOnly: values.summary }));

const maxScore = values["max-score"] === undefined ? null : Number(values["max-score"]);
if (maxScore !== null && result.score > maxScore) process.exit(1);
