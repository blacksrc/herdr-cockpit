// `gpui-base` for a browser: rows, columns, and a scrollbar the browser draws itself.
import { El, h_flex, v_flex } from "./elements.ts";

export { h_flex, v_flex };
class Bar extends El {
  mode(_when: "always" | "hover" | "scrolling"): this {
    return this;
  }
}
export const Scrollbar = {
  vertical(_id: string): Bar {
    const bar = new Bar();
    bar.styles["pointer-events"] = "none";
    return bar;
  },
};
