// What the tests of files have in common: a page about a boat, a few files, and a hand that drags them over the page. A browser hands over the
// same things for a real drag. But what it does by itself then, such as leaving the page, only a real one shows. So these say whether we have
// told it not to.
import { expect, type JSHandle, type Locator, type Page, test } from "playwright/test";
import type { App, Given, State } from "./files-app";
import { runApp } from "./run-app";
import { quiet } from "./waits";

type Shown = Window & { readonly app: App };
export const SIZE = { width: 400, height: 700 };
export const LABEL = "A photo of your boat";

/** `given` is there before the page is. */
export async function open(page: Page, isPlain: boolean, given: Given = {}): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.addInitScript((all) => Object.assign(window, all), given);
  await runApp(page, "files-app.ts", [SIZE.width, SIZE.height], isPlain || given.isAhead === true);
}
/** The script comes to a page that a build has written. */
export async function play(page: Page, isPlain: boolean): Promise<void> {
  await page.evaluate((is) => {
    document.getElementById("app")?.toggleAttribute("data-plain", is);
    (window as unknown as Shown).app.play();
  }, isPlain);
  await expect(page.locator("canvas")).toBeVisible({ visible: !isPlain });
}
/** Runs a test twice: while the engine draws the page, and while the browser does. */
export function always(
  name: string,
  run: (page: Page, browserName: string) => Promise<void>,
): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({
      page,
      browserName,
    }) => {
      await open(page, isPlain);
      await run(page, browserName);
    });
  }
}
export const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);
export const wear = (page: Page, look: string): Promise<void> =>
  page.evaluate((name) => (window as unknown as Shown).app.wear(name), look);
/** Waits until code has got just this since the last time that somebody asked. */
export async function expectHeard(page: Page, what: readonly string[]): Promise<void> {
  const all: string[] = [];
  const more = async (): Promise<readonly string[]> => {
    all.push(...(await page.evaluate(() => (window as unknown as Shown).app.heard())));
    return all;
  };
  await expect.poll(more).toEqual(what);
  await quiet(page);
  expect(await more()).toEqual(what);
}
export const photo = (page: Page): Locator => page.getByLabel(LABEL, { exact: true });
export const papers = (page: Page): Locator => page.getByLabel("Add files", { exact: true });
export const note = (page: Page): Locator =>
  page.getByRole("textbox", { name: "A few words about it" });

/** A file by its name, with a word in it, and with the kind that a computer gives it. */
export interface Paper {
  readonly name: string;
  readonly mimeType: string;
  readonly buffer: Buffer;
}
const paper = (name: string, mimeType: string, word: string): Paper => ({
  ...{ name, mimeType, buffer: Buffer.from(word) },
});
export const BOAT = paper("boat.png", "image/png", "one");
export const HARBOUR = paper("harbour.jpg", "image/jpeg", "two");
export const BILL = paper("bill.pdf", "application/pdf", "three");
/** From a phone, on a computer that doesn't know what that is. */
export const PHONE = paper("IMG_0042.HEIC", "", "four");
export const UNKNOWN = paper("boat", "", "five");
export const SCAN = paper("deck.TIF", "", "six");
/** A page can't make a folder, so this one only says that it's one. */
export const FOLDER = paper("photos", "a folder", "");
/** A picture that is one: a single point, and that's red. */
export const RED: Paper = {
  ...{ name: "red.png", mimeType: "image/png" },
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mP4z8AAAAMBAQD3A0FDAAAAAElFTkSuQmCC",
    "base64",
  ),
};

/** What came of a step of a drag. */
interface Came {
  /** Somebody has told the browser to do nothing by itself. */
  readonly isOurs: boolean;
  /** What the hand says that carries the files: they would be copied there, or nobody takes them. Nothing is up to the browser. */
  readonly effect: string;
}
/** Files, or a few words, in somebody's hand. */
export class Dragged {
  private readonly data: JSHandle<DataTransfer>;
  private constructor(data: JSHandle<DataTransfer>) {
    this.data = data;
  }
  static async take(page: Page, ...all: readonly (Paper | string)[]): Promise<Dragged> {
    const given = all.map((one) =>
      typeof one === "string" ? one : ([one.name, one.mimeType, one.buffer.toString()] as const),
    );
    const data = await page.evaluateHandle((what) => {
      const held = new DataTransfer();
      DataTransferItem.prototype.webkitGetAsEntry = function entry(): FileSystemEntry {
        return { isDirectory: this.type === "a folder" } as FileSystemEntry;
      };
      // Only a real drag takes this word from a page. So here it's written down.
      Object.defineProperty(held, "dropEffect", { value: "", writable: true });
      for (const one of what) {
        if (typeof one === "string") {
          held.items.add(one, "text/plain");
        } else {
          const [name, type, word] = one;
          held.items.add(new File([word], name, { type }));
        }
      }
      return held;
    }, given);
    return new Dragged(data);
  }
  /** Says one thing about the drag where a browser does: at whatever is in this place of the element, by default in its middle. */
  private say(name: string, what: Locator, [x, y]: readonly [number, number]): Promise<Came> {
    return what.evaluate(
      (one, [data, says, right, down]) => {
        const { left, top, width, height } = one.getBoundingClientRect();
        // Such an event only knows whole pixels.
        const [clientX, clientY] = [left + width * right, top + height * down].map(Math.round);
        const about = { bubbles: true, cancelable: true, composed: true, clientX, clientY };
        const event = new DragEvent(says, { ...about, dataTransfer: data });
        document.elementFromPoint(event.clientX, event.clientY)?.dispatchEvent(event);
        return { isOurs: event.defaultPrevented, effect: data.dropEffect };
      },
      [this.data, name, x, y] as const,
    );
  }
  async over(what: Locator, at: readonly [number, number] = [0.5, 0.5]): Promise<Came> {
    await this.say("dragenter", what, at);
    return this.say("dragover", what, at);
  }
  async out(what: Locator): Promise<void> {
    await this.say("dragleave", what, [0.5, 0.5]);
  }
  async dropOn(what: Locator, at: readonly [number, number] = [0.5, 0.5]): Promise<Came> {
    const { effect } = await this.over(what, at);
    const { isOurs } = await this.say("drop", what, at);
    return { isOurs, effect };
  }
}
