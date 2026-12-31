// The browser's button takes away what lies over the board, however late the browser takes a step that we have asked for.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Back } from "#web/board/back";

const OURS = { "quickdraw-over": true };

/** A window with a history that takes each step back only when a test says so, as a browser does. */
class Browser extends EventTarget {
  entries: unknown[] = [null];
  at = 0;
  /** Steps that somebody has asked for, and that the browser hasn't taken yet. */
  asked = 0;
  get state(): unknown {
    return this.entries[this.at];
  }
  pushState(state: unknown): void {
    this.entries = [...this.entries.slice(0, this.at + 1), state];
    this.at += 1;
  }
  back(): void {
    this.asked += 1;
  }
  /** It takes the next one of them, and the page hears of it. */
  step(hasUAVisualTransition = false): void {
    expect(this.asked).toBeGreaterThan(0);
    this.asked -= 1;
    // Before the first entry, there is another page.
    expect(this.at).toBeGreaterThan(0);
    this.at -= 1;
    this.dispatchEvent(Object.assign(new Event("popstate"), { hasUAVisualTransition }));
  }
  /** Somebody presses its button. */
  press(isShown = false): void {
    this.back();
    this.step(isShown);
  }
}

let browser: Browser;
let listens: AbortController;
let back: Back;
const onBack = vi.fn<(isShown: boolean) => void>();
beforeEach(() => {
  browser = new Browser();
  vi.stubGlobal("window", browser);
  vi.stubGlobal("history", browser);
  onBack.mockClear();
  listens = new AbortController();
  back = new Back(onBack, listens.signal);
});
afterEach(() => {
  listens.abort();
  vi.unstubAllGlobals();
});

it("goes with the browser's button, and says whether one has seen the way back already", () => {
  for (const isShown of [false, true]) {
    back.begin();
    expect(browser.state).toEqual(OURS);
    browser.press(isShown);
    expect(onBack).toHaveBeenLastCalledWith(isShown);
    // The board ends it then, and that's no second step.
    back.end();
    expect([browser.at, browser.asked]).toEqual([0, 0]);
  }
  expect(onBack).toHaveBeenCalledTimes(2);
});

it("takes its own step back when it's gone already, and tells nobody", () => {
  back.begin();
  back.end();
  expect(browser.asked).toBe(1);
  browser.step();
  expect([browser.at, browser.state, browser.asked]).toEqual([0, null, 0]);
  expect(onBack).not.toHaveBeenCalled();
});

it("has an entry again when it begins anew before the browser has taken that step", () => {
  back.begin();
  back.end();
  back.begin();
  // The browser would take the step from a new entry, so there is none yet.
  expect([browser.at, browser.entries.length, browser.asked]).toEqual([1, 2, 1]);
  browser.step();
  expect([browser.at, browser.state, browser.asked]).toEqual([1, OURS, 0]);
  expect(onBack).not.toHaveBeenCalled();
  browser.press();
  expect(onBack).toHaveBeenCalledTimes(1);
  expect([browser.at, browser.state]).toEqual([0, null]);
});

it("asks for one step only, however often it begins and ends before that", () => {
  for (let times = 0; times < 3; times += 1) {
    back.begin();
    back.end();
  }
  expect(browser.asked).toBe(1);
  browser.step();
  expect([browser.at, browser.state, browser.asked]).toEqual([0, null, 0]);
  expect(onBack).not.toHaveBeenCalled();
  // After that, all is as at the beginning.
  back.begin();
  browser.press();
  expect(onBack).toHaveBeenCalledTimes(1);
});

it("takes the entry that a page has kept from before it was loaded anew", () => {
  browser.pushState(OURS);
  back.begin();
  expect(browser.entries).toEqual([null, OURS]);
  browser.press();
  expect(onBack).toHaveBeenCalledTimes(1);
});

it("keeps what an app has in its entry", () => {
  browser.entries = [{ theirs: 2 }];
  back.begin();
  expect(browser.state).toEqual({ theirs: 2, ...OURS });
  browser.press();
  expect(browser.state).toEqual({ theirs: 2 });
});
