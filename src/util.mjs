export const named = (node) => (node ? node.children().filter((c) => c.isNamed()) : []);

export const namedNoComments = (node) => named(node).filter((c) => c.kind() !== "comment");

export function position(node) {
  const { start, end } = node.range();
  return { line: start.line + 1, column: start.column + 1, endLine: end.line + 1 };
}

export function snippet(node, max = 90) {
  const firstLine = node.text().split("\n")[0].trim();
  return firstLine.length > max ? `${firstLine.slice(0, max - 1)}…` : firstLine;
}

export function* ancestors(node) {
  let current = node.parent();
  while (current) {
    yield current;
    current = current.parent();
  }
}

/** Name of a JSX element: "div", "Button", "motion.div". */
export function jsxName(element) {
  const nameNode = element.children().find((c) =>
    ["identifier", "member_expression", "nested_identifier", "jsx_namespace_name"].includes(c.kind()),
  );
  return nameNode ? nameNode.text() : null;
}

export const isIntrinsic = (name) => Boolean(name) && /^[a-z][a-z0-9-]*$/.test(name);

/** JSX attributes of an opening or self-closing element, keyed by name. */
export function jsxAttributes(element) {
  const attrs = new Map();
  for (const child of element.children()) {
    if (child.kind() !== "jsx_attribute") continue;
    const nameNode = child.children().find((c) => c.kind() === "property_identifier");
    if (nameNode) attrs.set(nameNode.text(), child);
  }
  return attrs;
}

/** Value node of a JSX attribute (string or jsx_expression), or null. */
export const attributeValue = (attr) =>
  attr.children().find((c) => c.kind() === "string" || c.kind() === "jsx_expression") ?? null;

/** Content of a string literal node without quotes. */
export function stringContent(node) {
  const text = node.text();
  return text.length >= 2 ? text.slice(1, -1) : "";
}

export function hasDirective(root, directive) {
  for (const stmt of named(root)) {
    if (stmt.kind() === "comment") continue;
    if (stmt.kind() !== "expression_statement") return false;
    const str = named(stmt)[0];
    if (!str || str.kind() !== "string") return false;
    if (stringContent(str) === directive) return true;
  }
  return false;
}
