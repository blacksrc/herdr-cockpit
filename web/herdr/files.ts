// `fs/promises` for a browser: the demo's few files live in memory (app.ts).
import { files } from "./app.ts";

export const mkdir = async (_path: string, _how?: { recursive?: boolean }): Promise<void> => {};
export const exists = async (path: string): Promise<boolean> => files.has(path);
export const unlink = async (path: string): Promise<void> => void files.delete(path);
export const readdir = async (path: string): Promise<string[]> =>
  [...files.keys()]
    .filter((file) => file.startsWith(`${path}/`))
    .map((file) => file.slice(path.length + 1));
