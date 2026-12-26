// Measured places, for the two forms that need coordinates: JSON and the picture.
import { type Box, type Drawing, find, type Kind, type Near, type Spot, spots } from "./tree";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

type Way = "w" | "h";

const PAD = 16;
const GAP = 12;
/** The room between two screens. */
const APART = 80;
/** What a box gets that takes the rest when nothing is left. */
const LEAST = 20;

/** How big a box is that has no size and nothing inside. */
const NATURAL = new Map<Kind | undefined, readonly [w: number, h: number]>([
  ["title", [160, 32]],
  ["text", [140, 24]],
  ["picture", [40, 40]],
  ["button", [110, 40]],
  ["link", [90, 28]],
  ["field", [220, 48]],
  ["switch", [48, 28]],
  ["3D model", [200, 160]],
]);
const PLAIN = [140, 56] as const;

const sum = (numbers: readonly number[]): number => numbers.reduce((all, one) => all + one, 0);

/** About how wide a box has to be for its name and its words. */
const label = ({ name, words = "" }: Box): number => (name.length + words.length) * 8 + 24;

/** What stands in a box, without what lies over something. */
const flow = (box: Box): Box[] => (box.kids ?? []).filter((kid) => kid.over === undefined);

/** Gives every box its place. */
export class Layout {
  readonly rects = new Map<Box, Rect>();

  /** With `roomy` a box grows until everything inside it fits, whatever size it was given. */
  constructor(
    private readonly all: readonly Spot[],
    private readonly roomy = false,
  ) {}

  /** How much room a box needs. */
  need(box: Box, way: Way): number {
    const own = box[way];
    if (own !== undefined && !this.roomy) {
      return own;
    }
    const written = this.roomy && way === "w" ? label(box) : 0;
    return Math.max(own ?? 0, written, this.content(box, way));
  }

  private content(box: Box, way: Way): number {
    if (box.same !== undefined) {
      return this.need(find(this.all, box.same).box, way);
    }
    const kids = flow(box);
    if (kids.length === 0) {
      return (NATURAL.get(box.kind) ?? PLAIN)[way === "w" ? 0 : 1];
    }
    const sizes = kids.map((kid) => this.need(kid, way));
    const along = (way === "w") === (box.row === true);
    return PAD * 2 + (along ? sum(sizes) + GAP * (sizes.length - 1) : Math.max(...sizes));
  }

  /** Puts a box here, and everything inside it. */
  put(box: Box, rect: Rect): void {
    this.rects.set(box, {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      w: Math.round(rect.w),
      h: Math.round(rect.h),
    });
    const kids = flow(box);
    // A low box gets less padding, or nothing inside it would show.
    const pad = this.roomy ? PAD : Math.min(PAD, Math.floor(Math.min(rect.w, rect.h) / 5));
    const gap = Math.min(GAP, pad);
    const [main, cross]: [Way, Way] = box.row ? ["w", "h"] : ["h", "w"];
    const sizes = this.share(box, kids, rect[main] - pad * 2 - gap * (kids.length - 1));
    const across = rect[cross] - pad * 2;
    let at = pad;
    for (const [index, kid] of kids.entries()) {
      const size = sizes[index] ?? 0;
      const own = kid[cross] !== undefined || kid.at !== undefined;
      const wide = own ? Math.min(across, this.need(kid, cross)) : across;
      const off = pad + shift(kid.at, box.row === true, across - wide);
      this.put(
        kid,
        box.row
          ? { x: rect.x + at, y: rect.y + off, w: size, h: wide }
          : { x: rect.x + off, y: rect.y + at, w: wide, h: size },
      );
      at += size + gap;
    }
  }

  /** How long each box inside is, along the way they stand in. */
  private share(box: Box, kids: readonly Box[], room: number): number[] {
    const way = box.row ? "w" : "h";
    const least = (kid: Box): number => (this.roomy ? this.need(kid, way) : LEAST);
    const wants = kids.map((kid) => (kid.rest ? least(kid) : this.need(kid, way)));
    const left = room - sum(wants);
    if (left < 0) {
      // With less room a box shrinks, unless what is inside can scroll.
      const scale = this.roomy || box.scrolls ? 1 : room / sum(wants);
      return wants.map((want) => want * scale);
    }
    const rests = kids.filter((kid) => kid.rest).length;
    return wants.map((want, index) => (kids[index]?.rest ? want + left / rests : want));
  }
}

/** How far a box moves to the place its line names, when there is room beside it. */
function shift(at: string | undefined, inRow: boolean, room: number): number {
  const words = at?.split(" ") ?? [];
  if (words.includes("middle")) {
    return room / 2;
  }
  return words.includes(inRow ? "bottom" : "right") ? room : 0;
}

/** The place beside another box. In depth nothing moves on a flat sheet. */
export function beside(
  { side, by = 8 }: Near,
  next: Rect,
  { w, h }: { w: number; h: number },
): Rect {
  const places: Partial<Record<Near["side"], Rect>> = {
    above: { x: next.x, y: next.y - h - by, w, h },
    below: { x: next.x, y: next.y + next.h + by, w, h },
    "left of": { x: next.x - w - by, y: next.y, w, h },
    "right of": { x: next.x + next.w + by, y: next.y, w, h },
  };
  return places[side] ?? { x: next.x, y: next.y, w, h };
}

const isFlat = ({ side }: Near): boolean => side !== "behind" && side !== "in front of";

/** The place of a box that lies on another one. */
function onTop(at: string, under: Rect, { w, h }: { w: number; h: number }): Rect {
  const words = at.split(" ");
  const place = (start: string, end: string, from: number, room: number): number => {
    if (words.includes(start)) {
      return from + PAD;
    }
    return words.includes(end) ? from + room - PAD : from + room / 2;
  };
  const x = place("left", "right", under.x, under.w - w);
  const y = place("top", "bottom", under.y, under.h - h);
  return { x, y, w, h };
}

/** The places of all boxes on one sheet: one screen beside the other. */
export function measure(drawing: Drawing): Map<Box, Rect> {
  const all = spots(drawing);
  const layout = new Layout(all);
  const size = (box: Box): { w: number; h: number } => ({
    w: layout.need(box, "w"),
    h: layout.need(box, "h"),
  });
  let x = 0;
  for (const box of drawing.boxes) {
    const near = box.near?.find(isFlat);
    const next = near && layout.rects.get(find(all, near.to).box);
    const rect = near && next ? beside(near, next, size(box)) : { x, y: 0, ...size(box) };
    layout.put(box, rect);
    x = Math.max(x, rect.x + rect.w + APART);
  }
  for (const { box } of all) {
    const under = box.over === undefined ? undefined : layout.rects.get(find(all, box.over).box);
    if (under) {
      const near = box.near?.find(isFlat);
      const next = near && layout.rects.get(find(all, near.to).box);
      const place = near && next ? beside(near, next, size(box)) : undefined;
      layout.put(box, place ?? onTop(box.at ?? "middle", under, size(box)));
    }
  }
  return layout.rects;
}
