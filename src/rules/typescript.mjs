import { hasDirective, named } from "../util.mjs";

const anyType = {
  id: "any-type",
  category: "typescript",
  weight: 2,
  message: "`any` disables type checking; use the real type or `unknown` and narrow",
  check({ root }) {
    return root.findAll({ rule: { kind: "predefined_type", regex: "^any$" } }).map((node) => ({ node }));
  },
};

const doubleCast = {
  id: "double-cast",
  category: "typescript",
  weight: 2,
  message: "`as unknown as` forces a type; fix the source type or validate at runtime",
  check({ root }) {
    const out = [];
    for (const outer of root.findAll({ rule: { kind: "as_expression" } })) {
      const inner = named(outer)[0];
      if (inner?.kind() !== "as_expression") continue;
      const innerType = named(inner)[1];
      if (innerType?.text() === "unknown") out.push({ node: outer });
    }
    return out;
  },
};

const FRAMEWORK_ASYNC = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|generateMetadata|generateStaticParams|generateViewport|generateImageMetadata|generateSitemaps|sitemap|robots|manifest|middleware|proxy|loader|action)$/;
const FUNCTION_RULE = {
  any: [
    { kind: "function_declaration" },
    { kind: "function_expression" },
    { kind: "arrow_function" },
    { kind: "method_definition" },
  ],
};

function functionName(fn) {
  const own = fn.field("name");
  if (own) return own.text();
  const parent = fn.parent();
  if (parent?.kind() === "variable_declarator") return parent.field("name")?.text() ?? null;
  return null;
}

const asyncWithoutAwait = {
  id: "async-without-await",
  category: "typescript",
  weight: 1,
  message: "async function never awaits; drop `async`",
  check({ root }) {
    if (hasDirective(root, "use server")) return [];
    const out = [];
    for (const fn of root.findAll({ rule: FUNCTION_RULE })) {
      if (!fn.children().some((c) => c.kind() === "async")) continue;
      const body = fn.field("body");
      if (!body) continue;
      if (/["']use server["']/.test(body.text())) continue;
      if (/\bawait\b|\byield\b/.test(body.text())) continue;
      const name = functionName(fn);
      if (name && FRAMEWORK_ASYNC.test(name)) continue;
      // Callbacks passed as arguments often must return a Promise (tests, framework hooks).
      if (fn.parent()?.kind() === "arguments") continue;
      // Callbacks in config objects (next-auth callbacks, route configs) follow the framework's contract.
      if (fn.parent()?.kind() === "object" || fn.parent()?.kind() === "pair") continue;
      // An explicit Promise return type means the async contract is intentional.
      if (/^:\s*Promise</.test(fn.field("return_type")?.text() ?? "")) continue;
      out.push({ node: fn });
    }
    return out;
  },
};

export default [anyType, doubleCast, asyncWithoutAwait];
