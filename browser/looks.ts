// What every look in garden/ has to hold, whoever made it. Whatever doesn't comes back as a sentence that says what to
// change. `bun run look` prints them, and the browser tests want none.
import { readdirSync } from "node:fs";
import { expect, type Locator, type Page, type test, type TestInfo } from "playwright/test";
import type { Hatch } from "../demo/garden/hatch";
import type { GardenHatch } from "../demo/garden/main";
import type { State } from "../demo/garden/screen";
import { expectFaces, expectSame, type Side } from "./pictures";
import { PATIENT } from "./waits";

/** Every file in garden/ is a look, and gets all of these tests by being there. */
export const LOOKS = readdirSync("garden")
  .filter((file) => file.endsWith(".ts"))
  .map((file) => file.slice(0, -".ts".length));

/** So much lighter or darker than what is behind them, words can be read. That's from WCAG. */
const CONTRAST = 4.5;
/** So much what has no words, such as a switch, can be seen. That as well. */
const SHAPE = 3;
export const SIZES = { desk: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };
export type Size = keyof typeof SIZES;
export type Light = "light" | "dark";

/** What somebody has done so far, and what they see then. */
export interface Moment {
  readonly name: string;
  readonly on: Size;
  readonly state?: Partial<State>;
  /** Some boxes are here for the first time. So this is where every hand is tried. */
  readonly hasHands?: boolean;
}
const said = "“Book club” would open here.";
export const MOMENTS: readonly Moment[] = [
  { name: "the page", on: "desk" },
  { name: "a note and the menu", on: "desk", hasHands: true, state: { said, isMenu: true } },
  { name: "the dialog", on: "desk", state: { name: "" } },
  { name: "a name in the dialog", on: "desk", hasHands: true, state: { name: "Snake league" } },
  { name: "no chats", on: "desk", state: { chats: [] } },
  { name: "the page", on: "phone", hasHands: true },
  { name: "a note", on: "phone", state: { said } },
  { name: "the menu in the drawer", on: "phone", state: { isDrawer: true, isMenu: true } },
  { name: "the dialog", on: "phone", state: { name: "" } },
  { name: "a name in the dialog", on: "phone", state: { name: "Snake league" } },
  { name: "no chats", on: "phone", state: { chats: [] } },
];

export interface Asked {
  readonly look: string;
  readonly light: Light;
  readonly moment: Moment;
  /** How much larger somebody wants their words. */
  readonly text?: number;
}
/** What `window` is in the lab's page. */
export type Hatched = Window & GardenHatch;
/**
 * Nothing there looks otherwise below the mouse, on a desk or on a phone. In a window, the mouse of the screen can rest on
 * the page before a test puts its own there.
 */
export const goAside = (page: Page): Promise<void> => page.mouse.move(200, 5);
/**
 * Puts the mouse on a box, until the page has heard of it. Playwright's own `hover` waits for two frames before that, and
 * on a busy machine, Firefox takes longer for them than a test waits.
 */
export async function goTo(page: Page, box: Locator): Promise<void> {
  await expectPainted(page);
  const { x = 0, y = 0, width = 0, height = 0 } = (await box.boundingBox()) ?? {};
  await page.mouse.move(x + width / 2, y + height / 2);
  await expectBelow(box, true);
}
export const expectBelow = (box: Locator, isBelow: boolean): Promise<void> =>
  expect.poll(() => box.evaluate((one) => one.matches(":hover")), PATIENT).toBe(isBelow);
/** Waits for all pictures that the engine has asked for, however long a painter in software takes. */
export const expectPainted = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#app canvas");
    const gl = canvas?.getContext("webgl2");
    // Whoever asks for a pixel only gets it after all that.
    gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  });
/** Shows the garden as somebody sees it at that moment. It's loaded only once for each window. */
export async function openLook(page: Page, asked: Asked, isPlain: boolean): Promise<void> {
  const { look, light, moment, text = 1 } = asked;
  await page.setViewportSize(SIZES[moment.on]);
  await goAside(page);
  await page.emulateMedia({ colorScheme: light, reducedMotion: "reduce" });
  if (!page.url().includes("/garden/")) {
    await page.goto(`/garden/index.html?look=${look}${isPlain ? "&plain" : ""}`);
    await page.waitForFunction(() => "setPlain" in window);
    // Without the first, whatever glides would have to arrive before a picture. And the ring around the focus always is
    // HTML, so it lies over everything that the engine draws.
    const content =
      "*,::before,::after{transition:none!important}#app :focus-visible,#app label:has(>.e:focus-visible){outline-color:transparent!important}";
    await page.addStyleTag({ content });
  }
  await page.evaluate(
    async ({ look: file, larger, plain, state }) => {
      const { setPlain, dress, put } = window as unknown as Hatched;
      setPlain(plain);
      put(state);
      await dress(file, larger);
      // The size of the window comes in with the next frame, and the page with the one after that.
      for (let frame = 0; frame < 3; frame++) {
        await new Promise(requestAnimationFrame);
      }
    },
    { look, larger: text, plain: isPlain, state: moment.state ?? {} },
  );
  if (!isPlain) {
    await page.locator("#app canvas:not([hidden])").waitFor();
  }
  await expectFaces(page);
}

/** Whether a look has colors of its own for the night. */
export async function hasNight(page: Page, look: string): Promise<boolean> {
  await openLook(page, { look, light: "dark", moment: MOMENTS[0] as Moment }, true);
  return page.evaluate(() => (window as unknown as Hatched).hasNight());
}

/** Waits until whatever takes so long is over and painted. It counts from frame to frame, however slow this machine is. */
export const arrive = (page: Page, takes = 140): Promise<void> =>
  page.evaluate(async (long) => {
    const start = await new Promise(requestAnimationFrame);
    for (let late = 0; late < 3; ) {
      late += Number((await new Promise(requestAnimationFrame)) - start > long);
    }
  }, takes);

/**
 * How exactly two pictures of a look have to be the same. Each browser ends a blur in its own way. And on a screen with
 * one pixel for each, Chrome draws the right edge of some buttons weaker, when it's a picture and their width has a
 * fraction.
 */
export const LOOSE = { plain: 8, close: 90 };
/** Also when all is painted, Firefox can go on showing an older picture of a canvas for a moment. HTML is never old. */
const isLate = (page: Page): boolean =>
  page.context().browser()?.browserType().name() === "firefox";
/** What the browser has drawn, and where the sides of things are in that. */
export interface Drawn {
  readonly html: Buffer;
  readonly sides: readonly Side[];
  readonly stretched?: readonly Side[];
}
/**
 * Takes a picture of what the browser draws right now. Its sides are shadows without any softness, from the round corners of
 * a box down. They count from the corner of the picture.
 */
export async function drawnNow(
  page: Page,
  take: () => Promise<Buffer>,
  [x, y]: readonly [x: number, y: number] = [0, 0],
): Promise<Drawn> {
  const sides = await page.locator("#app *").evaluateAll(
    (all, [across, down]) =>
      all.flatMap((one): readonly Side[] => {
        const { boxShadow, borderRadius } = getComputedStyle(one);
        const hard = [...boxShadow.matchAll(/ 0px (\d+)px 0px 0px/g)].map(([, far]) => Number(far));
        const thick = Math.max(0, ...hard);
        const { left, right, bottom } = one.getBoundingClientRect();
        const top = bottom - Number.parseFloat(borderRadius) - down;
        const side = { left: left - across, right: right - across, bottom: bottom + thick - down };
        return thick > 1 ? [{ ...side, top }] : [];
      }),
    [x, y] as const,
  );
  return { html: await take(), sides };
}
/** Waits until the engine's picture is this one, which the browser has drawn. */
export async function expectSoon(
  page: Page,
  info: TestInfo,
  { html, sides, stretched = [] }: Drawn,
  take = (): Promise<Buffer> => page.screenshot(),
): Promise<void> {
  const isThere = async (): Promise<void> =>
    expectSame(page, info, { html, engine: await take() }, { ...LOOSE, sides, stretched });
  await expectPainted(page);
  await expect(isThere).toPass(PATIENT);
}
/** So far around a box, its light can be seen. */
const REACH = 80;
/**
 * Fails when the engine's picture isn't the one that the browser draws of the same page. With a box, it only looks at
 * that one and at what is around it. The switch below the page is a page of its own, with a time of its own. In places that
 * are `loose`, a color can be as far off as on the side of a thing, and in those that are `stretched`, letters can be paler.
 */
export async function expectBoth(
  page: Page,
  info: TestInfo,
  box?: Locator,
  { loose = [], stretched = [] }: Partial<Record<"loose" | "stretched", readonly Side[]>> = {},
): Promise<void> {
  const whole = (await page.locator("#app").boundingBox()) ?? { x: 0, y: 0, ...SIZES.desk };
  const { x, y, width, height } = (await box?.boundingBox()) ?? whole;
  const [left, top] = [Math.max(0, Math.floor(x) - REACH), Math.max(0, Math.floor(y) - REACH)];
  const clip = {
    ...{ x: left, y: top },
    width: Math.min(whole.width, Math.ceil(x + width) + REACH) - left,
    height: Math.min(whole.height, Math.ceil(y + height) + REACH) - top,
  };
  const take = (): Promise<Buffer> => page.screenshot({ clip });
  const engine = await take();
  await setPlain(page, true);
  const { html, sides } = await drawnNow(page, take, [left, top]);
  const drawn = { html, sides: [...sides, ...loose], stretched };
  await setPlain(page, false);
  if (isLate(page)) {
    await expectSoon(page, info, drawn, take);
  } else {
    await expectSame(page, info, { html, engine }, { ...LOOSE, sides: drawn.sides, stretched });
  }
}
/** Lets the browser draw the page, or the engine again. */
export const setPlain = (page: Page, isPlain: boolean): Promise<void> =>
  page.evaluate((is) => (window as unknown as Hatched).setPlain(is), isPlain);

/** What somebody does with their hand. In CSS, a box asks for that, and here all of them say yes at once. */
const HANDS = {
  "": [],
  ", under the mouse": [":hover"],
  ", held down": [":active", ":not(:has(:active))"],
  ", held down by the mouse": [":hover", ":active", ":not(:has(:active))"],
} as const;

/** Something that isn't right yet. Of all that is about the same, the one with the lowest number counts. */
export interface Wrong {
  readonly about: string;
  readonly says: string;
  readonly by: number;
  readonly where: string;
}
/** What one is looking at. */
interface Looked {
  readonly light: Light;
  /** What a sentence says about that, such as "desk, the dialog". */
  readonly where: string;
  /** How much larger its words are. */
  readonly text?: number | undefined;
  /** Every hand is tried. */
  readonly hasHands?: boolean | undefined;
  /** Without them, it's only about room. All browsers have the same colors, so one of them is enough for these. */
  readonly hasColors?: boolean;
}
/** Everything that is wrong with a page as it is right now. It only needs the hatch, so it's for any page that has one. */
export async function wrongNow(page: Page, looked: Looked): Promise<readonly Wrong[]> {
  const { light, text = 1, hasHands, hasColors = true } = looked;
  const where = `${looked.where}${text > 1 ? `, words ${text} times as large` : ""}`;
  const { names, room } = await page.evaluate(() => {
    const hatch = window as unknown as Hatch;
    return { names: hatch.names(), room: hatch.findRoom() };
  });
  // Two rows of a list can have the same trouble with other words.
  const found = room.map(
    (says): Wrong => ({ about: says.replace(/, because .*/, ""), says, by: 0, where }),
  );
  // Larger words have the same colors.
  const hands = Object.entries(HANDS).filter(([hand]) => hand === "" || hasHands);
  for (const [hand, asks] of text > 1 || !hasColors ? [] : hands) {
    const words = await page.evaluate((all) => (window as unknown as Hatch).hideWords(all), asks);
    const picture = (await page.screenshot()).toString("base64");
    const [contrasts, switches] = await page.evaluate(
      ([png, all]) => {
        const { showWords, contrastsIn, switchesIn } = window as unknown as Hatch;
        showWords();
        return Promise.all([contrastsIn(png, all), switchesIn(png)]);
      },
      [picture, words] as const,
    );
    // A slider is one of them, too.
    for (const { id, by, ink, behind } of switches.filter((one) => one.by < SHAPE)) {
      const name = names[id] ?? id;
      const says = `the switch of "${name}" is ${by} to 1 against what is behind it, and it needs ${SHAPE}: ${ink} on ${behind}`;
      found.push({ about: `${name} ${light}`, says, by, where: `${light}, ${where}${hand}` });
    }
    for (const { id, by, ink, behind } of contrasts.filter((one) => one.by < CONTRAST)) {
      const name = names[id] ?? id;
      const says = `the words of "${name}" are ${by} to 1 against what is behind them, and they need ${CONTRAST}: ${ink} on ${behind}`;
      found.push({ about: `${name} ${light}`, says, by, where: `${light}, ${where}${hand}` });
    }
  }
  return found;
}
/** Everything that is wrong with a look at one moment. */
async function lookAt(page: Page, asked: Asked): Promise<readonly Wrong[]> {
  const { light, text, moment } = asked;
  await openLook(page, asked, true);
  const { hasHands } = moment;
  return wrongNow(page, { light, text, hasHands, where: `${moment.on}, ${moment.name}` });
}
/** One sentence for each thing, with the worst place of all. */
export function gather(found: readonly Wrong[]): readonly string[] {
  const things = new Map<string, readonly Wrong[]>();
  for (const about of new Set(found.map((one) => one.about))) {
    const own = found.filter((one) => one.about === about).sort((one, other) => one.by - other.by);
    // Where a look has one side only, the same is wrong by day and by night.
    const says = own[0]?.says ?? "";
    things.set(says, [...(things.get(says) ?? []), ...own]);
  }
  return [...things].map(([says, own]) => {
    const more = own.length > 1 ? `, and ${own.length - 1} more` : "";
    return `${says} (${own[0]?.where}${more})`;
  });
}

/** Does the same with everything in a list, some of it side by side in so many windows. */
export async function inWindows<T, R>(
  open: () => Promise<Page>,
  all: readonly T[],
  does: (page: Page, one: T) => Promise<R>,
  windows = 6,
): Promise<readonly R[]> {
  const found: R[] = [];
  let next = 0;
  const work = async (): Promise<void> => {
    const page = await open();
    for (let at = next++; at < all.length; at = next++) {
      found[at] = await does(page, all[at] as T);
    }
    await page.close();
  };
  await Promise.all(Array.from({ length: Math.min(windows, all.length) }, work));
  return found;
}

/** Every moment on a desk and on a phone, by day or by night. */
export const momentsOf = (look: string, light: Light): readonly Asked[] =>
  MOMENTS.map((moment) => ({ look, light, moment }));
/** All that a look is checked for, in parts that need nothing of each other. */
export const checksOf = (look: string): Readonly<Record<string, readonly Asked[]>> => ({
  "by day": momentsOf(look, "light"),
  "by night": momentsOf(look, "dark"),
  // The light changes no size.
  "with larger words": momentsOf(look, "light").map((one) => ({ ...one, text: 2 })),
});
/** Everything that is wrong with a look at these moments, one sentence for each thing. */
export async function wrongAt(
  open: () => Promise<Page>,
  asked: readonly Asked[],
  windows?: number,
): Promise<readonly string[]> {
  return gather((await inWindows(open, asked, lookAt, windows)).flat());
}
/**
 * For `test.use`: shadows of the HTML are ten times quicker on the processor than on a graphics card in software. Only
 * Chrome has a choice there.
 */
export const QUICK: Parameters<typeof test.use>[0] = {
  launchOptions: async ({ browserName, launchOptions }, give) => {
    const args = [...(launchOptions.args ?? []), "--disable-gpu-rasterization"];
    await give(browserName === "chromium" ? { ...launchOptions, args } : launchOptions);
  },
};
