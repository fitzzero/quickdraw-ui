// What the tests of the parts to take know: how somebody opens one, how they use it with a mouse or with keys alone, and how its
// server answers.
import { expect, type Locator, type Page, test } from "playwright/test";
import { PART_DRAWINGS } from "../demo/parts/drawings";
import { type Size, SIZES } from "./looks";
import { focus } from "./waits";

/** With this time, the server of the parts answers when a test says so, and never by itself. */
const HELD = 123_456;
type Held = Window & { readonly answer: () => boolean };
/** So many stops there are on the longest way with Tab, also through the list of all parts. */
const STOPS = 100;

/** The sentences in which `watch` says what is wrong with the code of a part. Each begins with the name of a page. */
const WRONG = new RegExp(
  `^(${Object.values(PART_DRAWINGS)
    .flatMap(({ boxes }) => boxes.map(({ name }) => name))
    .join("|")})\\b`,
);
/** Nothing goes wrong on this page for as long as the test runs. */
export function expectNothingWrong(page: Page): void {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  page.on("console", (said) => expect.soft(said.text()).not.toMatch(WRONG));
}

/** Somebody who uses a part, with a mouse or with keys alone. */
export class Somebody {
  readonly page: Page;
  /** The part runs in here. */
  readonly app: Locator;
  readonly hasKeys: boolean;
  /** Safari only goes to buttons and links with Tab for those who have asked it to. */
  private readonly hasTab: boolean;
  constructor(page: Page, hasKeys: boolean, browserName: string) {
    [this.page, this.app, this.hasKeys] = [page, page.locator("#app"), hasKeys];
    this.hasTab = browserName !== "webkit";
  }
  /** Opens a part, and the engine draws it. */
  async opens(name: string, on: Size, more = ""): Promise<void> {
    const { page, app } = this;
    await page.addInitScript((held) => {
      const wait = window.setTimeout.bind(window);
      const answers: (() => void)[] = [];
      window.setTimeout = ((then: () => void, time = 0) =>
        time === held ? answers.push(then) : wait(then, time)) as typeof window.setTimeout;
      const answer = (): boolean => {
        const [first] = answers.splice(0, 1);
        first?.();
        return first !== undefined;
      };
      Object.assign(window, { answer });
    }, HELD);
    await page.setViewportSize(SIZES[on]);
    await page.goto(`/parts/index.html?part=${name}&after=${HELD}${more}`);
    await expect(app.locator("canvas:not([hidden])")).toBeVisible();
  }
  /** The server gives the answer that it has been asked for. */
  async hears(): Promise<void> {
    await expect
      .poll(() => this.page.evaluate(() => (window as unknown as Held).answer()))
      .toBe(true);
  }
  button(name: string): Locator {
    return this.app.getByRole("button", { name, exact: true });
  }
  tab(name: string): Locator {
    return this.app.getByRole("tab", { name, exact: true });
  }
  link(name: string): Locator {
    return this.app.getByRole("link", { name, exact: true });
  }
  words(says: string): Locator {
    return this.app.getByText(says, { exact: true });
  }
  /** What lies on top, and is called like this. */
  dialog(name: string): Locator {
    return this.app.getByRole("dialog", { name, exact: true });
  }
  /** Presses this. With keys, that's what the focus gets to with Tab from where it is right now. */
  async presses(what: Locator, key = "Enter", way: "Tab" | "Shift+Tab" = "Tab"): Promise<void> {
    if (!this.hasKeys) {
      await what.click();
      return;
    }
    if (!this.hasTab) {
      await focus(what);
      await this.page.keyboard.press(key);
      return;
    }
    const isThere = (): Promise<boolean> => what.evaluate((one) => one.matches(":focus"));
    for (let k = 0; k < STOPS && !(await isThere()); k++) {
      await this.page.keyboard.press(way);
    }
    await expect(what).toBeFocused();
    await this.page.keyboard.press(key);
  }
  /** Presses this key, whoever has the focus. */
  async key(name: string): Promise<void> {
    await this.page.keyboard.press(name);
  }
  /** With a mouse, nobody needs a focus. With keys alone, it has to be here now. */
  async isAt(what: Locator): Promise<void> {
    if (this.hasKeys) {
      await expect(what).toBeFocused();
    }
  }
}
/** Does the same twice: with a mouse, and with keys alone. */
export function both(says: string, does: (one: Somebody) => Promise<void>): void {
  for (const hasKeys of [false, true]) {
    test(`${says} (${hasKeys ? "with keys alone" : "with the mouse"})`, async ({
      page,
      browserName,
    }) => {
      expectNothingWrong(page);
      await does(new Somebody(page, hasKeys, browserName));
    });
  }
}
