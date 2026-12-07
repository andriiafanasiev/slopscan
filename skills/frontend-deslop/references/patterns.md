# Frontend slop patterns

Every pattern below has a rule id that `slopscan` reports. Each entry says what the
detector looks for, how to fix it, and when to leave the code alone.

The golden rule for every fix: **behavior must not change**. If a fix could change
what the user sees or what the code does, leave it and say why.

Weights: 3 = almost always a real bug or wasted render, 2 = clear smell, 1 = noise.

---

## React

### derived-state-effect

**Weight 3.** A `useEffect` whose body only calls state setters, driven by non-empty deps.
The state is derived from props or other state, so it costs an extra render and can
show stale values for one frame.

```tsx
// Before
const [fullName, setFullName] = useState("");
useEffect(() => {
  setFullName(`${first} ${last}`);
}, [first, last]);

// After
const fullName = `${first} ${last}`;
```

**Fix:** delete the state and the effect, compute the value during render. Wrap in
`useMemo` only if the computation is genuinely expensive.

**Leave it when:** the setter is also called from event handlers (the state is not purely
derived), or the effect resets state on purpose when an id changes (then prefer
`key={id}` on the component instead, which is still a fix).

### fetch-in-effect

**Weight 2.** `fetch()` inside `useEffect`. No caching, no dedupe, race conditions on fast
prop changes, and a loading waterfall.

```tsx
// Before
"use client";
const [posts, setPosts] = useState([]);
useEffect(() => {
  fetch("/api/posts").then((r) => r.json()).then(setPosts);
}, []);

// After (Next.js App Router, server component)
const posts = await fetch("https://api.example.com/posts").then((r) => r.json());

// After (client, with a data library)
const { data: posts } = useQuery({ queryKey: ["posts"], queryFn: getPosts });
```

**Fix:** in Next.js App Router move the fetch to a server component. Otherwise use the
data library the project already has (TanStack Query, SWR). Do not add a new dependency
without asking.

**Leave it when:** the project has no data library and is not using a server-rendering
framework. Then at minimum add an `ignore` flag / `AbortController` to prevent races.

### trivial-memo

**Weight 1.** `useMemo` that returns a variable, a property access, a literal, or a tiny
expression. Memoization costs more than it saves.

```tsx
// Before
const items = useMemo(() => data.items, [data.items]);
const total = useMemo(() => a + b, [a, b]);

// After
const items = data.items;
const total = a + b;
```

**Leave it when:** the value is passed to a `memo()` child or used as an effect dependency
and referential identity matters (rare for primitives, never for `data.items` which is
already stable).

### trivial-callback-wrapper

**Weight 1.** An event prop that wraps a call with no arguments: `onClick={() => save()}`.

```tsx
// Before
<button onClick={() => handleSave()}>Save</button>

// After
<button onClick={handleSave}>Save</button>
```

**Leave it when:** the called function accepts optional parameters. Passing it directly
would hand it the event object as the first argument and change behavior.

### index-key

**Weight 2.** `key={index}`, `key={i}`, `` key={`item-${index}`} `` or `key={Math.random()}`.
Breaks state and animations when the list is reordered, filtered or prepended.
`Math.random()` remounts every item on every render.

```tsx
// Before
{todos.map((todo, index) => <Todo key={index} todo={todo} />)}

// After
{todos.map((todo) => <Todo key={todo.id} todo={todo} />)}
```

**Leave it when:** the list is static and never reordered, and items have no stable id.
Say so in a short comment.

### exhaustive-deps-disabled

**Weight 2.** `// eslint-disable-next-line react-hooks/exhaustive-deps`. Almost always hides
a stale closure bug or an effect that should not exist.

**Fix:** remove the disable and fix the deps. Typical fixes: move the function inside the
effect, use `useEffectEvent` (React 19.2+) for non-reactive logic, or remove the effect
entirely (see `derived-state-effect`).

**Leave it when:** you cannot prove the fix keeps behavior. Then leave a comment that
explains why the dependency is intentionally excluded.

### react-fc

**Weight 1.** `React.FC`, `FC<Props>`, `React.FunctionComponent`. Adds nothing over typed
props and hides the return type.

```tsx
// Before
const Card: React.FC<CardProps> = ({ title }) => <h2>{title}</h2>;

// After
function Card({ title }: CardProps) {
  return <h2>{title}</h2>;
}
```

### unused-react-import

**Weight 1.** `import React from "react"` (or `import * as React`) where `React` is never
used. Not needed with the automatic JSX runtime (React 17+).

**Fix:** remove the default import, keep named imports.

Also reported: `import { React } from "react"`. React has no named export `React`, so this is
not noise but a build error (`'React' is not exported from 'react'`). Remove it from the braces.

**Leave it when:** `tsconfig.json` has `"jsx": "react"` (classic runtime).

### div-button

**Weight 2.** `<div onClick>` or `<span onClick>` without a `role`. Not focusable, not
keyboard accessible, invisible to screen readers.

```tsx
// Before
<div className="card" onClick={open}>...</div>

// After
<button type="button" className="card text-left" onClick={open}>...</button>
```

**Fix:** use `<button type="button">` or `<a>` for navigation.

A `<button>` is `inline-block` and centers its text, a `<div>` is `block` and left-aligned.
Keep the layout identical: add `block w-full text-left` (or `text-start`) when the div was a
full-width row, and move the click handler to the smallest element that should be clickable.
For a clickable image, wrap it: `<button type="button" aria-label="..."><img alt="" /></button>`.

**Leave it when:** the click handler is only for event delegation or stopping
propagation, and a real interactive element sits inside.

### single-child-fragment

**Weight 1.** `<>` wrapping exactly one element.

```tsx
// Before
return (
  <>
    <Header />
  </>
);

// After
return <Header />;
```

Fragments wrapping a single `{expression}` are not reported: `<>{children}</>` is a
legitimate way to return a ReactNode as an element.

---

## Next.js

### needless-use-client

**Weight 2.** A file marked `"use client"` that uses no hooks, no event handlers, no browser
globals (`window`, `document`, `localStorage`, ...), no context, no `memo`/`forwardRef`.
It ships JS to the browser for nothing.

**Fix:** remove the directive. If a parent imports it from a server component, it now
renders on the server.

**Leave it when:** the file re-exports or renders a third-party component that requires a
client boundary and the library does not mark itself `"use client"`, or the module
must run in the browser for another reason. Check imports before removing.

---

## TypeScript

### any-type

**Weight 2.** `: any`, `as any`, `<any>`, `any[]`.

**Fix:** use the real type. If unknown, use `unknown` and narrow. For third-party gaps,
write a minimal local type.

**Leave it when:** typing it correctly needs a large refactor. Leave a `// TODO:` with the
reason instead of silent `any`.

### double-cast

**Weight 2.** `value as unknown as Something`. Turns off the type checker for that value.

**Fix:** fix the types at the source, or validate at runtime (zod, valibot, a type guard).

### async-without-await

**Weight 1.** An `async` function with no `await` inside. Misleading, and wraps return
values in a Promise for no reason.

**Fix:** drop `async` (and update callers if they relied on a Promise).

**Not reported:** files with `"use server"` (server actions must be async) and Next.js route
handlers (`GET`, `POST`, ...) and `generateMetadata` / `generateStaticParams`.

**Leave it when:** the function implements an interface or prop type that requires a
Promise return.

---

## General

### narrating-comment

**Weight 1.** Comments that restate the code or act as filler section headers:
`// Import dependencies`, `// State`, `// Handle click`, `{/* Header section */}`,
`// This component renders the card`, `// Loop through items`.

**Fix:** delete them. Keep comments that explain *why*, not *what*.

### console-log

**Weight 1.** `console.log`, `console.debug`, `console.info`, `console.table`, `console.dir`
left in source.

**Fix:** remove, or replace with the project's logger if the output is intended.

### swallowed-error

**Weight 2.** A `catch` block that is empty or only logs to the console. The user sees
nothing, the caller thinks it worked.

```ts
// Before
try {
  await saveProfile(data);
} catch (error) {
  console.error(error);
}

// After (pick what fits the call site)
try {
  await saveProfile(data);
} catch (error) {
  setError("Could not save profile");
  reportError(error);
}
```

**Fix:** surface the failure (UI state, toast, rethrow, return an error result) or remove
the `try` and let the error boundary handle it.

**Leave it when:** failure is genuinely ignorable (e.g. analytics ping). Then add a comment
saying so.

---

## Tailwind CSS

### conflicting-classes

**Weight 2.** Two classes in the same string that set the same property: `p-4 p-6`,
`flex block`, `text-sm text-base`, or the same class twice. In plain CSS the winner is
decided by stylesheet order, not class order, so this is a real bug, not just noise.

**Fix:** keep the one that matches the intended design (usually the last one), delete the
other.

**Leave it when:** the project defines custom theme names that tailwind-merge does not know
(e.g. a custom `text-title` font size next to a `text-*` color). That is a false positive.

### arbitrary-scale-value

**Weight 1.** Arbitrary values that already exist on the default scale: `w-[16px]` (= `w-4`),
`mt-[8px]` (= `mt-2`), `text-[14px]` (= `text-sm`), `gap-[1rem]` (= `gap-4`).

**Fix:** use the scale class from the suggestion.

Font sizes are different: `text-xl` also sets `line-height`, `text-[20px]` does not. Replacing
it changes the rendering. Apply a font-size suggestion only when the same class string already
sets `leading-*`; otherwise skip it and report it.

### redundant-default-class

**Weight 1.** Classes that set the browser default on a plain HTML element: `flex-row`,
`flex-nowrap`, `border-solid`, `static`, `opacity-100`, `visible`.

Only reported on lowercase HTML elements with a plain string `className`, never on
components, because there they may be overriding a component default.

### inline-style-with-tailwind

**Weight 1.** An HTML element with both `className` and a `style={{...}}` that contains only
static values.

```tsx
// Before
<div className="rounded-lg p-4" style={{ marginTop: 12, color: "#64748b" }} />

// After
<div className="mt-3 rounded-lg p-4 text-slate-500" />
```

**Leave it when:** values are dynamic (props, state, CSS variables). Those are not reported.

### repeated-arbitrary-color

**Weight 1.** The same arbitrary color (`bg-[#3b82f6]`, `text-[rgb(...)]`) used in 3 or more
places across the project. That is a design token that was never named.

**Fix:** add it to the theme once and use the token:

```css
/* Tailwind v4: in the main CSS file */
@theme {
  --color-brand: #3b82f6;
}
```

```js
// Tailwind v3: tailwind.config.js
theme: { extend: { colors: { brand: "#3b82f6" } } }
```

then replace `bg-[#3b82f6]` with `bg-brand` everywhere. Name the token by its role (`ink`,
`surface-dark`, `muted`), and never reuse a name that already exists in the default palette
(`gray`, `slate`, ...): in v3 `extend.colors.gray = "#..."` replaces the whole gray scale and
silently breaks every `bg-gray-200` in the project.

---

## Design (opt-in: `--design`)

These rules find visual defaults that make a UI read as AI-generated. Unlike everything
above, fixing them **changes how the site looks**, on purpose. Only fix them when the user
asks for a design pass, and follow the "Design pass" section of SKILL.md.

### ai-gradient

**Weight 2.** A gradient whose stops mix purple / violet / indigo / fuchsia with another hue
(`from-indigo-600 via-purple-600 to-pink-500`), or an inline `linear-gradient` with the
classic `#667eea → #764ba2`. The single most recognizable AI default.

```tsx
// Before
<section className="bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 text-white">

// After: one brand color, or a quiet same-hue surface
<section className="bg-stone-50 text-stone-900">
```

**Leave it when:** the gradient is the documented brand (logo, brand guidelines). Same-hue
tonal gradients (`from-indigo-500 to-indigo-700`) are not reported.

### gradient-text

**Weight 2.** `bg-clip-text text-transparent` with a gradient. Decorative, lower contrast,
unreadable in forced-colors mode.

**Fix:** solid text color. Create emphasis with size, weight or a display typeface.

### emoji-icon

**Weight 2.** Emoji in UI copy or used as icons (`icon: "🚀"`, `<h3>⚡ Fast</h3>`).

**Fix:** use the icon library the project already has (lucide-react, heroicons, ...) with an
icon that names the actual feature, or drop the icon. Flags in a language switcher, `©`,
`®`, `™` and arrows are not reported.

### hype-copy

**Weight 1.** Generic marketing phrases: "unlock the power", "seamless", "supercharge",
"cutting-edge", "next-gen", "to the next level", "blazing fast"...

**Fix:** never invent facts. Propose a specific rewrite only from what the code and README
say the product does, and list every rewrite for the user to approve.

### glassmorphism

**Weight 1.** `backdrop-blur` over a nearly transparent surface (`bg-white/10`). Sticky navs
with a mostly opaque surface (`bg-white/80`) are not reported.

**Fix:** a solid surface with a 1px border.

### decorative-blob

**Weight 1.** An absolutely positioned, `rounded-full`, heavily blurred shape used as a
background orb.

**Fix:** remove it. If the section looks empty without it, the section needs real content
(a product screenshot, a customer logo row), not decoration.

### glow-shadow

**Weight 1.** Colored shadows like `shadow-purple-500/50` or `shadow-[0_0_30px_#a855f7]`.

**Fix:** a neutral shadow (`shadow-sm`) or none.

### hover-scale-everywhere

**Weight 1.** The same `hover:scale-105` / `hover:-translate-y-1` on 4+ cards or panels. Small
icons with a consistent hover are not counted.

**Fix:** keep motion for the one or two things that are the main action; use a border or
background color change on the rest.

### sparkle-icon

**Weight 1.** `Sparkles`, `Wand2`, `WandSparkles`, `Stars` icons: the stock symbol for "AI".

**Fix:** an icon that says what the feature does (search, summarize, translate), or none.

### inter-only

**Weight 1.** `next/font` loads Inter and nothing else.

**Fix:** pair Inter with a display face for headings, or pick a body face that fits the brand.
**Leave it when:** the brand chose Inter deliberately (check the design system or README).
