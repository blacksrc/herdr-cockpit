// All that a test here needs of Node: its own types say other things about files than Herdr's do.
declare module "node:vm" {
  export function runInThisContext(code: string, options: { timeout: number }): unknown;
}
