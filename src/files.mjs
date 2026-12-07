import { readdirSync, statSync, existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname, extname } from "node:path";

const EXTENSIONS = new Set([".tsx", ".jsx", ".ts", ".js", ".mjs", ".cjs", ".mts", ".cts"]);
const IGNORED_DIRS = new Set([
  "node_modules", ".git", ".next", ".nuxt", ".svelte-kit", ".turbo", ".vercel", ".output",
  "dist", "build", "out", "coverage", "storybook-static", ".cache", "generated", "__generated__",
]);
const TEST_FILE = /(\.(test|spec|stories|story)\.[cm]?[jt]sx?$)|(^|\/)(__tests__|__mocks__|e2e)\//;
const SKIP_FILE = /(\.d\.ts$)|(\.min\.js$)|((^|\/)(next-env\.d\.ts|.*\.config\.[cm]?[jt]s)$)/;

export function collectFiles(paths, { includeTests = false, ignore = [] } = {}) {
  const files = [];
  const visit = (path) => {
    const rel = path.replaceAll("\\", "/");
    if (ignore.some((pattern) => rel.includes(pattern))) return;
    const stat = statSync(path);
    if (stat.isDirectory()) {
      for (const entry of readdirSync(path)) {
        if (IGNORED_DIRS.has(entry) || entry.startsWith(".")) continue;
        visit(join(path, entry));
      }
      return;
    }
    if (!EXTENSIONS.has(extname(path))) return;
    if (SKIP_FILE.test(rel)) return;
    if (!includeTests && TEST_FILE.test(rel)) return;
    files.push(resolve(path));
  };
  for (const p of paths) visit(p);
  return [...new Set(files)].sort();
}

/** Look upwards from `start` for package.json / tsconfig.json to learn about the project. */
export function detectProject(start) {
  const info = { tailwindMajor: 3, jsxRuntime: "automatic" };
  let dir = resolve(start);
  if (existsSync(dir) && statSync(dir).isFile()) dir = dirname(dir);
  for (let i = 0; i < 8; i++) {
    const pkgPath = join(dir, "package.json");
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
        const version = { ...pkg.dependencies, ...pkg.devDependencies }.tailwindcss;
        const major = version && /(\d+)/.exec(version)?.[1];
        if (major) info.tailwindMajor = Number(major);
      } catch {
        // Unreadable package.json: keep defaults.
      }
      const tsconfig = join(dir, "tsconfig.json");
      if (existsSync(tsconfig) && /"jsx"\s*:\s*"react"/.test(readFileSync(tsconfig, "utf8"))) {
        info.jsxRuntime = "classic";
      }
      break;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return info;
}
