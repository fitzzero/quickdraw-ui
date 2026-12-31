// The app for solid.spec.ts and the specs beside it: things that come toward the hand, in plain colors, so that a test finds
// each of them in a picture. It says there what a test can do with it, and it keeps for each picture where the engine has
// drawn everything that stands on such a thing, and where the browser had the elements of that right then.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import {
  button,
  column,
  drawing,
  each,
  field,
  fill,
  type Filled,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { asLook, dress as dressFlat } from "@fitzzero/quickdraw-ui/flesh";
import { RICH } from "#flesh/numbers";
import { bones, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { dress } from "@fitzzero/quickdraw-ui/solid";
import { type ShowOptions, play } from "@fitzzero/quickdraw-ui/web";

/** Rows of 60 with a gap of 20. In `Notes`, each card has a field for many lines, and a list that goes to the side. */
export type Name = "Shop" | "Notes";
export interface State {
  readonly page: Name;
  readonly things: readonly string[];
  /** Those in a list of their own, below the others and in the same box. */
  readonly later: readonly string[];
  /** The button "New" has turned into a field. */
  readonly isNaming: boolean;
  /** Nobody can use that button right now. */
  readonly isShut: boolean;
  /** A dialog lies over the page. */
  readonly isAsking: boolean;
  /** The name of the thing that the menu is open for. */
  readonly menu: string | null;
  /** What stands in all fields. */
  readonly note: string;
  /** Where the picture is that all things have on them. Without one, it's their letter. */
  readonly photo: string | null;
}
/** What the window has of it. */
export interface App {
  readonly set: (change: Partial<State>, how?: ShowOptions) => void;
  readonly state: () => State;
  readonly wear: (skin: keyof typeof SKINS) => void;
  readonly plain: (isPlain: boolean) => void;
  /** The names of all things that somebody has pressed. */
  readonly pressed: string[];
  /** What the page says while somebody develops it, such as that the browser has a box elsewhere. */
  readonly said: string[];
  /** One for each picture since somebody has emptied it. */
  readonly pictures: Picture[];
  /** Where everything is right now. */
  readonly now: () => Picture;
  /**
   * With the mouse there, these things should be up and aren't, or the other way round. In a look with things, what nobody can
   * use is never at rest.
   */
  readonly astray: (x: number, y: number, canRise: boolean, isSolid: boolean) => readonly string[];
  /** Where somebody sees something in this picture of the window that they can't press, or the other way round. */
  readonly scan: (png: string, name: string, around: Box) => Promise<readonly string[]>;
  /** The box around everything in this picture that has more of one color than of the others. */
  readonly find: (png: string, ink: Ink) => Promise<Box>;
  /** Where these two pictures aren't the same, other than in one of these boxes. */
  readonly differ: (one: string, other: string, but: readonly Box[]) => Promise<Differ>;
  /**
   * How much the words in this box are still the same after they have gone about so far down, by whole pixels of the screen.
   * It's 1 when each pixel is as dark as it was, for its surroundings.
   */
  readonly follow: (before: string, after: string, around: Box, down: number) => Promise<number>;
}
export interface Differ {
  readonly pixels: number;
  /** Where the first ones of them are, and what color each one has in both. */
  readonly first: readonly string[];
}
/** From where to where something goes, in pixels of the window. */
export type Box = readonly [left: number, top: number, right: number, bottom: number];
export interface Picture {
  readonly time: number;
  /** Every box that the engine has drawn on a thing that isn't at rest. */
  readonly drawn: readonly Box[];
  /** Every element of a thing, or on one, whether that is at rest or not. */
  readonly twin: readonly Box[];
  /** The first words of each thing that isn't at rest, as the browser knows it. */
  readonly raised: readonly string[];
}

const Shop = drawing({
  Shop: screen({
    Head: row({
      Logo: picture.wide(40).high(40).to("Notes"),
      Heading: title("Shop").rest,
      New: button("New").wide(80).onlyIn("quiet"),
      Called: field("A name").wide(120).high(40).onlyIn("asks"),
    }),
    Things: column.rest.scrolls({
      Thing: row.many.high(60)({
        Face: picture.wide(40).high(40),
        Who: text.rest,
        Done: button("Done").wide(80),
      }),
      Later: row.many.high(60)({ Who: text.rest }),
    }),
    Menu: column.wide(120).over("Shop").below("Done").at("right")({ Share: button("Share") }),
    Ask: column.wide(240).over("Shop").at("middle")({
      Question: title("Sure?"),
      Yes: button("Yes"),
    }),
  }),
  Notes: screen({
    Cards: column.rest.scrolls({
      Card: column.many.high(230)({
        Name: text,
        Note: field("A note").high(90),
        Tags: row.scrolls({ Tag: button.many.wide(110) }),
      }),
    }),
  }),
});
/** What has one of these colors stands out from everything else. */
export type Ink = "green" | "yellow" | "red";
const { paper, words } = asLook(bones);
const LOOK = {
  words,
  behind: { fill: 0xffffffff },
  paper: { ...paper, ...{ ring: 0x00ff00ff, mark: 0xffff00ff, ink: 0x000000ff, depths: [0] } },
} as const;
const THING = { fill: 0x8899aaff, round: 10, pad: [8, 12], gap: 12 } as const;
const BUTTON = { fill: 0x336699ff, ink: 0xffffffff, round: 8, high: 40, middle: true } as const;
const OTHERS = {
  screen: { pad: 12, gap: 12 },
  row: { gap: 12 },
  field: { fill: 0xffffffff, ink: 0xff0000ff, pad: [8, 10], round: 6 },
  picture: { fill: 0xccccccff, round: 8 },
} as const;
const BOXES = {
  ...{ "Shop.Things": { gap: 20, pad: 12 }, "Notes.Cards": { gap: 20, pad: 12 } },
  "Notes.Cards.Card.Tags": { gap: 12, pad: [6, 6] },
} as const;
const SKINS = {
  solid: dress(Shop, {
    ...{ ...LOOK, name: "Solid" },
    // Its picture covers all of it.
    boxes: { ...BOXES, "Shop.Head.Logo": { thick: 4, hover: { rises: 4, leans: 3 } } },
    kinds: {
      ...OTHERS,
      button: {
        ...{ ...BUTTON, thick: 4, hover: { rises: 4, leans: 3 }, press: { rises: -3 } },
        off: { rises: -3 },
      },
    },
    many: { ...THING, thick: 6, hover: { rises: 5, leans: 3 }, press: { rises: -3 } },
    over: { fill: 0xddddddff, pad: 16, gap: 12 },
  }),
  /** The same without any thickness, and with all that a thing does by that. */
  flat: dressFlat(Shop, {
    ...{ ...LOOK, name: "Flat", boxes: BOXES },
    kinds: { ...OTHERS, button: BUTTON },
    many: THING,
    over: { fill: 0xddddddff, pad: 16, gap: 12 },
  }),
} satisfies Readonly<Record<string, Skin>>;

let state: State = {
  ...{ page: "Shop", things: [], later: [], isNaming: false, isShut: false },
  ...{ isAsking: false, menu: null },
  ...{ note: "one\ntwo", photo: null },
};
const [pressed, said]: [string[], string[]] = [[], []];
const press = (name: string) => (): void => {
  pressed.push(name);
};
const shopOf = ({ things, later, isNaming, isShut, isAsking, menu, photo }: State): Filled =>
  fill(Shop, "Shop", {
    ...{
      Head: isNaming ? "asks" : "quiet",
      Logo: { src: photo, says: "Logo", onPress: press("Logo") },
    },
    New: isShut
      ? null
      : () => {
          press("New")();
          app.set({ isNaming: true });
        },
    Called: {
      ...{ value: "", onType: () => undefined },
      onEscape: () => app.set({ isNaming: false }),
    },
    Thing: each(
      things,
      (name, src) => ({
        ...{ Face: { src, says: name }, Who: name, onPress: press(name) },
        Done: () => {
          press(`${name} done`)();
          app.set({ menu: name });
        },
      }),
      photo,
    ),
    Later: each(later, (name) => ({ Who: name, onPress: press(name) })),
    Menu: menu === null ? null : { Share: press("Share"), onClose: () => app.set({ menu: null }) },
    Ask: isAsking ? { Yes: press("Yes"), onClose: () => app.set({ isAsking: false }) } : null,
  });
const notesOf = ({ things, note }: State): Filled =>
  fill(Shop, "Notes", {
    Card: each(
      things,
      (name, value) => ({
        ...{ Name: name, onPress: press(name) },
        Note: { value, onType: (next: string) => app.set({ note: next }) },
        Tag: each(["red", "green", "blue", "pink"], (says) => ({
          says: `${name} ${says}`,
          onPress: press(`${name} ${says}`),
        })),
      }),
      note,
    ),
  });
const pageOf = (now: State): Filled => (now.page === "Shop" ? shopOf(now) : notesOf(now));

// --- what the graphics card gets, and what the browser has

const pictures: Picture[] = [];
/** The table of places: twelve numbers for each. And all shapes: ten numbers for each. */
let table = new Float32Array();
let shapes = new Uint32Array();
const { prototype } = WebGL2RenderingContext;
const { texSubImage2D, bufferSubData, drawArraysInstanced } = prototype;
prototype.texSubImage2D = function take(this: WebGL2RenderingContext, ...all: unknown[]): void {
  const [, , , , wide, high, , type, data] = all;
  if (type === this.FLOAT && data instanceof Float32Array) {
    table = data.slice(0, (wide as number) * (high as number) * 4);
  }
  Reflect.apply(texSubImage2D, this, all);
} as typeof prototype.texSubImage2D;
prototype.bufferSubData = function take(this: WebGL2RenderingContext, ...all: unknown[]): void {
  const [, , data, , count] = all;
  if (data instanceof Uint32Array) {
    shapes = data.slice(0, count as number);
  }
  Reflect.apply(bufferSubData, this, all);
} as typeof prototype.bufferSubData;
prototype.drawArraysInstanced = function draw(...all): void {
  Reflect.apply(drawArraysInstanced, this, all);
  pictures.push(now());
};
const now = (): Picture => {
  const things = [...root.querySelectorAll<HTMLElement>("[style*=matrix3d]")];
  const all = root.querySelectorAll("[data-press],[data-press] [class^=b],button");
  return {
    ...{ time: performance.now(), drawn: drawnNow() },
    twin: [...all].map((one) => {
      const { left, top, right, bottom } = one.getBoundingClientRect();
      return [left, top, right, bottom];
    }),
    raised: things.map((one) => (one.querySelector("span,p") ?? one).textContent ?? ""),
  };
};
/** A thing is up when the mouse is on it, or on something that stands on it. */
function astray(x: number, y: number, canRise: boolean, isSolid: boolean): readonly string[] {
  const below = document.elementFromPoint(x, y);
  return [...root.querySelectorAll<HTMLElement>("[data-press],button")].flatMap((one) => {
    const [isUp, isBelow] = [one.style.transform !== "", one.contains(below)];
    const should = one.matches(":disabled") ? isSolid : isBelow && canRise;
    const says = `${one.tagName} ${one.textContent}${one.getAttribute("aria-label") ?? ""}`;
    return isUp === should ? [] : [`${says} is ${isUp ? "up" : "at rest"}`];
  });
}
/** The boxes with a row in the table that says how they stand there. */
function drawnNow(): readonly Box[] {
  const floats = new Float32Array(shapes.buffer);
  const all: Box[] = [];
  for (let at = 0; at < shapes.length; at += 10) {
    const word = shapes[at + 5] ?? 0;
    const place = (word & 0xffff) * 12;
    const [much = 0, pose = 0] = table.subarray(place + 8);
    if (((word >>> 16) & 15) === RICH && pose > 0 && much === 1) {
      all.push(
        boxOf(floats.subarray(at, at + 4), table.subarray(place), table.subarray(pose * 12)),
      );
    }
  }
  return all;
}
/** Its corners go along with the thing. What comes back is the box around all four of them, as a browser gives it. */
function boxOf(shape: Float32Array, place: Float32Array, pose: Float32Array): Box {
  const [x, y, wide, high] = shape as unknown as readonly [number, number, number, number];
  const [left, top, , size] = place as unknown as readonly [number, number, number, number];
  // At rest, everything stands on whole pixels, and from there it goes along.
  const whole = (one: number): number => (size > 0 ? Math.floor(one + 0.52) : one);
  const turned = (k: number, u: number, v: number): number =>
    u * (pose[k] ?? 0) + v * (pose[k + 1] ?? 0) + (pose[k + 2] ?? 0);
  const corners = [0, wide].flatMap((right) =>
    [0, high].map((below) => {
      const u = whole(left + (x + right) * Math.abs(size));
      const v = whole(top + (y + below) * Math.abs(size));
      const by = turned(8, u, v) * devicePixelRatio;
      return [turned(0, u, v) / by, turned(4, u, v) / by] as const;
    }),
  );
  const [xs, ys] = [corners.map(([one]) => one), corners.map(([, one]) => one)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

async function read(png: string): Promise<ImageData> {
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
  const context = new OffscreenCanvas(image.width, image.height).getContext(
    "2d",
  ) as OffscreenCanvasRenderingContext2D;
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height);
}
/** How much a pixel has of each of them. White, gray and blue have nothing of any. */
const MUCH: Readonly<Record<Ink, (red: number, green: number, blue: number) => number>> = {
  green: (red, green, blue) => green - Math.max(red, blue),
  yellow: (red, green, blue) => Math.min(red, green) - blue,
  red: (red, green, blue) => red - Math.max(green, blue),
};
async function find(png: string, ink: Ink): Promise<Box> {
  const { data, width } = await read(png);
  const by = width / innerWidth;
  const [xs, ys]: [number[], number[]] = [[], []];
  for (let at = 0; at < data.length; at += 4) {
    // An edge can lie between two pixels, and then each of them has half of it.
    if (MUCH[ink](data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0) > 90) {
      xs.push((at / 4) % width);
      ys.push(Math.floor(at / 4 / width));
    }
  }
  const least = (all: readonly number[]): number =>
    all.reduce((one, other) => Math.min(one, other), Number.POSITIVE_INFINITY);
  const most = (all: readonly number[]): number =>
    all.reduce((one, other) => Math.max(one, other), 0) + 1;
  return [least(xs) / by, least(ys) / by, most(xs) / by, most(ys) / by];
}
async function differ(one: string, other: string, but: readonly Box[]): Promise<Differ> {
  const [{ data, width }, { data: next }] = [await read(one), await read(other)];
  const by = width / innerWidth;
  let pixels = 0;
  const first: string[] = [];
  for (let at = 0; at < data.length; at += 4) {
    // Of 255 steps, one is nothing that anybody could see. By so much, two programs can round apart.
    const isSame = [0, 1, 2].every((k) => Math.abs((data[at + k] ?? 0) - (next[at + k] ?? 0)) < 2);
    if (!isSame) {
      // The middle of this pixel, in pixels of the page.
      const [x, y] = [((at / 4) % width) + 0.5, Math.floor(at / 4 / width) + 0.5].map(
        (place) => place / by,
      ) as [number, number];
      const isIn = ([left, top, right, bottom]: Box): boolean =>
        x > left && x < right && y > top && y < bottom;
      if (!but.some(isIn)) {
        pixels++;
        if (first.length < 9) {
          first.push(`${x}, ${y}: ${data.slice(at, at + 3)} and ${next.slice(at, at + 3)}`);
        }
      }
    }
  }
  return { pixels, first };
}
/** So many pixels of the page can words be away from where their thing says that they are. */
const NEAR = 2.5;
async function follow(before: string, after: string, around: Box, far: number): Promise<number> {
  const [one, other] = [await read(before), await read(after)];
  const by = one.width / innerWidth;
  const [left = 0, top = 0, right = 0, bottom = 0] = around.map((side) => Math.round(side * by));
  /** How dark each pixel is in this box, so far from there, and against the middle of all of them. */
  const darkIn = ({ data, width }: ImageData, x: number, y: number): readonly number[] => {
    const all: number[] = [];
    for (let down = top + y; down < bottom + y; down++) {
      for (let across = left + x; across < right + x; across++) {
        all.push(data[(down * width + across) * 4 + 1] ?? 0);
      }
    }
    const middle = all.reduce((sum, dark) => sum + dark, 0) / all.length;
    return all.map((dark) => dark - middle);
  };
  const times = (some: readonly number[], others: readonly number[]): number =>
    some.reduce((sum, dark, k) => sum + dark * (others[k] ?? 0), 0);
  const first = darkIn(one, 0, 0);
  let best = 0;
  for (let y = Math.ceil((far - NEAR) * by); y <= (far + NEAR) * by; y++) {
    for (let x = Math.ceil(-NEAR * by); x <= NEAR * by; x++) {
      const there = darkIn(other, x, y);
      const same = times(first, there) / Math.sqrt(times(first, first) * times(there, there));
      best = Math.max(best, same);
    }
  }
  return best;
}
/** The thing with this name has nothing but the white page around it. */
async function scan(png: string, name: string, around: Box): Promise<readonly string[]> {
  const { data, width } = await read(png);
  const by = width / innerWidth;
  const isSeen = (x: number, y: number): boolean => {
    const at = (Math.floor(y * by) * width + Math.floor(x * by)) * 4;
    return Math.min(...data.subarray(at, at + 3)) < 250;
  };
  const isPressed = (x: number, y: number): boolean => {
    const thing = document.elementFromPoint(x, y)?.closest("[data-press]");
    return thing?.textContent?.includes(name) === true;
  };
  const near = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [dx, dy] as const));
  const [left, top, right, bottom] = around;
  const wrongAt = (x: number, y: number): readonly string[] => {
    const [sees, hits] = [isSeen(x, y), isPressed(x, y)];
    // Within a pixel, an edge is soft. And where its lower end was at rest, a mouse still holds it. That begins beside its
    // round corners.
    const isHeld = hits && y > bottom - 10;
    const isClose = near.some(([dx, dy]) => isSeen(x + dx, y + dy) === hits);
    return sees === hits || isHeld || isClose
      ? []
      : [`${x}, ${y}: ${sees ? "seen, but not pressed" : "pressed, but not seen"}`];
  };
  const found: string[] = [];
  for (let y = top - 12.5; y < bottom + 12; y++) {
    for (let x = left - 11.5; x < right + 12; x += 1.5) {
      const isInside = x > left + 14 && x < right - 14 && y > top + 14 && y < bottom - 14;
      found.push(...(isInside ? [] : wrongAt(x, y)));
    }
  }
  return found;
}

const root = document.getElementById("app") as HTMLElement;
const isPlain = root.hasAttribute("data-plain");
const checks = watch((what) => said.push(what));
const playing = play(root, pageOf(state), { skin: SKINS.solid, isPlain, checks });
const app: App = {
  ...{ pressed, said, pictures, now, astray, scan, find, differ, follow },
  set: (change, how) => {
    state = { ...state, ...change };
    playing.show(pageOf(state), how);
  },
  state: () => state,
  wear: (skin) => playing.wear(SKINS[skin]),
  plain: (isIt) => playing.setPlain(isIt),
};
Object.assign(window, { app });
