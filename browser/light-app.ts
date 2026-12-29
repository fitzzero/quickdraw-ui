// The app for light.spec.ts: beams, sheets and lines on a canvas, with the real painter. It counts in pixels of its own, so a
// test can ask for one and a half of them for each point on any screen. And it draws the same lines as an SVG that is eight
// times as fine, and makes that smaller. No browser draws lines so well by itself: without a graphics card, Chrome only knows
// four steps between a line and what is beside it.
import { LIGHT } from "#engine/light-shader";
import { type Beam, Lights, type LightSheet } from "#engine/lights";
import { type Camera, PLACE, Places } from "#engine/places";
import type { Place } from "#engine/points";
import type { Point } from "#engine/shape";
import { newPainter } from "#web/painter";

export const [WIDE, HIGH] = [420, 300];
const GROUND = 0x000000ff;
/** Lines and beams, all in white. */
type Line = readonly [points: readonly Point[], thick: number];
/** What a test wants to see, in this order. */
export type Drawn =
  | { readonly line: readonly (Place | undefined)[]; readonly how: Beam }
  | { readonly from: Place; readonly to: Place; readonly how: Beam }
  | {
      readonly upper: readonly (Place | undefined)[];
      readonly lower: readonly (Place | undefined)[];
      readonly how: LightSheet;
    }
  | { readonly box: readonly [x: number, y: number, wide: number, high: number]; fill: number };
export interface How {
  readonly scale?: number;
  readonly ground?: number;
  /** What cuts all of it off, in pixels of the page, and how round its corners are. */
  readonly clip?: readonly [
    left: number,
    top: number,
    right: number,
    bottom: number,
    round: number,
  ];
  /** It lies on something that has come toward the hand: how each point goes, as in the table of places. */
  readonly pose?: readonly number[];
  /** All points stand in space, and one sees them through this. */
  readonly camera?: Camera;
}
/** How different two pictures are. */
export interface Off {
  /** The share of all pixels with something in them that are off by more than a tenth. */
  readonly share: number;
  readonly most: number;
}
export interface App {
  /** The brightness of each pixel, from 0 to 255, row by row. */
  readonly draw: (all: readonly Drawn[], how?: How) => Promise<number[]>;
  /** The color of some pixels of the last picture, in pixels of the page. */
  readonly colorsAt: (places: readonly Point[], scale?: number) => readonly string[];
  /** Draws these lines in both ways. */
  readonly compare: (lines: readonly Line[], scale: number) => Promise<Off>;
}

const canvas = document.createElement("canvas");
document.getElementById("app")?.append(canvas);
const painter = newPainter(canvas);
painter?.light(LIGHT);
const copy = document.createElement("canvas");
const context = copy.getContext("2d", { willReadFrequently: true });

async function draw(all: readonly Drawn[], how: How = {}): Promise<number[]> {
  while (!painter?.isReady()) {
    await new Promise((then) => {
      requestAnimationFrame(then);
    });
  }
  const { scale = 1, ground = GROUND } = how;
  const [wide, high] = [WIDE * scale, HIGH * scale].map(Math.round) as [number, number];
  for (const one of [canvas, copy]) {
    [one.width, one.height] = [wide, high];
  }
  const [shapes, places] = [new Lights(), new Places()];
  shapes.place = placeIn(places, how, [wide, high]);
  for (const one of all) {
    put(shapes, one);
  }
  painter.paint({ shapes, places, wide, high, ground });
  // Right now, because a browser gives the picture away after this.
  context?.drawImage(canvas, 0, 0);
  return lightIn(context?.getImageData(0, 0, wide, high));
}
const NOTHING = { left: 0, top: 0, right: 0, bottom: 0, round: 0 };
function placeIn(
  places: Places,
  { scale = 1, clip, pose, camera }: How,
  [wide, high]: Point,
): number {
  const [left = 0, top = 0, right = 0, bottom = 0, round = 0] = (clip ?? [0, 0, WIDE, HIGH, 0]).map(
    (side) => side * scale,
  );
  const place = places.add(0, 0, scale, { left, top, right, bottom, round });
  if (pose) {
    // As `src/solid/raise.ts` does it: how each point goes, and after that what cuts it off in the window.
    const row = places.add(0, 0, 1, NOTHING);
    const cut = places.add(0, 0, 1, NOTHING);
    for (const k of [0, 1, 2]) {
      places.data.set(pose.slice(k * 3, k * 3 + 3), row * PLACE + k * 4);
    }
    places.data.set([0, 0, wide, high], cut * PLACE);
    places.data[place * PLACE + 9] = row;
  }
  if (camera) {
    places.look(place, camera);
  }
  return place;
}
function put(shapes: Lights, one: Drawn): void {
  if ("line" in one) {
    shapes.line(one.line, one.how);
  } else if ("from" in one) {
    shapes.beam(one.from, one.to, one.how);
  } else if ("upper" in one) {
    shapes.sheet(one.upper, one.lower, one.how);
  } else {
    const [x, y, wide, high] = one.box;
    shapes.box({ x, y, wide, high }, { place: shapes.place, fill: one.fill });
  }
}
const lightIn = (image: ImageData | undefined): number[] => {
  const { data = new Uint8ClampedArray() } = image ?? {};
  return Array.from({ length: data.length / 4 }, (_, k) => {
    const [red = 0, green = 0, blue = 0] = data.subarray(k * 4, k * 4 + 3);
    return Math.round((red + green + blue) / 3);
  });
};

/** So many times as fine is the picture that ours is compared with. */
const FINE = 8;
async function fine(lines: readonly Line[], scale: number): Promise<number[]> {
  const [wide, high] = [WIDE * scale, HIGH * scale].map(Math.round) as [number, number];
  const all = lines.map(
    ([points, thick]) =>
      `<polyline points="${points.map((at) => at.map(Math.fround).join()).join(" ")}" stroke-width="${Math.max(thick, 1 / scale)}" stroke-opacity="${Math.min(1, thick * scale)}"/>`,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDE} ${HIGH}" width="${wide * FINE}" height="${high * FINE}" fill="none" stroke="#fff" stroke-linejoin="round" stroke-linecap="round">${all.join("")}</svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  await image.decode();
  const sums = new Float64Array(wide * high);
  const [strip, by] = [document.createElement("canvas"), 40];
  [strip.width, strip.height] = [wide * FINE, by * FINE];
  const into = strip.getContext("2d", { willReadFrequently: true });
  if (!into) {
    return [];
  }
  for (let top = 0; top < high; top += by) {
    into.fillStyle = "#000";
    into.fillRect(0, 0, strip.width, strip.height);
    into.drawImage(image, 0, -top * FINE);
    const { data } = into.getImageData(0, 0, strip.width, strip.height);
    for (let at = 0; at < data.length / 4; at++) {
      const [x, y] = [at % strip.width, Math.floor(at / strip.width)];
      const to = (top + Math.floor(y / FINE)) * wide + Math.floor(x / FINE);
      if (to < sums.length) {
        sums[to] = (sums[to] ?? 0) + (data[at * 4 + 1] ?? 0) / FINE ** 2;
      }
    }
  }
  return [...sums];
}
async function compare(lines: readonly Line[], scale: number): Promise<Off> {
  const how = (thick: number) => ({ ink: 0xffffffff, thick });
  const ours = await draw(
    lines.map(([line, thick]) => ({ line, how: how(thick) })),
    { scale },
  );
  const theirs = await fine(lines, scale);
  let [inked, off, most] = [0, 0, 0];
  for (const [k, light] of ours.entries()) {
    const other = theirs[k] ?? 0;
    const far = Math.abs(light - other);
    inked += Math.max(light, other) > 20 ? 1 : 0;
    off += far > 26 ? 1 : 0;
    most = Math.max(most, far);
  }
  return { share: off / inked, most };
}

const app: App = {
  draw,
  colorsAt: (places, scale = 1) =>
    places.map(([x, y]) => {
      const at = [Math.floor(x * scale), Math.floor(y * scale)] as const;
      const { data = [] } = context?.getImageData(...at, 1, 1) ?? {};
      return `#${[...data.slice(0, 3)].map((one) => one.toString(16).padStart(2, "0")).join("")}`;
    }),
  compare,
};
Object.assign(window, { app });
