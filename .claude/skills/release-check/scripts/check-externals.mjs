#!/usr/bin/env node
// Externals audit: every peerDependency and every @mansi-manhas/* dependency of a
// publishable package must be in `external` in its tsup.config.ts. A missing
// external gets bundled into dist/ and ships a second copy (e.g. of MUI) to consumers.
// Exits 1 if any package has a problem.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const packagesDir = path.join(rootDir, "packages");
let failed = false;

for (const name of readdirSync(packagesDir)) {
  const dir = path.join(packagesDir, name);
  const manifestPath = path.join(dir, "package.json");
  if (!existsSync(manifestPath)) continue;
  const pkg = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (pkg.private) continue;

  const configPath = path.join(dir, "tsup.config.ts");
  if (!existsSync(configPath)) {
    console.log(`[FAIL] ${pkg.name}: no tsup.config.ts`);
    failed = true;
    continue;
  }
  const match = readFileSync(configPath, "utf8").match(/external\s*:\s*\[([\s\S]*?)\]/);
  const externals = new Set(match ? [...match[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]) : []);

  const required = [
    ...Object.keys(pkg.peerDependencies ?? {}),
    ...Object.keys(pkg.dependencies ?? {}).filter((d) => d.startsWith("@mansi-manhas/")),
  ];
  const missing = required.filter((d) => !externals.has(d));

  if (missing.length) {
    failed = true;
    console.log(`[FAIL] ${pkg.name}: not external in tsup.config.ts: ${missing.join(", ")}`);
  } else {
    console.log(`[ OK ] ${pkg.name}`);
  }
}

process.exit(failed ? 1 : 0);
