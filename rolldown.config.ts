import { defineConfig } from "rolldown";

// Herdr loads mods/cockpit/main.js as an ES module in QuickJS. Its own modules
// (gpui-kit, gpui-base, herdr, fs/promises) are provided at run time.
export default defineConfig({
  input: "src/main.ts",
  platform: "neutral",
  external: ["gpui-kit", "gpui-base", "herdr", "fs/promises"],
  transform: { target: "es2022" },
  output: {
    file: "mods/cockpit/main.js",
    format: "esm",
    minify: false,
    sourcemap: false,
    banner:
      "// Cockpit for Herdr, built from src/ by Rolldown. Edit the TypeScript in src/, not this file.\n",
  },
});
