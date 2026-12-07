import { ancestors, attributeValue, jsxAttributes, jsxName, named, namedNoComments } from "../util.mjs";

const EFFECT = { any: [{ pattern: "useEffect($CB, $DEPS)" }, { pattern: "React.useEffect($CB, $DEPS)" }] };
const MEMO = { any: [{ pattern: "useMemo($FN, $DEPS)" }, { pattern: "React.useMemo($FN, $DEPS)" }] };
const FUNCTION_KINDS = new Set(["arrow_function", "function_expression"]);

function effectBodyStatements(callback) {
  const body = callback.field("body");
  if (!body) return [];
  return body.kind() === "statement_block" ? namedNoComments(body) : [body];
}

function setterCall(statement) {
  const expr = statement.kind() === "expression_statement" ? named(statement)[0] : statement;
  if (!expr || expr.kind() !== "call_expression") return null;
  const fn = expr.field("function");
  if (!fn || fn.kind() !== "identifier" || !/^set[A-Z]/.test(fn.text())) return null;
  const args = named(expr.field("arguments"));
  if (args.length !== 1) return null;
  const [arg] = args;
  if (FUNCTION_KINDS.has(arg.kind())) return null; // updater function, not derived
  if (["true", "false", "null", "undefined"].includes(arg.kind())) return null; // mounted flags, resets
  if (/\b(await|fetch|setTimeout|setInterval|Date\.now|Math\.random)\b/.test(arg.text())) return null;
  return fn.text();
}

const derivedStateEffect = {
  id: "derived-state-effect",
  category: "react",
  weight: 3,
  message: "useEffect only copies derived values into state; compute them during render",
  check({ root, src }) {
    const out = [];
    for (const call of root.findAll({ rule: EFFECT })) {
      const cb = call.getMatch("CB");
      const deps = call.getMatch("DEPS");
      if (!cb || !FUNCTION_KINDS.has(cb.kind())) continue;
      if (!deps || deps.kind() !== "array" || named(deps).length === 0) continue;
      const statements = effectBodyStatements(cb);
      if (statements.length === 0) continue;
      const setters = statements.map(setterCall);
      if (setters.some((s) => s === null)) continue;
      // Each setter must come from useState and must not be called anywhere else
      // (if it is, the state is not purely derived).
      const purelyDerived = setters.every((name) => {
        const declaration = new RegExp(`\\[\\s*\\w+\\s*,\\s*${name}\\s*\\]\\s*=\\s*(React\\.)?useState`);
        if (!declaration.test(src)) return false;
        const calls = src.match(new RegExp(`\\b${name}\\s*\\(`, "g"))?.length ?? 0;
        const rest = src.replace(call.text(), "").replace(declaration, "");
        const passedAround = new RegExp(`[^.\\w]${name}\\s*[,)}\\]]`).test(rest);
        return calls === setters.filter((s) => s === name).length && !passedAround;
      });
      if (!purelyDerived) continue;
      out.push({ node: call });
    }
    return out;
  },
};

const fetchInEffect = {
  id: "fetch-in-effect",
  category: "react",
  weight: 2,
  message: "data fetching inside useEffect; use a server component or the project's data library",
  check({ root }) {
    const out = [];
    for (const call of root.findAll({ rule: EFFECT })) {
      const cb = call.getMatch("CB");
      if (!cb) continue;
      const fetchCall = cb.find({
        rule: { any: [{ pattern: "fetch($$$)" }, { pattern: "axios($$$)" }, { pattern: "axios.$M($$$)" }] },
      });
      if (fetchCall) out.push({ node: call });
    }
    return out;
  },
};

const SIMPLE_KINDS = new Set(["identifier", "member_expression", "string", "number", "true", "false", "null"]);

function isTrivialExpression(node) {
  if (SIMPLE_KINDS.has(node.kind())) return true;
  if (node.kind() === "template_string") return !node.find({ rule: { kind: "template_substitution" } });
  if (node.kind() === "unary_expression") return named(node).every((c) => SIMPLE_KINDS.has(c.kind()));
  if (node.kind() === "binary_expression") return named(node).every((c) => SIMPLE_KINDS.has(c.kind()));
  if (node.kind() === "parenthesized_expression") return named(node).every(isTrivialExpression);
  return false;
}

const trivialMemo = {
  id: "trivial-memo",
  category: "react",
  weight: 1,
  message: "useMemo around a trivial expression; use the value directly",
  check({ root }) {
    const out = [];
    for (const call of root.findAll({ rule: MEMO })) {
      const fn = call.getMatch("FN");
      if (!fn || fn.kind() !== "arrow_function") continue;
      let body = fn.field("body");
      if (!body) continue;
      if (body.kind() === "statement_block") {
        const stmts = namedNoComments(body);
        if (stmts.length !== 1 || stmts[0].kind() !== "return_statement") continue;
        body = named(stmts[0])[0];
        if (!body) continue;
      }
      if (isTrivialExpression(body)) out.push({ node: call, suggestion: body.text() });
    }
    return out;
  },
};

const trivialCallbackWrapper = {
  id: "trivial-callback-wrapper",
  jsx: true,
  category: "react",
  weight: 1,
  message: "arrow function only forwards a call with no arguments; pass the handler directly",
  check({ root }) {
    const out = [];
    for (const attr of root.findAll({ rule: { kind: "jsx_attribute" } })) {
      const nameNode = attr.children().find((c) => c.kind() === "property_identifier");
      if (!nameNode || !/^on[A-Z]/.test(nameNode.text())) continue;
      const value = attributeValue(attr);
      if (!value || value.kind() !== "jsx_expression") continue;
      const arrow = named(value)[0];
      if (!arrow || arrow.kind() !== "arrow_function") continue;
      const params = arrow.field("parameters");
      if (!params || named(params).length > 0) continue;
      const body = arrow.field("body");
      if (!body || body.kind() !== "call_expression") continue;
      const fn = body.field("function");
      if (!fn || !["identifier", "member_expression"].includes(fn.kind())) continue;
      if (named(body.field("arguments")).length > 0) continue;
      out.push({ node: attr, suggestion: `${nameNode.text()}={${fn.text()}}` });
    }
    return out;
  },
};

const INDEX_NAMES = /^(i|j|k|idx|index|ind|n)$/;
const UNSTABLE_KEY = /\b(Math\.random|Date\.now|crypto\.randomUUID|uuid|uuidv4|nanoid)\s*\(/;

function isMapIndexParam(identifier) {
  const name = identifier.text();
  for (const anc of ancestors(identifier)) {
    if (!FUNCTION_KINDS.has(anc.kind())) continue;
    const params = named(anc.field("parameters"));
    const second = params[1];
    if (!second) continue;
    const paramName = second.kind() === "required_parameter" ? named(second)[0]?.text() : second.text();
    if (paramName !== name) continue;
    const call = anc.parent()?.parent();
    const callee = call?.kind() === "call_expression" ? call.field("function") : null;
    if (!callee || !/\.(map|flatMap)$/.test(callee.text())) return false;
    // Placeholder lists like Array(6).fill(0).map(...) have nothing better than the index.
    return !/(^|\W)(new\s+)?Array(\.from)?\s*[(.]|\[\s*\.\.\.\s*Array|\.fill\(|\.keys\(\)/.test(callee.text());
  }
  return false;
}

const indexKey = {
  id: "index-key",
  jsx: true,
  category: "react",
  weight: 2,
  message: "list key is the array index or a random value; use a stable id from the item",
  check({ root }) {
    const out = [];
    for (const attr of root.findAll({ rule: { kind: "jsx_attribute" } })) {
      const nameNode = attr.children().find((c) => c.kind() === "property_identifier");
      if (nameNode?.text() !== "key") continue;
      const value = attributeValue(attr);
      if (!value || value.kind() !== "jsx_expression") continue;
      const expr = named(value)[0];
      if (!expr) continue;
      if (UNSTABLE_KEY.test(expr.text())) {
        out.push({ node: attr, message: "list key is generated on every render; every item remounts each time" });
        continue;
      }
      let candidate = null;
      if (expr.kind() === "identifier") {
        candidate = expr;
      } else if (expr.kind() === "template_string") {
        // `item-${index}` is index-only; `${item.id}-${index}` mixes in item data and is fine.
        const subs = named(expr).filter((c) => c.kind() === "template_substitution");
        const inner = subs.length === 1 ? named(subs[0]) : [];
        if (inner.length === 1 && inner[0].kind() === "identifier") candidate = inner[0];
      }
      if (candidate && INDEX_NAMES.test(candidate.text()) && isMapIndexParam(candidate)) {
        out.push({ node: attr });
      }
    }
    return out;
  },
};

const exhaustiveDepsDisabled = {
  id: "exhaustive-deps-disabled",
  category: "react",
  weight: 2,
  message: "react-hooks/exhaustive-deps is disabled; fix the dependencies instead of hiding them",
  check({ root }) {
    return root
      .findAll({ rule: { kind: "comment", regex: "eslint-disable[\\w-]*\\s+.*react-hooks/exhaustive-deps" } })
      .map((node) => ({ node }));
  },
};

const reactFc = {
  id: "react-fc",
  category: "react",
  weight: 1,
  message: "React.FC adds nothing over typed props; type the props parameter instead",
  check({ root }) {
    return root
      .findAll({
        rule: {
          any: [
            { kind: "nested_type_identifier", regex: "^React\\.(FC|VFC|FunctionComponent)$" },
            {
              kind: "type_identifier",
              regex: "^(FC|VFC|FunctionComponent)$",
              not: { inside: { kind: "nested_type_identifier" } },
            },
          ],
        },
      })
      .map((node) => ({ node }));
  },
};

const unusedReactImport = {
  id: "unused-react-import",
  category: "react",
  weight: 1,
  message: "`React` is imported but never used; not needed with the automatic JSX runtime",
  check({ root, jsxRuntime }) {
    if (jsxRuntime === "classic") return [];
    const out = [];
    for (const imp of root.findAll({ rule: { kind: "import_statement", regex: "from\\s+['\"]react['\"]" } })) {
      const clause = imp.children().find((c) => c.kind() === "import_clause");
      if (!clause) continue;
      // `import { React } from "react"` is not just unused: react has no named export `React`,
      // so bundlers fail with "'React' is not exported from 'react'".
      const namedReact = clause.find({ rule: { kind: "import_specifier", regex: "^React$" } });
      if (namedReact) {
        out.push({
          node: imp,
          message: "`React` is not a named export of react; this import breaks the build",
          suggestion: "remove `React` from the braces",
        });
        continue;
      }
      const defaultImport = clause.children().find((c) => c.kind() === "identifier" && c.text() === "React");
      const namespace = clause.children().find((c) => c.kind() === "namespace_import" && /\bReact$/.test(c.text()));
      if (!defaultImport && !namespace) continue;
      const uses = root.findAll({
        rule: { kind: "identifier", regex: "^React$", not: { inside: { kind: "import_statement", stopBy: "end" } } },
      });
      if (uses.length === 0) out.push({ node: imp });
    }
    return out;
  },
};

const divButton = {
  id: "div-button",
  jsx: true,
  category: "react",
  weight: 2,
  message: "clickable non-interactive element; use <button type=\"button\"> (or <a> for navigation)",
  check({ root }) {
    const out = [];
    for (const el of root.findAll({ rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }] } })) {
      const name = jsxName(el);
      if (!["div", "span", "li", "p", "img", "section", "article"].includes(name)) continue;
      const attrs = jsxAttributes(el);
      if (!attrs.has("onClick") || attrs.has("role")) continue;
      out.push({ node: el });
    }
    return out;
  },
};

const singleChildFragment = {
  id: "single-child-fragment",
  jsx: true,
  category: "react",
  weight: 1,
  message: "fragment wraps a single element; return the element directly",
  check({ root }) {
    const out = [];
    for (const el of root.findAll({ rule: { kind: "jsx_element" } })) {
      const opening = el.children().find((c) => c.kind() === "jsx_opening_element");
      if (!opening || jsxName(opening) !== null || jsxAttributes(opening).size > 0) continue;
      const children = named(el).filter((c) => {
        if (["jsx_opening_element", "jsx_closing_element"].includes(c.kind())) return false;
        if (c.kind() === "jsx_text") return c.text().trim() !== "";
        if (c.kind() === "jsx_expression") return namedNoComments(c).length > 0;
        return true;
      });
      if (children.length === 1 && ["jsx_element", "jsx_self_closing_element"].includes(children[0].kind())) {
        out.push({ node: opening });
      }
    }
    return out;
  },
};

export default [
  derivedStateEffect,
  fetchInEffect,
  trivialMemo,
  trivialCallbackWrapper,
  indexKey,
  exhaustiveDepsDisabled,
  reactFc,
  unusedReactImport,
  divButton,
  singleChildFragment,
];
