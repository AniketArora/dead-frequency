import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { shipped } from "./src/assets.ts";
import { pwa } from "./scripts/vite-pwa.ts";

/**
 * Copies only the files the game asks for. `public` also holds source models, full-size textures and test pages,
 * which would make a build seven times larger.
 */
const publicFiles = (): Plugin => ({
  name: "public-files",
  apply: "build",
  transformIndexHtml(_html, { bundle }) {
    return Object.values(bundle ?? {}).flatMap(chunk => {
      if (chunk.type !== "chunk" || !(chunk.name === "three" || chunk.facadeModuleId?.endsWith("/src/render.ts"))) return [];
      return [{ tag: "link", attrs: { rel: "modulepreload", href: "/" + chunk.fileName, crossorigin: "", fetchpriority: "low" }, injectTo: "head" as const }];
    });
  },
  generateBundle() {
    const read = (file: string) => readFileSync(new URL(`./public${file}`, import.meta.url));
    for (const file of shipped(read)) this.emitFile({ type: "asset", fileName: file.slice(1), source: read(file) });
  },
});

export default defineConfig({
  server: { host: "0.0.0.0", port: 5173, allowedHosts: true },
  build: {
    copyPublicDir: false,
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: "three", test: /[\\/]node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
  plugins: [publicFiles(), pwa()],
});
