import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "rolldown";

// The web demo: Cockpit's own src/ with stand-ins for Herdr's modules, and the
// page around it, written to web/out/ (see README.md in this folder).

const at = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const read = (path: string): string => readFileSync(at(path), "utf8");
/** What a file says at the places in brackets, ready for a page. */
function quote(path: string, where: RegExp): string[] {
  const found = where.exec(read(path));
  if (found === null) throw new Error(`${path} has no ${where}`);
  return found.slice(1).map((s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;"));
}

/** The drawings of the speed bar's looks, as they are in the mod, for `var(--look-…)`. */
function looks(): string {
  const folder = "../mods/cockpit/looks/";
  const rules = readdirSync(at(folder)).map((file) => {
    const drawing = read(folder + file)
      .replaceAll("\n", "")
      .replaceAll('"', "'")
      .replace(/[%#<>]/g, (c) => encodeURIComponent(c));
    return `--look-${file.slice(0, -4)}:url("data:image/svg+xml,${drawing}")`;
  });
  return `:root{${rules.join(";\n")}}\n`;
}

/** The page and the files it loads. What it says about installing is the README's. */
const page = (): Plugin => ({
  name: "page",
  generateBundle() {
    const [needs = "", command = ""] = quote(
      "../README.md",
      /## Install\n\n(.+?)\n\n```sh\n(.+?)\n```/s,
    );
    const [version = ""] = quote("../mods/cockpit/mod.json", /"version": "(.+?)"/);
    const html = read("index.html")
      .replace("%NEEDS%", () => needs)
      .replace("%COMMAND%", () => command)
      .replace("%VERSION%", () => version);
    this.emitFile({ type: "asset", fileName: "index.html", source: html });
    this.emitFile({ type: "asset", fileName: "looks.css", source: looks() });
    for (const [name, from] of [
      ["page.css", "page.css"],
      ["icon.svg", "icon.svg"],
      ["preview.png", "../preview.png"],
      ["fonts/Geist-Regular.woff2", "fonts/Geist-Regular.woff2"],
      ["fonts/GeistMono-Regular.woff2", "fonts/GeistMono-Regular.woff2"],
      ["fonts/OFL.txt", "fonts/OFL.txt"],
    ] as const)
      this.emitFile({ type: "asset", fileName: name, source: readFileSync(at(from)) });
  },
});

export default defineConfig({
  input: at("page.ts"),
  platform: "browser",
  // The root's sends "herdr" to its types.
  tsconfig: false,
  resolve: {
    alias: {
      "gpui-kit": at("herdr/kit.ts"),
      "gpui-base": at("herdr/base.ts"),
      herdr: at("herdr/app.ts"),
      "fs/promises": at("herdr/files.ts"),
    },
  },
  moduleTypes: { ".svg": "text" },
  transform: {
    target: "es2022",
    inject: { fetch: [at("herdr/app.ts"), "fetch"] },
    // Where Cockpit thinks it is installed.
    define: { "import.meta.url": '"file:///home/you/.config/herdr-app/mods/cockpit/main.js"' },
  },
  plugins: [page()],
  output: { dir: at("out"), entryFileNames: "demo.js", format: "iife", minify: true },
});
