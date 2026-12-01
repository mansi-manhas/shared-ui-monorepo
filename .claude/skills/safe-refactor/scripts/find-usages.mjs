#!/usr/bin/env node
// Lists every consumer of a published component across packages/*/src.
// Generalised from scripts/find-breadcrumbs-usage.mjs (keep that one: navigation-ui's docs reference it).
//
// Usage:
//   node .claude/skills/safe-refactor/scripts/find-usages.mjs <Component> <package> [--old <prop>] [--new <prop>]
//
// Examples:
//   find-usages.mjs Breadcrumbs @mansi-manhas/navigation-ui --old items --new trail
//   find-usages.mjs DatePicker @mansi-manhas/components-ui
//
// Reports: files that import the component (including aliased imports and
// re-exports), every JSX call site, and, with --old/--new, which call sites
// use which prop. Regex-based, not an AST: good enough for this repo; a real
// migration at scale would use ts-morph or jscodeshift.
// Exit code: 0 always (it's an audit). Exits 2 on bad arguments.

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const value = args[i + 1];
  args.splice(i, 2);
  return value;
};
const oldProp = flag("--old");
const newProp = flag("--new");
const [component, pkgName] = args;

if (!component || !pkgName || !/^[A-Z]\w*$/.test(component)) {
  console.error("Usage: find-usages.mjs <Component> <@mansi-manhas/package> [--old <prop>] [--new <prop>]");
  process.exit(2);
}

// .claude/skills/safe-refactor/scripts -> repo root
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const packagesDir = path.join(rootDir, "packages");
const ownerDir = pkgName.split("/")[1];

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist") continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (/\.tsx?$/.test(entry)) files.push(full);
  }
  return files;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const pkgRe = escapeRe(pkgName);
// import { A, Component as Alias, type B } from "pkg";   and   export { Component } from "pkg";
const namedFromPkg = new RegExp(`(import|export)\\s+(?:type\\s+)?\\{([^}]*)\\}\\s*from\\s*["']${pkgRe}["']`, "g");
// Inside the owning package, consumers import from a relative path.
const namedFromRelative = new RegExp(`(import|export)\\s+(?:type\\s+)?\\{([^}]*)\\}\\s*from\\s*["'](\\.[^"']*)["']`, "g");

function localNames(specList) {
  const names = [];
  for (const raw of specList.split(",")) {
    const spec = raw.trim().replace(/^type\s+/, "");
    const m = spec.match(/^(\w+)(?:\s+as\s+(\w+))?$/);
    if (m && m[1] === component) names.push(m[2] ?? m[1]);
  }
  return names;
}

const importers = [];
const reExporters = [];
const sites = []; // { file, line, prop: "old" | "new" | "both" | "neither" }

for (const pkg of readdirSync(packagesDir)) {
  const srcDir = path.join(packagesDir, pkg, "src");
  try {
    statSync(srcDir);
  } catch {
    continue;
  }
  for (const file of walk(srcDir)) {
    if (pkg === ownerDir && path.basename(file).replace(/\.tsx?$/, "") === component) continue;
    const contents = readFileSync(file, "utf8");
    const rel = path.relative(rootDir, file);

    const aliases = new Set();
    const patterns = pkg === ownerDir ? [namedFromPkg, namedFromRelative] : [namedFromPkg];
    for (const re of patterns) {
      for (const m of contents.matchAll(re)) {
        const names = localNames(m[2]);
        if (!names.length) continue;
        if (m[1] === "export") reExporters.push(rel);
        else names.forEach((n) => aliases.add(n));
      }
    }
    if (!aliases.size) continue;
    importers.push(rel);

    for (const alias of aliases) {
      // Stop at the first ">" that isn't part of an arrow "=>".
      const tagRe = new RegExp(`<${alias}\\b(?:=>|[^>])*?\\/?>`, "g");
      for (const m of contents.matchAll(tagRe)) {
        const tag = m[0];
        const line = contents.slice(0, m.index).split("\n").length;
        const hasOld = oldProp ? new RegExp(`\\b${escapeRe(oldProp)}\\s*=`).test(tag) : false;
        const hasNew = newProp ? new RegExp(`\\b${escapeRe(newProp)}\\s*=`).test(tag) : false;
        const prop = hasOld && hasNew ? "both" : hasOld ? "old" : hasNew ? "new" : "neither";
        sites.push({ file: rel, line, prop });
      }
    }
  }
}

console.log(`Consumers of ${component} from ${pkgName}\n`);
console.log(`Files importing it (${importers.length}):`);
importers.forEach((f) => console.log(`  ${f}`));
if (reExporters.length) {
  console.log(`\nRe-exported by (${reExporters.length}) — public API, removal breaks their consumers too:`);
  reExporters.forEach((f) => console.log(`  ${f}`));
}

console.log(`\nJSX call sites (${sites.length}):`);
const label = { old: `[ ] ${oldProp}`, new: `[x] ${newProp}`, both: `[!] both ${oldProp} and ${newProp}`, neither: "" };
for (const s of sites) console.log(`  ${s.file}:${s.line}${oldProp || newProp ? `  ${label[s.prop]}` : ""}`);

const owners = new Set(importers.concat(reExporters).map((f) => f.split(path.sep)[1]));
console.log(`\nPackages affected: ${[...owners].join(", ") || "none"}`);
if (oldProp) {
  const legacy = sites.filter((s) => s.prop === "old" || s.prop === "both");
  console.log(`${legacy.length} call site(s) still pass \`${oldProp}\`. Removal (a major) waits until this is 0.`);
}
