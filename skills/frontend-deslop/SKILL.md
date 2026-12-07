---
name: frontend-deslop
description: Find and remove AI-generated slop from React, Next.js, TypeScript and Tailwind code using the slopscan detector (derived-state effects, fetch in useEffect, needless "use client", any, index keys, conflicting Tailwind classes, narrating comments and more). Use when the user asks to deslop, clean up AI-generated or vibe-coded frontend code, review a frontend diff for slop, or lower the slop score.
---

# Frontend deslop

Clean AI-generated slop out of a React / Next.js / TypeScript / Tailwind codebase without
changing behavior. Detection is deterministic: run `slopscan`, then fix what it reports
using the rules in [references/patterns.md](references/patterns.md).

## 1. Decide the scope

- User mentions "my branch", "this PR", "my changes" → only changed files:
  `git diff --name-only --diff-filter=AM main...HEAD -- '*.ts' '*.tsx' '*.js' '*.jsx'`
  (use the repo's default branch if it is not `main`).
- User names a folder or file → that path.
- Otherwise → the source folder (`src/`, `app/`, `components/`, or `.`).

## 2. Scan

```bash
npx slopscan <paths...> --json > /tmp/slopscan.json
```

If `npx` cannot fetch packages, ask the user to install it (`npm i -D slopscan`) instead of
guessing findings by reading code.

From the JSON, note `score`, `density` and `byRule`. Tell the user the starting score in one
line before editing.

## 3. Fix, highest weight first

Work through findings in this order: weight 3, then 2, then 1. Group by file so each file
is opened once.

For every finding:

1. Read the rule's section in `references/patterns.md` (the heading matches the rule id).
2. Check the **Leave it when** conditions against the real code. If one applies, skip the
   finding and remember the reason.
3. Apply the smallest fix that removes the slop. Use `suggestion` from the JSON when present.
4. When a fix changes markup (e.g. `div` to `button`), keep the layout identical with classes.
   If you can run the app, compare screenshots of the affected pages before and after.

Hard rules while fixing:

- Behavior must not change. If unsure, skip and report it.
- Do not add dependencies. For `fetch-in-effect`, only use a data library or server
  component pattern the project already has.
- Do not reformat untouched lines or rename things that were not reported.
- Do not add `slopscan-ignore` comments unless the user asks. Report skipped findings instead.

## 4. Verify

1. Re-run `npx slopscan <same paths> --summary` and confirm the score went down.
2. Run the project's own checks if they exist (`package.json` scripts): `build`, typecheck
   (`tsc --noEmit` or `typecheck`), `lint`, `test`. Fix anything the cleanup broke. If a check
   already failed before your changes, say so instead of taking credit or blame for it.

## 5. Report

Keep it short:

- Score before → after, and findings before → after.
- One line per rule that was fixed, with the count.
- Every skipped finding with `file:line` and the reason, so the user can decide.

## CI (only if the user asks)

```yaml
- run: npx slopscan src --max-score 40
```

`--max-score` exits with code 1 when the score is above the limit. Pick the limit from the
current score so the build passes today and blocks regressions.
