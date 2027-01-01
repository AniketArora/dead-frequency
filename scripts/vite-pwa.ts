import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

/** Files for installing the game and sharing links to it. scripts/pwa-art.mjs draws the pictures. */
export const PWA_FILES = ["/manifest.webmanifest", "/og.png", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-512.png", "/icons/apple-touch-icon.png"];
/** Never fetched by the game, so the worker leaves it alone. */
const UNCACHED = new Set(["sw.js", "og.png", "index.html"]);
const REV = 16;

const read = (file: string) => readFileSync(new URL(`../public${file}`, import.meta.url));
const hash = (source: string | Uint8Array) => createHash("sha256").update(source).digest("hex");

/**
 * Ships the manifest, icons and link-preview image, and writes `sw.js` with this build's file list: every hashed
 * chunk, and a content hash for each game file from `public`, whose names stay the same between deploys.
 */
export const pwa = (): Plugin => ({
  name: "pwa",
  apply: "build",
  generateBundle: {
    order: "post",
    handler(_options, bundle) {
      for (const file of PWA_FILES) this.emitFile({ type: "asset", fileName: file.slice(1), source: read(file) });
      const html = bundle["index.html"];
      const page = html?.type === "asset" ? String(html.source) : "";
      const entry = page.match(/<script type="module"[^>]*\ssrc="(\/assets\/[^"]+\.js)"/)?.[1];
      if (!entry) throw new Error("pwa: no entry chunk in index.html");
      const assets: string[] = [], files: Record<string, string> = {};
      for (const [name, output] of Object.entries(bundle)) {
        if (name.startsWith("assets/")) assets.push("/" + name);
        else if (!UNCACHED.has(name)) files["/" + name] = hash(output.type === "asset" ? output.source : output.code).slice(0, REV);
      }
      // Assets emitted in this hook may not be in `bundle` yet.
      for (const file of PWA_FILES) if (!UNCACHED.has(file.slice(1))) files[file] = hash(read(file)).slice(0, REV);
      assets.sort();
      const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
      const id = hash(JSON.stringify({ entry, assets, sorted })).slice(0, 12);
      const build = JSON.stringify({ id, entry, assets, files: sorted });
      const worker = read("/sw.js").toString().replace(/\/\*DF_BUILD\*\/[\s\S]*?\/\*DF_BUILD_END\*\//, () => build);
      if (!worker.includes(`"${id}"`)) throw new Error("pwa: sw.js has no BUILD placeholder");
      this.emitFile({ type: "asset", fileName: "sw.js", source: worker });
    },
  },
});
