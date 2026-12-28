// What the tests of rows on their way have in common. The clock stands still in all of them, so one picture comes after the
// other, and each of them is there to be looked at.
import { expect, type Locator, type Page } from "playwright/test";
import type { App, Picture, State } from "./glide-app";
import { runApp } from "./run-app";

export type Hatch = Window & { app: App };
export const WINDOW = { width: 400, height: 600 };
export const NAMES =
  "Ada Ben Cleo Dan Ella Finn Gia Hugo Iris Jon Kira Leo Mona Nils Olga Paul Quinn Rosa Sami Tilda".split(
    " ",
  );
/** So far it is from the top of a row to the next one. */
export const PITCH = 60;
/** So long it takes, in milliseconds. */
export const TAKES = 240;

export const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((next) => (window as unknown as Hatch).app.set(next), change);
/** All pictures since somebody has asked for them. */
export const pictures = (page: Page): Promise<readonly Picture[]> =>
  page.evaluate(() => (window as unknown as Hatch).app.pictures.splice(0));
export const pressed = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Hatch).app.pressed.splice(0));
export async function open(page: Page, state: Partial<State>, isPlain = false): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.clock.install();
  await runApp(page, "glide-app.ts", [WINDOW.width, WINDOW.height], isPlain);
  await set(page, state);
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await page.clock.runFor(500);
  await pictures(page);
}
/** The list with the one at this place at another one. */
export function moved(names: readonly string[], from: number, to: number): readonly string[] {
  const others = names.filter((_, k) => k !== from);
  return [...others.slice(0, to), names[from] as string, ...others.slice(to)];
}
export const rowOf = (page: Page, name: string): Locator =>
  page.locator("[data-press]").filter({ has: page.getByText(name, { exact: true }) });
export const topOf = async (page: Page, name: string): Promise<number> =>
  (await rowOf(page, name).boundingBox())?.y ?? Number.NaN;

/**
 * The engine has drawn each row that one sees right where the browser has it. What comes back are those that it has drawn
 * beyond these, and for which there's no element any more.
 */
export function goneIn({ drawn, twin }: Picture): Picture["drawn"] {
  // Two can be at the same place for a moment. Then the one that one sees less of is the one that goes.
  const rest = [...drawn].sort((one, other) => other.much - one.much);
  const missing: string[] = [];
  for (const [name, [x, y, isSeen]] of Object.entries(twin)) {
    // The nearest one. A browser can also scroll by half a pixel, and the engine only draws on whole ones.
    const far = (one: Picture["drawn"][number]): number => Math.hypot(one.x - x, one.y - y);
    const [near] = [...rest].sort((one, other) => far(one) - far(other));
    if (near && far(near) < 0.75) {
      rest.splice(rest.indexOf(near), 1);
    } else if (isSeen) {
      missing.push(`${name} at ${x}, ${y}`);
    }
  }
  expect(missing, "The engine hasn't drawn what the browser has there").toEqual([]);
  return rest;
}
/** Nobody is gone here, and everybody is where the browser has them. */
export const expectAgreed = (picture: Picture): void => expect(goneIn(picture)).toEqual([]);
