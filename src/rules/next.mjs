import { hasDirective } from "../util.mjs";

const BROWSER_GLOBALS =
  "^(window|document|localStorage|sessionStorage|navigator|matchMedia|requestAnimationFrame|IntersectionObserver|ResizeObserver|MutationObserver)$";

// Packages that are safe to render on the server. Any other third-party import may be the
// reason for the client boundary (a wrapper around a library that is not marked "use client").
const SERVER_SAFE_PACKAGES =
  /^(react|react-dom|next\/(link|image|font\/.*|headers|cache|server)|clsx|classnames|tailwind-merge|class-variance-authority|lucide-react|@heroicons\/react(\/.*)?|react-icons(\/.*)?|@radix-ui\/react-icons|date-fns(\/.*)?|dayjs|zod)$/;
const isLocalImport = (source) => /^(\.|@\/|~\/|#)/.test(source);

const needlessUseClient = {
  id: "needless-use-client",
  category: "next",
  weight: 2,
  message: "\"use client\" without hooks, event handlers, context or browser APIs; this can render on the server",
  check({ root, isTsx }) {
    if (!hasDirective(root, "use client")) return [];
    const clientSignal = root.find({
      rule: {
        any: [
          { kind: "call_expression", has: { field: "function", regex: "(^|\\.)use([A-Z]\\w*)?$" } },
          ...(isTsx ? [{ kind: "jsx_attribute", has: { kind: "property_identifier", regex: "^on[A-Z]" } }] : []),
          { kind: "identifier", regex: BROWSER_GLOBALS },
          { kind: "call_expression", has: { field: "function", regex: "(^|\\.)(createContext|memo|forwardRef|lazy|dynamic)$" } },
          { kind: "class_heritage", regex: "(Component|PureComponent)" },
          { kind: "pair", regex: "^ssr\\s*:\\s*false" },
        ],
      },
    });
    if (clientSignal) return [];
    for (const imp of root.findAll({ rule: { kind: "import_statement" } })) {
      if (/^import\s+type\b/.test(imp.text())) continue;
      const source = imp.children().find((c) => c.kind() === "string")?.text().slice(1, -1);
      if (source && !isLocalImport(source) && !SERVER_SAFE_PACKAGES.test(source)) return [];
    }
    // Re-exports of third-party modules are client boundaries too.
    for (const exp of root.findAll({ rule: { kind: "export_statement" } })) {
      const source = exp.children().find((c) => c.kind() === "string")?.text().slice(1, -1);
      if (source && !isLocalImport(source)) return [];
    }
    const directive = root.children().find((c) => c.kind() === "expression_statement");
    return [{ node: directive }];
  },
};

export default [needlessUseClient];
