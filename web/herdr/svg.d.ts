/** An SVG file's text, put in by the build. */
declare module "*.svg" {
  const text: string;
  export default text;
}
