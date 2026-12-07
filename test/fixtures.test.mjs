import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { scan, RULES } from "../src/index.mjs";

const fixture = (name) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

test("slop fixtures trigger every rule", () => {
  const result = scan([fixture("slop")]);
  const fired = new Set(result.findings.map((f) => f.rule));
  const missing = RULES.filter((r) => r.category !== "design").map((r) => r.id).filter((id) => !fired.has(id));
  assert.deepEqual(missing, [], `rules that never fired: ${missing.join(", ")}`);
});

test("slop fixtures produce the expected counts", () => {
  const { byRule } = scan([fixture("slop")]);
  const counts = Object.fromEntries(Object.entries(byRule).map(([id, v]) => [id, v.count]));
  assert.deepEqual(counts, {
    "narrating-comment": 6,
    "double-cast": 1,
    "conflicting-classes": 2,
    "async-without-await": 2,
    "swallowed-error": 2,
    "needless-use-client": 1,
    "any-type": 2,
    "react-fc": 1,
    "derived-state-effect": 1,
    "fetch-in-effect": 1,
    "exhaustive-deps-disabled": 1,
    "trivial-memo": 1,
    "console-log": 1,
    "single-child-fragment": 1,
    "arbitrary-scale-value": 2,
    "redundant-default-class": 2,
    "repeated-arbitrary-color": 3,
    "inline-style-with-tailwind": 1,
    "div-button": 1,
    "trivial-callback-wrapper": 1,
    "index-key": 1,
    "unused-react-import": 1,
  });
});

test("clean fixtures produce no findings", () => {
  const result = scan([fixture("clean")]);
  assert.deepEqual(
    result.findings.map((f) => `${f.rule} ${f.file}:${f.line}`),
    [],
  );
});

test("--rules and --disable filter rules", () => {
  const only = scan([fixture("slop")], { rules: ["any-type"] });
  assert.ok(only.findings.every((f) => f.rule === "any-type"));
  const without = scan([fixture("slop")], { disable: ["any-type"] });
  assert.ok(without.findings.every((f) => f.rule !== "any-type"));
});

test("score is the sum of weights", () => {
  const result = scan([fixture("slop")]);
  assert.equal(result.score, result.findings.reduce((s, f) => s + f.weight, 0));
});
