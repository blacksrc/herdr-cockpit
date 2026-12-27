// Where Cockpit's files are. Host calls happen on first use (in init or a
// task), never at module load, as Herdr asks.

import { appHome, home } from "herdr";
import { dirOfModule, moduleFromStack } from "../core/paths.ts";

export interface Paths {
  home: string;
  /** This mod's folder: mods/cockpit, or whatever an installer renamed it to. */
  modDir: string;
  tapScript: string;
  /** Where cockpit-tap saves readings. Must match `dir=` in bin/cockpit-tap. */
  tapDir: string;
  configDir: string;
  configFile: string;
  /** The person's own dates, the Dates page's "Mine" lane. */
  datesFile: string;
  /** Herdr's layouts, one file each. */
  layoutsDir: string;
}

let cached: Paths | null = null;

export function paths(): Paths {
  if (cached) return cached;
  const h = home();
  const app = appHome();
  let url: string | undefined;
  try {
    url = import.meta.url ?? moduleFromStack(new Error("where am I").stack) ?? undefined;
  } catch {
    url = undefined;
  }
  // Herdr loads mods from <appHome>/mods/<name>, but names a symlinked one (a
  // development install) by its target. The tap must use Herdr's path either way.
  const loadedFrom = dirOfModule(url);
  const name = loadedFrom ? loadedFrom.slice(loadedFrom.lastIndexOf("/") + 1) : "cockpit";
  const modDir = `${app}/mods/${name || "cockpit"}`;
  cached = {
    home: h,
    modDir,
    tapScript: `${modDir}/bin/cockpit-tap`,
    tapDir: `${h}/.cache/herdr-cockpit/claude`,
    configDir: `${app}/data/cockpit`,
    configFile: `${app}/data/cockpit/config.json`,
    datesFile: `${app}/data/cockpit/dates.json`,
    layoutsDir: `${app}/layouts`,
  };
  return cached;
}
