// Finding this mod's own folder, so the tap's path stays right even when an
// installer renames mods/cockpit. Pure helpers; src/host/env.ts uses them.

/** The folder of a module file, from a URL ("file:///…/main.js?v=3") or a plain path. */
export function dirOfModule(url: string | undefined): string | null {
  if (!url) return null;
  let path = url.replace(/[?#].*$/, "");
  if (path.startsWith("file://")) path = path.slice("file://".length);
  if (!path.startsWith("/")) return null;
  try {
    path = decodeURIComponent(path);
  } catch {
    return null;
  }
  const slash = path.lastIndexOf("/");
  return slash > 0 ? path.slice(0, slash) : null;
}

/**
 * This module's file from a stack trace. Herdr's QuickJS leaves import.meta.url
 * undefined, but its stack frames name the module: "at f (/…/mods/cockpit/main.js?v=3:12:8)".
 */
export function moduleFromStack(stack: string | undefined): string | null {
  const m = /(\/[^\s()]*\/main\.js)(?:\?[^\s:()]*)?:\d+/.exec(stack ?? "");
  return m?.[1] ?? null;
}
