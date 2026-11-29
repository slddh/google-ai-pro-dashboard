import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname);
const distDir = resolve(root, "dist");

rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });

// 复制 manifest.json、popup.html 与 icons
cpSync(resolve(root, "public"), distDir, { recursive: true });

// 分别打包 background、content、popup（IIFE / ESM 对 MV3 兼容性最佳）
await Promise.all([
  build({
    entryPoints: [resolve(root, "src/background/service_worker.ts")],
    outfile: resolve(distDir, "background.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "chrome120",
  }),
  build({
    entryPoints: [resolve(root, "src/content/content.ts")],
    outfile: resolve(distDir, "content.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "chrome120",
  }),
  build({
    entryPoints: [resolve(root, "src/popup/popup.ts")],
    outfile: resolve(distDir, "popup.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "chrome120",
  }),
]);

console.log("Chrome 扩展打包完成 -> apps/extension/dist");
