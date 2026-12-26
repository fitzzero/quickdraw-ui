// The same tree as whiteboard tools store it: a flat list with coordinates, one thing a line.
import type { Question } from "./ask";
import { measure } from "./measure";
import { type Drawing, spots } from "./tree";

export function write(drawing: Drawing): string {
  const all = spots(drawing);
  const rects = measure(drawing);
  const ids = new Map(all.map(({ path }, index) => [path, `b${index + 1}`]));
  const boxes = all.map(({ box, path, parent }) => ({
    id: ids.get(path),
    type: box.kind ?? "box",
    name: box.name,
    text: box.words,
    ...rects.get(box),
    parent: parent && ids.get(parent.path),
    over: box.over && ids.get(box.over),
    near: box.near?.map(({ side, to, by }) => ({ side, to: ids.get(to), by })),
    depth: box.thick,
    turned: box.turned && { degrees: Math.abs(box.turned), to: box.turned > 0 ? "left" : "right" },
    repeat: box.many,
    scrolls: box.scrolls,
    state: box.state,
    sameAs: box.same && ids.get(box.same),
  }));
  const arrows = drawing.arrows.map(({ from, to, does }, index) => ({
    id: `a${index + 1}`,
    type: "arrow",
    from: ids.get(from),
    to: ids.get(to),
    text: does,
  }));
  return `[\n${[...boxes, ...arrows].map((thing) => JSON.stringify(thing)).join(",\n")}\n]\n`;
}

/** It has a number for everything, so it can't say which one was given or what fills the rest. */
export const asks = ({ ask }: Question): boolean => ask !== "size" && ask !== "grows";

/** Nobody has to change it: only its reading is tested. */
export const makes = (): boolean => false;
