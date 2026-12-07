import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { scan, RULES } from "../src/index.mjs";

const fixture = (name) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
const designRules = RULES.filter((r) => r.category === "design").map((r) => r.id);

test("design rules are off by default", () => {
  const result = scan([fixture("design-slop")]);
  assert.ok(result.findings.every((f) => f.category !== "design"));
});

test("design-slop fixture triggers every design rule", () => {
  const { findings } = scan([fixture("design-slop")], { design: "only" });
  const fired = new Set(findings.map((f) => f.rule));
  assert.deepEqual(designRules.filter((id) => !fired.has(id)), []);
});

test("design-clean fixture has no design or code findings", () => {
  const { findings } = scan([fixture("design-clean")], { design: true });
  assert.deepEqual(findings.map((f) => `${f.rule} ${f.line}`), []);
});

test("design: true runs code and design rules together", () => {
  const { findings } = scan([fixture("slop"), fixture("design-slop")], { design: true });
  const categories = new Set(findings.map((f) => f.category));
  assert.ok(categories.has("design") && categories.has("react"));
});
