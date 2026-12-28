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
  generateBundle() {
    const read = (file: string) => readFileSync(new URL(`./public${file}`, import.meta.url));
    for (const file of shipped(read)) this.emitFile({ type: "asset", fileName: file.slice(1), source: read(file) });
  },
});

export default defineConfig({
  server: { host: "0.0.0.0", port: 5173 },
  // The engine chunk is mostly three.js. It loads behind the title, so its size is expected.
  build: { copyPublicDir: false, chunkSizeWarningLimit: 1200 },
  plugins: [publicFiles()],
});
