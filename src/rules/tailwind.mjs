import { twMerge as twMergeV4 } from "tailwind-merge";
import { twMerge as twMergeV3 } from "tailwind-merge-v2";
import { ancestors, attributeValue, isIntrinsic, jsxAttributes, jsxName, named, stringContent } from "../util.mjs";

const CLASS_FUNCTIONS = /^(cn|clsx|cx|classNames|classnames|twMerge|twJoin|cva|tv)$/;

/**
 * Every static class string in the file:
 * - className="..." and className={"..."} / className={`...`} (no interpolation)
 * - string literals inside cn()/clsx()/cva()/tv() calls
 * `intrinsic` is true only for a plain string on a lowercase HTML element.
 */
function collectClassStrings(root, isTsx = true) {
  const seen = new Set();
  const out = [];
  const add = (node, value, intrinsic) => {
    const key = `${node.range().start.index}:${node.range().end.index}`;
    if (seen.has(key) || !value.trim()) return;
    seen.add(key);
    out.push({ node, value, intrinsic });
  };

  const elements = isTsx
    ? root.findAll({ rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }] } })
    : [];
  for (const el of elements) {
    const attrs = jsxAttributes(el);
    const attr = attrs.get("className") ?? attrs.get("class");
    if (!attr) continue;
    const value = attributeValue(attr);
    if (!value) continue;
    const intrinsic = isIntrinsic(jsxName(el));
    if (value.kind() === "string") {
      add(value, stringContent(value), intrinsic);
    } else {
      const inner = named(value)[0];
      if (inner?.kind() === "string") add(inner, stringContent(inner), intrinsic);
      if (inner?.kind() === "template_string" && !inner.find({ rule: { kind: "template_substitution" } })) {
        add(inner, stringContent(inner), intrinsic);
      }
    }
  }

  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    if (!fn || !CLASS_FUNCTIONS.test(fn.text())) continue;
    for (const str of call.findAll({ rule: { kind: "string" } })) {
      // Only strings that belong to this call, not to a nested non-class call.
      const owner = [...ancestors(str)].find((a) => a.kind() === "call_expression");
      if (owner && owner.range().start.index !== call.range().start.index) continue;
      // Skip object keys used as conditions: clsx({ "p-4": cond }) is still a class, keep it.
      add(str, stringContent(str), false);
    }
  }
  return out;
}

const tokensOf = (value) => value.split(/\s+/).filter(Boolean);

const FONT_SIZE = /^text-(xs|sm|base|lg|[2-9]?xl|\[\d[^\]]*\])$/;
const bare = (token) => splitVariant(token).utility;
/**
 * `leading-*` next to a font-size class is not a real conflict: in the generated CSS the
 * line-height utility always wins, whatever the class order. tailwind-merge drops it anyway
 * because it merges by class order, so skip these pairs.
 */
const lineHeightPair = (a, b) =>
  (bare(a).startsWith("leading-") && FONT_SIZE.test(bare(b))) || (bare(b).startsWith("leading-") && FONT_SIZE.test(bare(a)));

const conflictingClasses = {
  id: "conflicting-classes",
  category: "tailwind",
  weight: 2,
  message: "classes in the same string set the same property; only one applies",
  check({ classStrings, project }) {
    // tailwind-merge v3 targets Tailwind v4; v2 knows the v3 class groups (e.g. bg-opacity-*).
    const twMerge = project.tailwindMajor >= 4 ? twMergeV4 : twMergeV3;
    const out = [];
    for (const { node, value } of classStrings) {
      const tokens = tokensOf(value);
      if (tokens.length < 2) continue;
      const merged = new Set(tokensOf(twMerge(value)));
      const seen = new Set();
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (seen.has(token)) {
          out.push({ node, message: `duplicate class \`${token}\``, suggestion: `remove one \`${token}\`` });
          continue;
        }
        seen.add(token);
        if (merged.has(token)) continue;
        const winner = tokens
          .slice(i + 1)
          .find((later) => later !== token && twMerge(`${token} ${later}`) === later && !lineHeightPair(token, later));
        if (!winner) continue;
        out.push({
          node,
          message: `\`${token}\` conflicts with \`${winner}\`; only one applies`,
          suggestion: `keep one of \`${token}\` / \`${winner}\``,
        });
      }
    }
    return out;
  },
};

const SPACING_PROPS =
  "p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|w|h|min-w|min-h|max-h|size|gap|gap-x|gap-y|space-x|space-y|top|right|bottom|left|start|end|inset|inset-x|inset-y|translate-x|translate-y|scroll-m|scroll-p|basis|indent";
const ARBITRARY_LENGTH = new RegExp(`^(-?)(${SPACING_PROPS}|text)-\\[(\\d+(?:\\.\\d+)?)(px|rem)\\]$`);
const V3_SPACING = new Set([
  0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96,
]);
const FONT_SIZES = { 12: "xs", 14: "sm", 16: "base", 18: "lg", 20: "xl", 24: "2xl", 30: "3xl", 36: "4xl", 48: "5xl", 60: "6xl", 72: "7xl", 96: "8xl", 128: "9xl" };

function splitVariant(token) {
  const idx = token.lastIndexOf(":");
  const prefix = idx === -1 ? "" : token.slice(0, idx + 1);
  let utility = idx === -1 ? token : token.slice(idx + 1);
  let lead = "";
  let trail = "";
  if (utility.startsWith("!")) { lead = "!"; utility = utility.slice(1); }
  if (utility.endsWith("!")) { trail = "!"; utility = utility.slice(0, -1); }
  return { prefix, utility, lead, trail };
}

function scaleSuggestion(utility, tailwindMajor) {
  const match = ARBITRARY_LENGTH.exec(utility);
  if (!match) return null;
  const [, negative, prop, raw, unit] = match;
  const px = unit === "rem" ? Number(raw) * 16 : Number(raw);
  if (prop === "text") {
    return FONT_SIZES[px] && !negative ? { cls: `text-${FONT_SIZES[px]}`, note: " (also sets line-height)" } : null;
  }
  if (px === 1) return { cls: `${negative}${prop}-px`, note: "" };
  // Tailwind v3 has no spacing scale for min-w / min-h (v3.4+ only); skip to avoid suggesting missing classes.
  if (tailwindMajor < 4 && /^min-[wh]$/.test(prop)) return null;
  const step = px / 4;
  // Only suggest familiar scale steps: `max-h-137.5` is not more readable than `max-h-[550px]`.
  return V3_SPACING.has(step) ? { cls: `${negative}${prop}-${step}`, note: "" } : null;
}

const arbitraryScaleValue = {
  id: "arbitrary-scale-value",
  category: "tailwind",
  weight: 1,
  message: "arbitrary value that exists on the default scale",
  check({ classStrings, project }) {
    const out = [];
    for (const { node, value } of classStrings) {
      for (const token of tokensOf(value)) {
        const { prefix, utility, lead, trail } = splitVariant(token);
        const hit = scaleSuggestion(utility, project.tailwindMajor);
        if (!hit) continue;
        const replacement = `${prefix}${lead}${hit.cls}${trail}`;
        out.push({
          node,
          message: `\`${token}\` is on the scale: use \`${replacement}\`${hit.note}`,
          suggestion: `${token} → ${replacement}`,
        });
      }
    }
    return out;
  },
};

const DEFAULT_CLASSES = new Set(["flex-row", "flex-nowrap", "border-solid", "static", "opacity-100", "visible", "grow-0", "shrink", "items-stretch"]);

const redundantDefaultClass = {
  id: "redundant-default-class",
  category: "tailwind",
  weight: 1,
  message: "class sets the browser default on a plain HTML element",
  check({ classStrings }) {
    const out = [];
    for (const { node, value, intrinsic } of classStrings) {
      if (!intrinsic) continue;
      for (const token of tokensOf(value)) {
        if (DEFAULT_CLASSES.has(token)) out.push({ node, message: `\`${token}\` is already the default`, suggestion: `remove \`${token}\`` });
      }
    }
    return out;
  },
};

const STATIC_VALUE = new Set(["string", "number"]);
// Values that read better in `style` than as an arbitrary class.
const COMPLEX_CSS = /\b(clamp|calc|min|max|var|url|linear-gradient|radial-gradient|conic-gradient|cubic-bezier|steps)\(/;

const inlineStyleWithTailwind = {
  id: "inline-style-with-tailwind",
  jsx: true,
  category: "tailwind",
  weight: 1,
  message: "static inline style next to Tailwind classes; move it into className",
  check({ root }) {
    const out = [];
    for (const el of root.findAll({ rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }] } })) {
      if (!isIntrinsic(jsxName(el))) continue;
      const attrs = jsxAttributes(el);
      if (!attrs.has("className") || !attrs.has("style")) continue;
      const value = attributeValue(attrs.get("style"));
      const obj = value?.kind() === "jsx_expression" ? named(value)[0] : null;
      if (obj?.kind() !== "object") continue;
      const pairs = named(obj);
      if (pairs.length === 0 || pairs.some((p) => p.kind() !== "pair")) continue;
      const allStatic = pairs.every((pair) => {
        const key = pair.field("key")?.text() ?? "";
        const val = pair.field("value");
        if (/^["']?--/.test(key)) return false; // CSS variables are a legit use of style
        if (!val) return false;
        if (STATIC_VALUE.has(val.kind())) return !COMPLEX_CSS.test(val.text());
        return val.kind() === "unary_expression" && named(val)[0]?.kind() === "number";
      });
      if (allStatic) out.push({ node: attrs.get("style") });
    }
    return out;
  },
};

const ARBITRARY_COLOR =
  /^(bg|text|border|border-[trblxy]|ring|fill|stroke|from|via|to|outline|decoration|shadow|accent|caret|divide|placeholder)-\[(#[0-9a-fA-F]{3,8}|(?:rgb|rgba|hsl|hsla|oklch|oklab)\([^\]]+\))\]$/;

const repeatedArbitraryColor = {
  id: "repeated-arbitrary-color",
  category: "tailwind",
  weight: 1,
  message: "same arbitrary color used across the project; name it once as a theme token",
  check({ classStrings }) {
    const out = [];
    for (const { node, value } of classStrings) {
      for (const token of tokensOf(value)) {
        const { utility } = splitVariant(token);
        const match = ARBITRARY_COLOR.exec(utility);
        if (match) out.push({ node, pending: match[2].toLowerCase().replace(/\s+/g, ""), token });
      }
    }
    return out;
  },
  /** Project-level pass: keep only colors that appear 3+ times. */
  finalize(findings) {
    const counts = new Map();
    for (const f of findings) counts.set(f.pending, (counts.get(f.pending) ?? 0) + 1);
    return findings
      .filter((f) => counts.get(f.pending) >= 3)
      .map(({ pending, token, ...f }) => ({
        ...f,
        message: `\`${token}\`: ${pending} is used ${counts.get(pending)} times; add it to the theme and use the token`,
        suggestion: `@theme { --color-<name>: ${pending}; }`,
      }));
  },
};

export { collectClassStrings };
export default [conflictingClasses, arbitraryScaleValue, redundantDefaultClass, inlineStyleWithTailwind, repeatedArbitraryColor];
