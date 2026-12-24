import { readFileSync, existsSync } from "node:fs";

const root = "public/superadobe";
const requiredFiles = [
  `${root}/index.html`,
  `${root}/library.html`,
  `${root}/README.md`
];
for (const file of requiredFiles) {
  if (!existsSync(file)) throw new Error(`Missing required file: ${file}`);
}
const html = readFileSync(`${root}/index.html`, "utf8");
const library = readFileSync(`${root}/library.html`, "utf8");

if (!/<html[^>]*lang=["']ar["'][^>]*dir=["']rtl["']|<html[^>]*dir=["']rtl["'][^>]*lang=["']ar["']/.test(html)) {
  throw new Error("Studio must declare Arabic language and RTL direction");
}
for (const id of ["plan", "shapes", "labels", "geometryAlerts", "export", "save", "apply", "recalc"]) {
  if (!new RegExp(`id=["']${id}["']`).test(html)) throw new Error(`Missing studio element: ${id}`);
}
if (!html.includes('href="library.html"')) throw new Error("Studio header must link to the resource library");
if (!/<script[^>]*>[\s\S]*?<\/script>/i.test(html)) throw new Error("No inline application script found");
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).filter(s => s.trim());
for (const [i, source] of scripts.entries()) {
  try { new Function(source); }
  catch (error) { throw new Error(`Inline JavaScript #${i + 1} syntax error: ${error.message}`); }
}
const links = [...library.matchAll(/<a\s+[^>]*href=["']([^"']+)["']/gi)].map(m => m[1]);
if (links.length < 10) throw new Error(`Expected curated source links; found ${links.length}`);
if (!library.includes("One Community") || !library.includes("Natural Building Blog") || !library.includes("Appropedia")) {
  throw new Error("Resource library is missing a required reference category");
}
console.log(`Superadobe checks passed: ${requiredFiles.length} files, ${scripts.length} script(s), ${links.length} links.`);
