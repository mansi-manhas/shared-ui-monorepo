#!/usr/bin/env node
// Live demo: bumping a peerDependencies floor (react 17->18, mui v4->v5,
// react-router-dom v5->v6) is a semver-MAJOR breaking change entirely on its
// own, even with zero source code touched, because it changes what a
// consumer must already have installed.
//
// Packs the current @mansi-manhas/navigation-ui and tries installing it into
// two throwaway "consumer" fixtures with plain `npm install`: one still on
// this package's *previous* peer floor (React 17 + react-router v5), one on
// the current floor (React 18 + react-router v6). Same tarball, same
// command — the only difference is what the consumer already has installed.
//
// Nothing here touches the repo. Both fixtures and the packed tarball live
// under the OS temp dir and are deleted when the script exits.

import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const navUiDir = path.join(rootDir, "packages", "navigation-ui");
const componentsUiDir = path.join(rootDir, "packages", "components-ui");

// navigation-ui depends on the private, GitHub-Packages-only
// @mansi-manhas/components-ui. `pnpm pack` bakes `workspace:*` down to a
// real version number, so the consumer fixture also needs that tarball as a
// `file:` dependency — otherwise npm tries (and 404s) to fetch it from the
// public registry we're using for react/react-dom/react-router-dom below.
function buildAndPack(pkgDir, label) {
  console.log(`Building ${label}...\n`);
  execFileSync("pnpm", ["--filter", label, "build"], { cwd: rootDir, stdio: "inherit" });
  const packDir = mkdtempSync(path.join(tmpdir(), `${label.replace("/", "-")}-pack-`));
  execFileSync("pnpm", ["pack", "--pack-destination", packDir], { cwd: pkgDir, stdio: "inherit" });
  return { packDir, tarballPath: path.join(packDir, readdirSync(packDir).find((f) => f.endsWith(".tgz"))) };
}

const componentsUiPack = buildAndPack(componentsUiDir, "@mansi-manhas/components-ui");
const navUiPack = buildAndPack(navUiDir, "@mansi-manhas/navigation-ui");
const tarballPath = navUiPack.tarballPath;

function tryConsumer(label, deps) {
  const consumerDir = mkdtempSync(path.join(tmpdir(), "navigation-ui-consumer-"));
  const consumerManifest = {
    name: "consumer-demo",
    private: true,
    version: "0.0.0",
    dependencies: {
      ...deps,
      "@mansi-manhas/components-ui": `file:${componentsUiPack.tarballPath}`,
      "@mansi-manhas/navigation-ui": `file:${tarballPath}`,
    },
  };
  writeFileSync(path.join(consumerDir, "package.json"), JSON.stringify(consumerManifest, null, 2));

  console.log(`\n=== ${label} ===`);
  console.log(`consumer's package.json (${path.join(consumerDir, "package.json")}):\n`);
  console.log(JSON.stringify(consumerManifest, null, 2));
  console.log();

  try {
    execFileSync("npm", ["install", "--registry", "https://registry.npmjs.org"], {
      cwd: consumerDir,
      stdio: "inherit",
    });
    console.log(`\n[PASS] install succeeded.`);
  } catch {
    console.log(`\n[FAIL] install rejected above — before any code ran, before any test executed.`);
  } finally {
    rmSync(consumerDir, { recursive: true, force: true });
  }
}

tryConsumer("Legacy consumer — React 17 + react-router v5", {
  react: "17.0.2",
  "react-dom": "17.0.2",
  "react-router-dom": "5.3.4",
});

tryConsumer("Current consumer — React 18 + react-router v6", {
  react: "18.0.0",
  "react-dom": "18.0.0",
  "react-router-dom": "6.30.6",
});

rmSync(componentsUiPack.packDir, { recursive: true, force: true });
rmSync(navUiPack.packDir, { recursive: true, force: true });
