import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    // Local-time formatting is tested in UTC so the results don't depend on the machine.
    env: { TZ: "UTC" },
  },
});
