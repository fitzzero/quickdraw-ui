// What the tests of a scene have in common: how they open it, what somebody is at, and which kind of thing one sees at a point.
import { expect, type Locator, type Page } from "playwright/test";
import type { Point } from "#engine/shape";
import { countIn, rests } from "./counts";
import { colorsAt, photoOf } from "./pictures";
import { runApp } from "./run-app";
import type { App, State } from "./scene-app";
import { PATIENT } from "./waits";

export type Shown = Window & { app: App; wear: (look: string) => void };
export const SIZE = { width: 1100, height: 700 };

export async function openScene(
  page: Page,
  state: Partial<State> = {},
  { isPlain = false, size = SIZE } = {},
): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await countIn(page);
  await runApp(page, "scene-app.ts", [size.width, size.height], isPlain);
  await set(page, state);
  // Without the engine as well, a page only shows a change with its next frame.
  await rests(page);
}
export const set = (page: Page, state: Partial<State>): Promise<void> =>
  page.evaluate((next) => (window as unknown as Shown).app.set(() => next), state);
/** Goes to another page, or to the same one from elsewhere. */
export const go = (page: Page, to: Partial<State>, at?: unknown): Promise<void> =>
  page.evaluate(([next, place]) => (window as unknown as Shown).app.go(next, place), [
    to,
    at,
  ] as const);
/** From where somebody looks at it, when it's them who has gone there. */
export const placeOf = (page: Page) =>
  page.evaluate(() => (window as unknown as Shown).app.playing.place());
export const standOf = async (page: Page): Promise<unknown> => (await placeOf(page)).behind;
export const pressed = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.pressed.splice(0));
/** What somebody is at right now, as code has heard of it. */
export const pointed = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => (window as unknown as Shown).app.pointed.at(-1));
export const expectPointed = (page: Page, id: string | undefined): Promise<void> =>
  expect.poll(() => pointed(page), PATIENT).toBe(id);
export const city = (page: Page): Locator =>
  page.getByRole("group", { name: "Floor is weight, height is power" });
export const nameOf = (page: Page, says: string): Locator =>
  page.getByRole("button", { name: says, exact: true });

/** Which kind of thing has this color at night. What is gray can also be the floor or the sky. */
function kindOf(color: string): string | undefined {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) =>
    Number.parseInt(color.slice(at, at + 2), 16),
  );
  if (Math.max(red, green, blue) - Math.min(red, green, blue) < 46) {
    return undefined;
  }
  return red > green + 24 ? "photos" : green > blue - 12 ? "calls" : "words";
}
/** Points all over the scene at which one certainly sees a thing of this kind, and not only its edge. */
export async function kindsSeen(
  page: Page,
  { left, top, right, bottom }: Readonly<Record<"left" | "top" | "right" | "bottom", number>>,
  step = 11,
): Promise<readonly (readonly [at: Point, kind: string])[]> {
  const around: readonly Point[] = [
    [0, 0],
    [5, 0],
    [-5, 0],
    [0, 5],
    [0, -5],
  ];
  const all: Point[] = [];
  for (let x = left; x < right; x += step) {
    for (let y = top; y < bottom; y += step) {
      all.push([x, y]);
    }
  }
  const places = all.flatMap(([x, y]) => around.map(([u, v]) => [x + u, y + v] as const));
  const kinds = (await colorsAt(page, await photoOf(page), places)).map(kindOf);
  return all.flatMap((at, k) => {
    const own = kinds.slice(k * around.length, (k + 1) * around.length);
    const [kind] = own;
    return kind !== undefined && own.every((one) => one === kind) ? [[at, kind] as const] : [];
  });
}
