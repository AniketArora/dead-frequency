import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { shipped } from "./src/assets.ts";

/**
 * Copies only the files the game asks for. `public` also holds source models, full-size textures and test pages,
 * which would make a build seven times larger.
 */
const publicFiles = (): Plugin => ({
  name: "public-files",
  apply: "build",
  transformIndexHtml(_html, { bundle }) {
    for (const chunk of Object.values(bundle ?? {})) {
      if (chunk.type === "chunk" && chunk.facadeModuleId?.endsWith("/src/render.ts")) {
        return [{ tag: "link", attrs: { rel: "modulepreload", href: "/" + chunk.fileName, crossorigin: "", fetchpriority: "low" }, injectTo: "head" }];
      }
    }
  },
  generateBundle() {
    const read = (file: string) => readFileSync(new URL(`./public${file}`, import.meta.url));
    for (const file of shipped(read)) this.emitFile({ type: "asset", fileName: file.slice(1), source: read(file) });
  },
});

export default defineConfig({
  server: { host: "0.0.0.0", port: 5173 },
  // The engine chunk is mostly three.js. Preload the module without running its initialization on the title screen.
  build: { copyPublicDir: false, chunkSizeWarningLimit: 1200 },
  plugins: [publicFiles()],
});
