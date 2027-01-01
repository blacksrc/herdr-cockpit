import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts", "web/**/*.test.ts"],
    environment: "node",
    // Local-time formatting is tested in UTC so the results don't depend on the machine.
    env: { TZ: "UTC" },
  },
  resolve: {
    // The web demo's stand-ins for Herdr's modules, for its tests in web/.
    alias: [
      { find: /^gpui-kit$/, replacement: at("web/herdr/kit.ts") },
      { find: /^gpui-base$/, replacement: at("web/herdr/base.ts") },
      { find: /^herdr$/, replacement: at("web/herdr/app.ts") },
    ],
  },
});
