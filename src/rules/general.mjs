import { namedNoComments, named } from "../util.mjs";

const NARRATING = [
  /^imports?(\s+[\w-]+){0,3}$/i,
  /^(define|defining|declare|declaring|create|creating|initiali[sz]e|initiali[sz]ing|set ?up)\s+(the\s+|a\s+|an\s+|our\s+)?(state|states|variables?|components?|functions?|constants?|props|interfaces?|types?|refs?|handlers?|hooks?|store|context|schema)\b.{0,40}$/i,
  /^(state|states|props|types?|interfaces?|constants?|hooks?|handlers?|event handlers?|effects?|side effects?|refs?|styles?|helpers?|utils?|variables?|render|jsx|markup|ui)(\s+(for|of)\s+[\w\s]{1,30})?$/i,
  /^(render|renders|rendering|return|returns|returning)\s+(the\s+)?(component|jsx|ui|markup|content|element|elements|list|items?)\b.{0,30}$/i,
  /^[a-z][\w\s-]{0,30}\s(section|container|wrapper|area|block)$/i,
  /^handles?\s+(the\s+)?[\w\s]{1,25}?\s?(click|change|submit|input|event|press|hover|toggle)s?$/i,
  /^(export|exports|exporting)\s+(the\s+)?(component|default|module|functions?)\b.{0,20}$/i,
  /^this\s+(function|component|hook|method|effect|variable)\s+(is used to|is responsible for|will|handles?|renders?|returns?|displays?|creates?|manages?)\b/i,
  /^(loop|iterate|map|mapping|looping|iterating)\s+(through|over)\b.{0,40}$/i,
  /^(main|end of)\s+(component|function|content|section|return)\b.{0,20}$/i,
];
const KEEP = /\b(todo|fixme|hack|note|xxx|eslint|prettier|biome|@ts-|istanbul|c8|slopscan|license|copyright)\b/i;

function commentBody(text) {
  if (text.startsWith("//")) return text.slice(2).trim();
  if (text.startsWith("/*") && !text.startsWith("/**") && !text.includes("\n")) {
    return text.slice(2, -2).trim();
  }
  return null;
}

const narratingComment = {
  id: "narrating-comment",
  category: "general",
  weight: 1,
  message: "comment restates the code; delete it or explain why instead of what",
  check({ root }) {
    const out = [];
    for (const node of root.findAll({ rule: { kind: "comment" } })) {
      const body = commentBody(node.text());
      if (!body || KEEP.test(body)) continue;
      const clean = body.replace(/[.:!-]+$/, "").trim();
      if (NARRATING.some((re) => re.test(clean))) out.push({ node });
    }
    return out;
  },
};

const consoleLog = {
  id: "console-log",
  category: "general",
  weight: 1,
  message: "console output left in source",
  check({ root }) {
    return root
      .findAll({ rule: { pattern: "console.$M($$$)" } })
      .filter((node) => /^(log|debug|info|table|dir|trace)$/.test(node.getMatch("M")?.text() ?? ""))
      .map((node) => ({ node }));
  },
};

const swallowedError = {
  id: "swallowed-error",
  category: "general",
  weight: 2,
  message: "error is caught and only logged (or ignored); surface it or let it propagate",
  check({ root }) {
    const out = [];
    for (const clause of root.findAll({ rule: { kind: "catch_clause" } })) {
      const body = clause.field("body");
      if (!body) continue;
      const statements = namedNoComments(body);
      const hasComment = named(body).some((c) => c.kind() === "comment");
      if (statements.length === 0) {
        if (!hasComment) out.push({ node: clause, message: "empty catch block hides the error" });
        continue;
      }
      const onlyLogs = statements.every((s) =>
        /^console\.(log|error|warn|info|debug)\s*\(/.test(s.text().trim()),
      );
      if (onlyLogs) out.push({ node: clause });
    }
    return out;
  },
};

export default [narratingComment, consoleLog, swallowedError];
