import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan } from "../src/index.mjs";

function scanSource(source, name = "Component.tsx") {
  const dir = mkdtempSync(join(tmpdir(), "slopscan-"));
  writeFileSync(join(dir, name), source);
  return scan([dir], { cwd: dir });
}

test("slopscan-ignore-next-line suppresses all rules on the next line", () => {
  const { findings } = scanSource(`// slopscan-ignore-next-line\nconst a: any = 1;\nexport { a };\n`);
  assert.equal(findings.length, 0);
});

test("slopscan-ignore-next-line with a rule id only suppresses that rule", () => {
  const src = `// slopscan-ignore-next-line console-log\nconsole.log((1 as unknown as any));\n`;
  const rules = scanSource(src).findings.map((f) => f.rule).sort();
  assert.deepEqual(rules, ["any-type", "double-cast"]);
});

test("slopscan-ignore-file skips the whole file", () => {
  const { findings } = scanSource(`// slopscan-ignore-file\nconst a: any = 1;\nconsole.log(a);\n`);
  assert.equal(findings.length, 0);
});

test("static placeholder lists may use the index as key", () => {
  const src = `export function S() {\n  return <ul>{Array(6).fill(0).map((_, i) => <li key={i} />)}</ul>;\n}\n`;
  assert.equal(scanSource(src).findings.filter((f) => f.rule === "index-key").length, 0);
});

test("use client wrapper around a third-party library is kept", () => {
  const src = `"use client";\nimport { ThemeProvider as P } from "next-themes";\nexport function ThemeProvider(props: { children: React.ReactNode }) {\n  return <P>{props.children}</P>;\n}\n`;
  assert.equal(scanSource(src).findings.filter((f) => f.rule === "needless-use-client").length, 0);
});

test("named `React` import is reported as a build error", () => {
  const src = `import { React, useRef } from "react";\nexport function A() {\n  const r = useRef(null);\n  return <div ref={r} />;\n}\n`;
  const hits = scanSource(src).findings.filter((f) => f.rule === "unused-react-import");
  assert.equal(hits.length, 1);
  assert.match(hits[0].message, /breaks the build/);
});

test("leading-* next to a font size is not a conflict", () => {
  const src = `export const P = () => <p className="leading-[1.7] text-base md:text-lg">x</p>;\n`;
  assert.equal(scanSource(src).findings.filter((f) => f.rule === "conflicting-classes").length, 0);
});

test("style with clamp() or var() is not flagged", () => {
  const src = `export const H = () => <h1 className="font-bold" style={{ fontSize: "clamp(28px, 3.5vw, 48px)" }}>x</h1>;\n`;
  assert.equal(scanSource(src).findings.filter((f) => f.rule === "inline-style-with-tailwind").length, 0);
});

test(".ts files are scanned without JSX rules crashing", () => {
  const { findings } = scanSource(`"use client";\nexport const x = 1 as unknown as string;\n`, "util.ts");
  assert.deepEqual(findings.map((f) => f.rule).sort(), ["double-cast", "needless-use-client"]);
});
