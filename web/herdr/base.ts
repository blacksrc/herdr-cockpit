// `gpui-base` for a browser: rows, columns, controls, and a scrollbar the
// browser draws itself.
import { Control, El, h_flex, v_flex } from "./elements.ts";

export { h_flex, v_flex };
class Bar extends El {
  mode(_when: "always" | "hover" | "scrolling"): this {
    return this;
  }
}
const controls = (kind: string) => ({
  new: (id: string | number): Control => new Control(kind).id(id),
});
export const Button = controls("button");
export const Checkbox = controls("checkbox");
export const Radio = controls("radio");
export const Scrollbar = {
  vertical(_id: string): Bar {
    const bar = new Bar();
    bar.styles["pointer-events"] = "none";
    return bar;
  },
};
