// Copies Herdr's generated type files into types/herdr after a Herdr update.
// Run with `pnpm types:sync` (Node runs this TypeScript directly).
import { copyFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const herdrHome = process.env.HERDR_APP_HOME ?? join(homedir(), ".config", "herdr-app");
const target = fileURLToPath(new URL("../types/herdr/", import.meta.url));

for (const file of ["herdr.d.ts", "gpui-kit.d.ts"]) {
  const from = join(herdrHome, file);
  if (!existsSync(from)) {
    console.error(`Missing ${from}: start the Herdr app once so it writes its types.`);
    process.exit(1);
  }
  copyFileSync(from, join(target, file));
  console.log(`types/herdr/${file} <- ${from}`);
}
console.log("Update the version noted in types/herdr/README.md.");
