# slopscan

**Find the slop AI agents leave in React, Next.js, TypeScript and Tailwind code.**
A deterministic detector plus an agent skill that cleans it up without changing behavior.

![slopscan demo: 66 findings to 10, 0 pixels changed](docs/slopscan-demo.gif)

```
$ npx @andriidev_ua/slopscan src

src/components/ProfileCard.tsx
  19:3    derived-state-effect        useEffect only copies derived values into state; compute them during render
  23:3    fetch-in-effect             data fetching inside useEffect; use a server component or the project's data library
  30:16   trivial-memo                useMemo around a trivial expression; use the value directly
                                      → user.name
  45:22   conflicting-classes         `p-4` conflicts with `p-6`; only one applies
  45:22   arbitrary-scale-value       `mt-[16px]` is on the scale: use `mt-4`
  48:9    div-button                  clickable non-interactive element; use <button type="button">
  48:61   trivial-callback-wrapper    arrow function only forwards a call with no arguments; pass the handler directly
                                      → onClick={handleSave}
  53:17   index-key                   list key is the array index or a random value; use a stable id from the item
  ...

Findings 35  ·  Slop score 49  ·  Density 475.7 per 1k lines
```

## Why

Most "deslop" prompts ask the agent to *look* for slop. The agent then guesses, misses half
of it, and sometimes "fixes" code that was fine.

slopscan splits the job in two:

1. **Detection is code, not a prompt.** 32 rules built on [ast-grep](https://ast-grep.github.io)
   syntax trees and [tailwind-merge](https://github.com/dcastil/tailwind-merge). Same input,
   same findings, every time. Runs in CI.
2. **Fixing is the agent's job**, guided by a skill that says how to fix each rule and,
   just as important, when to leave the code alone.

It is tuned for precision over recall: the rules skip the legit cases (hydration `mounted`
flags, placeholder lists keyed by index, `"use client"` wrappers around third-party
libraries, server actions, route handlers, CSS variables in `style`, ...).

### Real runs: same site, cleaner code, now keyboard-accessible

Deslop should never change how a site looks. Both runs below were checked with before/after
screenshots of the production build, plus a count of elements reachable with the Tab key.

![AIMAP before and after](docs/aimap-site-before-after.png)

**[AIMAP](https://github.com/andriiafanasiev/AIMAP)** (React 19, Tailwind 3): 25 → 0 findings.
Clickable `div` cards became a `<button>` or got `role="button"` with keyboard support,
so elements reachable with Tab went from 65 to 91. No visible change on desktop or mobile.

![QPICK before and after](docs/qpick-site-before-after.png)

#### QPICK in detail

An agent with the `frontend-deslop` skill cleaned up [QPICK](https://github.com/andriiafanasiev/QPICK),
a small React 18 + Tailwind 3 shop:

- **56 findings fixed** in 15 files: clickable `div`/`img`/`li` turned into real buttons,
  repeated hex colors turned into theme tokens, unused React imports, redundant classes.
- **10 skipped on purpose**: `text-[20px] → text-xl` would also change `line-height`.
- **A build-breaking bug found**: `import { React } from "react"` made the production build fail.
- **0 pixels changed** across 16 before/after screenshots (7 pages, desktop and mobile, plus
  an open dropdown and a favorite toggle).

- Elements reachable with Tab: 20 → 30.

![before and after](docs/slopscan-qpick-before-after.png)

### Signal check

| Code | Density (weighted findings per 1k lines) |
| --- | --- |
| AI-generated components ([fixtures/slop](fixtures/slop)) | **~475** |
| Popular open-source Next.js starters (hand-written) | **5–12** |

## Install

```bash
npx @andriidev_ua/slopscan src           # run once
npm i -D @andriidev_ua/slopscan          # or add to the project, then run `slopscan src`
```

Requires Node.js 20+.

## Use it with an AI agent

The repo ships an [Agent Skill](https://agentskills.io) that works in Claude Code, Cursor,
Codex, GitHub Copilot and other agents that read `SKILL.md`:

```bash
npx skills add andriiafanasiev/slopscan --skill frontend-deslop
```

Then ask your agent:

> deslop my branch

The skill scans the changed files, fixes findings highest weight first, re-runs the scan,
runs your typecheck / lint / tests, and reports what it fixed and what it intentionally
left alone.

## CLI

```
slopscan [paths...] [options]

--json                 Machine-readable output (for agents and CI)
--summary              Per-rule summary and score only
--rules <ids>          Only run these rules (comma-separated)
--disable <ids>        Skip these rules
--ignore <parts>       Skip paths containing any of these strings
--design               Also run design rules (AI-looking UI)
--design-only          Only run design rules
--include-tests        Also scan *.test.*, *.spec.*, *.stories.*
--max-score <n>        Exit 1 if the slop score is above n
--list-rules           Print all rules
```

### In CI

```yaml
- run: npx @andriidev_ua/slopscan src --max-score 40
```

Set the limit to today's score: the build passes now and fails when new slop lands.

### Suppressing a finding

```tsx
// slopscan-ignore-next-line index-key
{steps.map((step, i) => <Step key={i} {...step} />)}
```

`slopscan-ignore-line [rule]` works on the same line, `slopscan-ignore-file` in the first five
lines skips a file.

## Rules

Weight: 3 = real bug or wasted render, 2 = clear smell, 1 = noise.
Full docs with before/after and "leave it when": [patterns.md](skills/frontend-deslop/references/patterns.md).

| Rule | Weight | Catches |
| --- | --- | --- |
| `derived-state-effect` | 3 | `useEffect` that only copies props/state into another state |
| `fetch-in-effect` | 2 | `fetch` / `axios` inside `useEffect` |
| `trivial-memo` | 1 | `useMemo(() => user.name, ...)` |
| `trivial-callback-wrapper` | 1 | `onClick={() => save()}` |
| `index-key` | 2 | `key={index}`, `` key={`item-${i}`} ``, `key={Math.random()}` |
| `exhaustive-deps-disabled` | 2 | `eslint-disable ... react-hooks/exhaustive-deps` |
| `react-fc` | 1 | `React.FC<Props>` |
| `unused-react-import` | 1 | `import React from "react"` that is never used |
| `div-button` | 2 | `<div onClick>` without a role |
| `single-child-fragment` | 1 | `<><Header /></>` |
| `needless-use-client` | 2 | `"use client"` with no hooks, handlers, context or browser APIs |
| `any-type` | 2 | `any` |
| `double-cast` | 2 | `as unknown as T` |
| `async-without-await` | 1 | `async` functions that never await |
| `narrating-comment` | 1 | `// Import dependencies`, `// State`, `{/* Header section */}` |
| `console-log` | 1 | `console.log` / `debug` / `info` left in source |
| `swallowed-error` | 2 | `catch (e) { console.error(e) }` and empty catch blocks |
| `conflicting-classes` | 2 | `p-4 p-6`, `flex block`, duplicated classes |
| `arbitrary-scale-value` | 1 | `w-[16px]` instead of `w-4` |
| `redundant-default-class` | 1 | `flex-row`, `border-solid`, `opacity-100` on HTML elements |
| `inline-style-with-tailwind` | 1 | static `style={{...}}` next to `className` |
| `repeated-arbitrary-color` | 1 | the same `bg-[#0f172a]` in 3+ places |

### Design rules (opt-in)

Fixing these changes how the site looks, so they only run with `--design` / `--design-only`.
The skill applies them only when you ask for a design pass ("make it look less AI").

| Rule | Weight | Catches |
| --- | --- | --- |
| `ai-gradient` | 2 | `from-indigo-600 via-purple-600 to-pink-500`, `#667eea → #764ba2` |
| `gradient-text` | 2 | `bg-clip-text text-transparent` headings |
| `emoji-icon` | 2 | `icon: "🚀"`, `<h3>⚡ Fast</h3>` |
| `hype-copy` | 1 | "Unlock the power", "seamless", "supercharge", "next-gen" |
| `glassmorphism` | 1 | `backdrop-blur` over `bg-white/10` |
| `decorative-blob` | 1 | blurred `rounded-full` background orbs |
| `glow-shadow` | 1 | `shadow-purple-500/50` |
| `hover-scale-everywhere` | 1 | the same `hover:scale-105` on 4+ cards |
| `sparkle-icon` | 1 | `Sparkles` / `Wand2` as the "AI" icon |
| `inter-only` | 1 | Inter as the only font |

![AIMAP: AI template to designed site](docs/aimap-design-before-after.png)

A design pass on [AIMAP](https://github.com/andriiafanasiev/AIMAP): 15 design findings to 0 in 6
files. Rainbow gradient logo, gradient buttons and glows became a solid ink style, the purple
wash behind the hero is gone, emoji became real icons. Layout and copy are unchanged.

For a deep visual design review, [Impeccable](https://impeccable.style) is excellent. slopscan
keeps design checks Tailwind-native and in the same pass as the code checks.

Tailwind v3 and v4 are detected from `package.json` and checked with the matching
tailwind-merge version.

## Programmatic API

```js
import { scan } from "@andriidev_ua/slopscan";

const result = scan(["src"], { disable: ["console-log"] });
console.log(result.score, result.findings);
```

## Contributing

A new rule needs three things: the check in `src/rules/`, a case in `fixtures/slop` that
triggers it, and an entry in `patterns.md` with before/after and "leave it when". Any
legit pattern that gets flagged by mistake belongs in `fixtures/clean`.

```bash
npm test
```

## License

MIT
