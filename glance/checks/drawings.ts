// The drawings: does every form hold them without losing anything?
import { load } from "../calls";
import type { Said } from "../compare";
import * as html from "../html";
import * as json from "../json";
import { type Drawing, equal, settle, spots } from "../tree";
import { type Found, WHOLE } from "./shared";

/** What the drawings hold: boxes and arrows. */
const SIZES: Readonly<Record<string, readonly [boxes: number, arrows: number]>> = {
  "01-lair": [9, 1],
  "02-landing": [36, 3],
  "03-one-chat": [57, 9],
  "04-game-page": [49, 4],
  "05-admin-service": [54, 4],
  "06-brask-yard": [100, 14],
  "07-doorbell": [5, 5],
  "08-night-post": [15, 14],
  "09-starter-back-end": [41, 34],
  "10-shop-orders": [15, 14],
  "11-machine-hall": [30, 21],
  "12-grevin-works": [100, 90],
};

/** Whether a drawing is saved whole, and the way the readers leave it. */
export function sizes(): Found {
  const drawings = load();
  const wrong = [...drawings].flatMap(([name, drawing]) => {
    const [boxes, arrows] = [spots(drawing).length, drawing.arrows.length];
    const [b, a] = SIZES[name] ?? [];
    const settled = equal(settle(structuredClone(drawing)), drawing);
    return [
      ...(boxes === b && arrows === a ? [] : [`${name} has ${boxes} boxes and ${arrows} arrows`]),
      ...(settled ? [] : [`${name} isn't saved the way the readers leave it`]),
    ];
  });
  const missing = Object.keys(SIZES).filter((name) => !drawings.has(name));
  const all = [...drawings.values()].reduce((sum, drawing) => sum + spots(drawing).length, 0);
  return {
    said: `${drawings.size} drawings with ${all} boxes`,
    wrong: [...missing.map((name) => `${name} is missing`), ...wrong],
  };
}

const count = (parts: Said["parts"]): number =>
  parts.reduce((sum, { kids }) => sum + 1 + count(kids), 0);

/** What a drawing loses on its way through a form. */
function lost(drawing: Drawing): string[] {
  const text = html.write(drawing);
  const { list, lost: pieces } = html.parse(text);
  const { parts, arrows } = html.read(text);
  const [boxes, links] = [spots(drawing).length, drawing.arrows.length];
  const things = JSON.parse(json.write(drawing)) as { x?: number; w?: number; h?: number }[];
  const placed = things.filter(({ w = 0, h = 0 }) => w > 0 && h > 0);
  return [
    ...Object.entries(WHOLE).flatMap(([form, { read, write }]) =>
      equal(read(write(drawing)), drawing) ? [] : [`comes back from ${form} as another one`],
    ),
    ...(html.print(list) === text && pieces === 0
      ? []
      : ["is another text after a way through HTML"]),
    ...(count(parts) === boxes && arrows.length === links ? [] : ["loses something in HTML"]),
    ...(things.length === boxes + links ? [] : ["loses something in JSON"]),
    ...(placed.length === boxes
      ? []
      : [`has ${boxes - placed.length} boxes without a size in JSON`]),
  ];
}

export function thereAndBack(): Found {
  const drawings = load();
  return {
    said: `${drawings.size} drawings come back the same from Marks, Blocks, the winner, typed code and HTML`,
    wrong: [...drawings].flatMap(([name, drawing]) =>
      lost(drawing).map((what) => `${name} ${what}`),
    ),
  };
}
