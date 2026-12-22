import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(projectRoot, "src");
const supportedExtensions = [
  ".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs",
  ".json", ".css", ".scss", ".sass", ".less", ".svg", ".png", ".jpg",
  ".jpeg", ".webp", ".gif", ".woff", ".woff2", ".ttf", ".mp3", ".wav",
];

function walk(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });
}

function resolveLocalImport(importer, specifier) {
  const cleanSpecifier = specifier.split(/[?#]/, 1)[0];
  const base = path.resolve(path.dirname(importer), cleanSpecifier);
  const candidates = [
    base,
    ...supportedExtensions.map((extension) => `${base}${extension}`),
    ...["index.ts", "index.tsx", "index.js", "index.jsx"].map((name) => path.join(base, name)),
  ];
  return candidates.some((candidate) => fs.existsSync(candidate));
}

const sourceFiles = walk(sourceRoot).filter((file) => /\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(file));
const importPattern = /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\s*\(\s*)["'](\.[^"']+)["']/g;
const missing = [];

for (const file of sourceFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const match of content.matchAll(importPattern)) {
    const specifier = match[1];
    if (!resolveLocalImport(file, specifier)) {
      const relativeFile = path.relative(projectRoot, file).split(path.sep).join("/");
      missing.push(`${relativeFile} -> ${specifier}`);
    }
  }
}

if (missing.length) {
  console.error("Missing relative source imports in the GitHub checkout:");
  for (const item of missing) console.error(` - ${item}`);
  process.exit(1);
}

console.log(`PASS: checked ${sourceFiles.length} source files; all relative imports resolve.`);
