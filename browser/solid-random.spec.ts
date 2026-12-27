// Anything at all happens to a page with things on it, while a mouse goes over them, presses, turns its wheel and rests. After
// each step, only what is below the mouse is up, and its element is where the engine has drawn it.
import { expect, type Page, test } from "playwright/test";
import {
  arrive,
  differ,
  expectAlong,
  type Hatch,
  NAMES,
  open,
  pictures,
  said,
  SAME,
  see,
  set,
  shown,
  thingOf,
  WINDOW,
} from "./solid";
import type { Box, State } from "./solid-app";

test.use({ viewport: WINDOW });

const STEPS = 60;
/** The same numbers from 0 to 1 for the same seed, so that a walk can be gone again. */
function randomFrom(seed: number): () => number {
  let now = seed;
  return () => {
    now = (now * 48_271) % 2_147_483_647;
    return now / 2_147_483_647;
  };
}
const START: State = {
  ...{ page: "Shop", things: NAMES, isAsking: false, menu: null, note: "one\ntwo", photo: null },
};

/** What somebody does, or others do. Each says what it was. */
class Walk {
  state = START;
  /** Whether anything can come toward the mouse right now. */
  isFlat = false;
  isPlain = false;
  isCalm = false;
  mouse: readonly [x: number, y: number] = [2, 2];
  isDown = false;
  private readonly page: Page;
  private readonly random: () => number;
  constructor(page: Page, seed: number) {
    [this.page, this.random] = [page, randomFrom(seed)];
  }
  get canRise(): boolean {
    return !this.isFlat && !this.isPlain && !this.isCalm;
  }
  private pick<T>(all: readonly T[]): T {
    return all[Math.floor(this.random() * all.length)] as T;
  }
  private async set(change: Partial<State>): Promise<string> {
    this.state = { ...this.state, ...change };
    await set(this.page, change);
    return JSON.stringify(change);
  }
  /** Often to the edge of a thing, because that's where it could tremble. */
  private async move(): Promise<string> {
    const seen = await this.page.evaluate(
      (high) =>
        [...document.querySelectorAll("#app [data-press],#app button")]
          .map((one) => one.getBoundingClientRect())
          .filter(({ top, bottom, width }) => width > 0 && bottom > 10 && top < high - 10)
          .map(({ left, top, right, bottom }): Box => [left, top, right, bottom]),
      WINDOW.height,
    );
    const [left, top, right, bottom] = this.pick(seen);
    const near = (from: number, to: number): number =>
      this.pick([from, to, from + (to - from) * this.random()]) + this.pick([-3, 0, 4]);
    // Only Chrome knows places between two pixels. And with a button down, a browser scrolls a list when the mouse leaves it,
    // because somebody could be marking words.
    const at = (one: number, most: number, edge = 1): number =>
      Math.round(Math.min(most - 1 - edge, Math.max(edge, one)));
    this.mouse = [
      at(near(left, right), WINDOW.width),
      at(near(top, bottom), WINDOW.height, this.isDown ? 100 : 1),
    ];
    await this.page.mouse.move(...this.mouse, { steps: this.pick([1, 3]) });
    return `move to ${this.mouse}`;
  }
  private async press(): Promise<string> {
    this.isDown = !this.isDown;
    await this.page.mouse[this.isDown ? "down" : "up"]();
    if (!this.isDown) {
      // A hand always moves a bit as it lets go. WebKit says nothing of that on a scroll bar.
      const [x, y] = this.mouse;
      this.mouse = [x, y + (y > 300 ? -1 : 1)];
      await this.page.mouse.move(...this.mouse);
    }
    // It may have opened a menu, and whatever is set next begins there.
    this.state = await this.page.evaluate(() => (window as unknown as Hatch).app.state());
    return this.isDown ? "down" : "up";
  }
  private rows(): Promise<string> {
    const { things } = this.state;
    const at = Math.floor(this.random() * things.length);
    const others = things.filter((_, k) => k !== at);
    const back = NAMES.filter((name) => !things.includes(name));
    return this.set({
      things: this.pick([
        others.length > 3 ? others : NAMES,
        [...others.slice(0, 2), things[at] ?? "Ada", ...others.slice(2)],
        [...back.slice(0, 1), ...things],
      ]),
    });
  }
  /** Not with the wheel: some browsers take their time for that, and go on when everything else is long over. */
  private async scroll(): Promise<string> {
    const by = this.pick([-300, -70, 40, 90, 500]);
    await this.page
      .locator(".v")
      .first()
      .evaluate((view, more) => {
        view.scrollTop += more;
      }, by);
    return `scroll by ${by}`;
  }
  private async look(): Promise<string> {
    const { page } = this;
    this.isFlat = !this.isFlat;
    await page.evaluate(
      (name) => (window as unknown as Hatch).app.wear(name),
      this.isFlat ? ("flat" as const) : ("solid" as const),
    );
    return this.isFlat ? "flat" : "solid";
  }
  private async plain(): Promise<string> {
    this.isPlain = !this.isPlain;
    await this.page.evaluate((is) => (window as unknown as Hatch).app.plain(is), this.isPlain);
    return this.isPlain ? "plain" : "drawn";
  }
  /** The mouse isn't on the page while somebody does that, and comes back after it. */
  private async calm(): Promise<string> {
    this.isCalm = !this.isCalm;
    await this.page.mouse.move(2, 2);
    await this.page.emulateMedia({ reducedMotion: this.isCalm ? "reduce" : "no-preference" });
    await arrive(this.page);
    await this.page.mouse.move(...this.mouse);
    return this.isCalm ? "less motion" : "motion";
  }
  private async key(): Promise<string> {
    const key = this.pick(["Tab", "Tab", "Escape", "ArrowDown", "x"]);
    await this.page.keyboard.press(key);
    this.state = await this.page.evaluate(() => (window as unknown as Hatch).app.state());
    return key;
  }
  step(): Promise<string> {
    const { move, press, rows, scroll, look, plain, calm, key } = this;
    const others = [
      () => this.set({ isAsking: !this.state.isAsking }),
      () => this.set({ page: this.state.page === "Shop" ? "Notes" : "Shop" }),
      () => this.set({ menu: this.state.menu === null ? this.pick(this.state.things) : null }),
    ];
    // While somebody presses, they let go before anything else but a move.
    const hands = this.isDown
      ? [press, press, move, rows]
      : [move, move, move, press, press, scroll];
    const all = [...hands, ...(this.isDown ? [] : [rows, rows, key, look, plain, calm, ...others])];
    return this.pick(all).call(this);
  }
  async rest(): Promise<void> {
    await this.page.mouse.up();
    [this.isDown, this.mouse] = [false, [2, 2]];
    await this.page.mouse.move(2, 2);
  }
}

/**
 * Waits until nothing runs any more, and says what still does if that never ends. One thing can come after the other: a card
 * glides below the mouse and comes up, and then a button of it is there. And a browser says some of it with its next frame
 * only, such as that it has scrolled.
 */
async function rests(page: Page): Promise<readonly string[]> {
  let last: readonly string[] = [];
  for (let round = 0; round < 8; round++) {
    await pictures(page);
    await shown(page);
    await arrive(page);
    last = (await pictures(page)).map(({ raised }) => raised.join());
    if (round > 0 && last.length === 0) {
      return [];
    }
  }
  return last;
}
for (const seed of [11, 12, 13]) {
  test(`${STEPS} things happen, and nothing stays up or trembles: ${seed}`, async ({ page }) => {
    test.setTimeout(150_000);
    await open(page, START);
    const before = await see(page);
    const walk = new Walk(page, seed);
    const says: string[] = [];
    for (let step = 0; step < STEPS; step++) {
      says.push(await walk.step());
      // Now and then, more comes before the next picture, or while things are on their way.
      if (step % 4 === 1) {
        says.push(await walk.step());
      }
      if (step % 4 === 2) {
        await page.clock.runFor(50);
        says.push(await walk.step());
      }
      const runs = await rests(page);
      const way = `after ${says.slice(-6).join(", then ")} (step ${step})`;
      const asked = [...walk.mouse, walk.canRise] as const;
      const astray = await page.evaluate(
        (all) => (window as unknown as Hatch).app.astray(...all),
        asked,
      );
      // What somebody holds down goes in, also when it has gone away below the mouse by that.
      expect(walk.isDown ? [] : astray, way).toEqual([]);
      if (!walk.isPlain) {
        expectAlong([await page.evaluate(() => (window as unknown as Hatch).app.now())]);
      }
      expect(runs, `something still runs ${way}`).toEqual([]);
      expect(await said(page), way).toEqual([]);
    }
    // Everything as it was in the beginning, and nobody can tell that all of this has happened.
    await walk.rest();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.evaluate((state) => {
      const { app } = window as unknown as Hatch;
      app.plain(false);
      app.wear("solid");
      app.set({ ...state, page: "Notes" });
      app.set(state, { at: "start" });
      (document.activeElement as HTMLElement | null)?.blur();
    }, START);
    await see(page);
    await arrive(page);
    await expect(thingOf(page, "Ada")).toBeVisible();
    await expect.poll(async () => differ(page, before, await see(page))).toEqual(SAME);
  });
}
