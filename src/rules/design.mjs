// Design rules: visual defaults that make a UI read as AI-generated.
// Fixing these changes how the site looks on purpose, so they only run with --design.

const AI_HUES = new Set(["purple", "violet", "indigo", "fuchsia"]);
const GRADIENT_HUES = /^(from|via|to)-(purple|violet|indigo|fuchsia|pink|blue|cyan|sky|rose)-\d{2,3}(\/\d+)?$/;
const GRADIENT_BG = /^bg-(gradient-to-[trbl]{1,2}|linear-|radial|conic)/;
// Hex values of the default "AI gradient" palette (Tailwind indigo/violet/purple/fuchsia/pink + the classic #667eea → #764ba2).
const AI_HEX = /#(667eea|764ba2|6366f1|4f46e5|8b5cf6|7c3aed|a855f7|9333ea|d946ef|c026d3|ec4899|db2777)\b/i;
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
const NOT_ICONS = /[©®™↔-↙↩↪]/gu; // ©, ®, ™, arrows

const utilityOf = (token) => token.slice(token.lastIndexOf(":") + 1).replace(/^!|!$/g, "");
const tokensOf = (value) => value.split(/\s+/).filter(Boolean);

const aiGradient = {
  id: "ai-gradient",
  category: "design",
  weight: 2,
  message: "purple/indigo multi-hue gradient: the most recognizable AI default; use a solid brand color",
  check({ classStrings, root }) {
    const out = [];
    for (const { node, value } of classStrings) {
      const utils = tokensOf(value).map(utilityOf);
      if (!utils.some((u) => GRADIENT_BG.test(u))) continue;
      const hues = utils.map((u) => GRADIENT_HUES.exec(u)?.[2]).filter(Boolean);
      const families = new Set(hues);
      if (families.size >= 2 && hues.some((h) => AI_HUES.has(h))) out.push({ node });
    }
    for (const node of root.findAll({ rule: { any: [{ kind: "string" }, { kind: "template_string" }] } })) {
      const text = node.text();
      if (/gradient\(/.test(text) && AI_HEX.test(text)) out.push({ node });
    }
    return out;
  },
};

const gradientText = {
  id: "gradient-text",
  category: "design",
  weight: 2,
  message: "gradient-filled text: decorative, low contrast, and an AI tell; use a solid text color",
  check({ classStrings }) {
    return classStrings
      .filter(({ value }) => {
        const utils = tokensOf(value).map(utilityOf);
        return utils.includes("bg-clip-text") && utils.includes("text-transparent");
      })
      .map(({ node }) => ({ node }));
  },
};

function textNodes(root, isTsx) {
  const skip = [{ kind: "import_statement" }, ...(isTsx ? [{ kind: "jsx_attribute", regex: "^className=" }] : [])];
  return root.findAll({
    rule: {
      any: [...(isTsx ? [{ kind: "jsx_text" }] : []), { kind: "string_fragment" }],
      not: { inside: { any: skip, stopBy: "end" } },
    },
  });
}

const emojiIcon = {
  id: "emoji-icon",
  category: "design",
  weight: 2,
  message: "emoji used as an icon in UI copy; use the project's icon set or drop it",
  check({ root, isTsx }) {
    const out = [];
    for (const node of textNodes(root, isTsx)) {
      const text = node.text().replace(NOT_ICONS, "");
      if (PICTOGRAPHIC.test(text)) out.push({ node });
    }
    return out;
  },
};

const HYPE = [
  /unlock(ing)? (the )?(full )?(power|potential)/i,
  /\brevolutioni[sz](e|es|ing)\b/i,
  /\bsupercharg(e|es|ed|ing)\b/i,
  /\bseamless(ly)?\b/i,
  /\belevate (your|the)\b/i,
  /\btransform (your|the way)\b/i,
  /\bcutting[- ]edge\b/i,
  /\bnext[- ]gen(eration)?\b/i,
  /\bgame[- ]chang(er|ing)\b/i,
  /\bunleash\b/i,
  /\bharness the power\b/i,
  /\beffortless(ly)?\b/i,
  /to the next level/i,
  /in today'?s fast[- ]paced/i,
  /\b(blazing|lightning)[- ]fast\b/i,
  /\bworld[- ]class\b/i,
  /\bthe future of\b/i,
  /\bempower(s|ing)? (you|your|teams|businesses)\b/i,
];

const hypeCopy = {
  id: "hype-copy",
  category: "design",
  weight: 1,
  message: "generic marketing phrase; say the specific thing the product does",
  check({ root, isTsx }) {
    const out = [];
    for (const node of textNodes(root, isTsx)) {
      const text = node.text();
      const hit = HYPE.find((re) => re.test(text));
      if (hit) out.push({ node, message: `generic marketing phrase "${text.match(hit)[0]}"; say the specific thing the product does` });
    }
    return out;
  },
};

const glassmorphism = {
  id: "glassmorphism",
  category: "design",
  weight: 1,
  message: "glassmorphism (blur over a nearly transparent surface); use a solid surface with a border",
  check({ classStrings }) {
    const out = [];
    for (const { node, value } of classStrings) {
      const utils = tokensOf(value).map(utilityOf);
      if (!utils.some((u) => /^backdrop-blur/.test(u))) continue;
      // Only the default (unprefixed) surface counts: `bg-white/80 dark:bg-black/20` is a normal sticky nav.
      const faint = tokensOf(value).some((t) => {
        const m = /^bg-(white|black|[a-z]+-\d{2,3})\/(\d+)$/.exec(t);
        return m && Number(m[2]) <= 30;
      });
      if (faint) out.push({ node });
    }
    return out;
  },
};

const decorativeBlob = {
  id: "decorative-blob",
  category: "design",
  weight: 1,
  message: "blurred decorative blob in the background; remove it or use real imagery",
  check({ classStrings }) {
    const out = [];
    for (const { node, value } of classStrings) {
      const utils = new Set(tokensOf(value).map(utilityOf));
      const blurred = [...utils].some((u) => /^blur-(2xl|3xl|\[\d+px\])$/.test(u));
      const positioned = utils.has("absolute") || utils.has("fixed");
      if (blurred && positioned && utils.has("rounded-full")) out.push({ node });
    }
    return out;
  },
};

const glowShadow = {
  id: "glow-shadow",
  category: "design",
  weight: 1,
  message: "colored glow shadow; use a neutral shadow or none",
  check({ classStrings }) {
    const out = [];
    for (const { node, value } of classStrings) {
      const glow = tokensOf(value).find((t) => {
        const u = utilityOf(t);
        return /^shadow-(purple|violet|indigo|fuchsia|pink|blue|cyan)-\d{2,3}(\/\d+)?$/.test(u) || /^shadow-\[0_0_[^\]]*(#|rgb|hsl)/.test(u);
      });
      if (glow) out.push({ node, message: `\`${glow}\` is a colored glow; use a neutral shadow or none` });
    }
    return out;
  },
};

const hoverScaleEverywhere = {
  id: "hover-scale-everywhere",
  category: "design",
  weight: 1,
  message: "the same hover lift/scale on many elements; keep motion for the few things that need it",
  check({ classStrings }) {
    const out = [];
    for (const { node, value } of classStrings) {
      const tokens = tokensOf(value);
      const hit = tokens.find((t) => /(^|:)hover:(scale-1(0[5-9]|[1-9]\d)|-translate-y-)/.test(t));
      // Only surfaces (cards, panels, big buttons): a consistent hover on small icons is fine.
      const surface = tokens.map(utilityOf).some((u) => /^(shadow(-(sm|md|lg|xl|2xl))?|rounded-(xl|2xl|3xl)|p-[4-9]|p-1\d)$/.test(u));
      if (hit && surface) out.push({ node, pending: "hover-scale", token: hit });
    }
    return out;
  },
  finalize(findings) {
    if (findings.length < 4) return [];
    return findings.map(({ pending, token, ...f }) => ({
      ...f,
      message: `\`${token}\` is one of ${findings.length} identical hover effects; keep motion for the few things that need it`,
    }));
  },
};

const SPARKLE_ICONS = /^(Sparkles?|SparklesIcon|WandSparkles|Wand2?|MagicWand|Stars|HiSparkles|BsStars)$/;

const sparkleIcon = {
  id: "sparkle-icon",
  category: "design",
  weight: 1,
  message: "sparkle/magic-wand icon: the stock symbol for \"AI\"; use an icon that says what the feature does",
  check({ root }) {
    const out = [];
    for (const imp of root.findAll({ rule: { kind: "import_statement", regex: "lucide|heroicons|react-icons|phosphor|tabler" } })) {
      for (const spec of imp.findAll({ rule: { kind: "import_specifier" } })) {
        const name = spec.children().find((c) => c.kind() === "identifier")?.text();
        if (name && SPARKLE_ICONS.test(name)) out.push({ node: spec });
      }
    }
    return out;
  },
};

const interOnly = {
  id: "inter-only",
  category: "design",
  weight: 1,
  message: "Inter is the only font; pick a display face (or a deliberate pairing) that fits the brand",
  check({ root }) {
    const fontImports = root.findAll({ rule: { kind: "import_statement", regex: "next/font/(google|local)" } });
    if (fontImports.length !== 1) return [];
    const names = fontImports[0].findAll({ rule: { kind: "import_specifier" } }).map((s) => s.text());
    return names.length === 1 && names[0] === "Inter" ? [{ node: fontImports[0] }] : [];
  },
};

export default [
  aiGradient,
  gradientText,
  emojiIcon,
  hypeCopy,
  glassmorphism,
  decorativeBlob,
  glowShadow,
  hoverScaleEverywhere,
  sparkleIcon,
  interOnly,
];
