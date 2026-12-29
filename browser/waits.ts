// How a test waits: for the thing itself, and never for a time that is long enough on most machines. On a busy one it isn't,
// and then a job is red although nothing is broken. scripts/waits.test.ts refuses such a time everywhere but here.
import { expect, type Frame, type Locator, type Page } from "playwright/test";

/**
 * For so many milliseconds, nobody does anything. That's for a test that says that nothing happens then, or that a hand rests
 * for so long. A slow machine only makes it longer, so it does no harm there.
 *
 * Whoever waits for something that does happen says what it is: a word on the page with `expect`, a list that has come to a
 * stop with `stops`, a board or a page that draws nothing more with `quiet`, or a number with `expect.poll`.
 */
export const nothingFor = (page: Page, milliseconds: number): Promise<void> =>
  page.waitForTimeout(milliseconds);

/**
 * For what takes a while on a quick machine as well, such as all rows of a long list, or a sentence that goes after some
 * seconds. For all else, playwright.config.ts says when a test gives up. Nobody waits that long for what does come.
 */
export const PATIENT = { timeout: 60_000 };

/**
 * A page waits for some things only so long, and a busy machine can take longer than that for one turn of the wheel. So from
 * now on, what it puts off for `from` to `to` milliseconds takes ten times as long, and a hand has the time to come first.
 */
export async function stretch(page: Page, from: number, to: number): Promise<void> {
  const slower = ([least, most]: readonly [number, number]): void => {
    const wait = window.setTimeout.bind(window);
    window.setTimeout = ((then: () => void, time = 0) =>
      wait(then, time >= least && time <= most ? time * 10 : time)) as typeof window.setTimeout;
  };
  // In the page that comes next, and in the one that is there already.
  await page.addInitScript(slower, [from, to] as const);
  await page.evaluate(slower, [from, to] as const);
}

/** Longer than a board waits after the last step of the wheel, until it draws its letters sharp and its bubbles look around. */
const REST = 160;
/**
 * Until a page or a board asks for no more frames, because all that was on its way there has arrived. Before that, the edges
 * of a board can stand between two pixels, so whoever compares pictures waits for it. A page that asks for a frame all the
 * time by itself never gets there.
 */
export const quiet = (page: Page | Frame): Promise<void> =>
  page.evaluate(
    (rest) =>
      new Promise<void>((then) => {
        const ask = window.requestAnimationFrame;
        let asked = 0;
        window.requestAnimationFrame = (step) => {
          asked++;
          return ask.call(window, step);
        };
        // What a browser lets glide by itself asks for no frame.
        const isGliding = (): boolean =>
          document.getAnimations().some((one) => one instanceof CSSTransition);
        const wait = (left: number): void => {
          const before = asked;
          ask.call(window, () => {
            const isStill = asked === before && !isGliding();
            if (isStill && left <= 0) {
              window.requestAnimationFrame = ask;
              then();
            } else {
              wait(isStill ? left - 1 : 2);
            }
          });
        };
        // By its own clock, because whatever it waits for goes by that one as well.
        setTimeout(() => wait(2), rest);
      }),
    REST,
  );

/**
 * Until nothing scrolls this any more. After a wheel or a key, some browsers glide there for a while, and a machine can be so
 * slow that they haven't even begun. So whoever has just sent it somewhere says first that it's on its way.
 */
export const stops = (view: Locator): Promise<void> =>
  view.evaluate(async (element) => {
    let [last, since] = [element.scrollTop, performance.now()];
    for (let still = 0; still < 10 || performance.now() - since < 100; still++) {
      await new Promise((then) => {
        requestAnimationFrame(() => setTimeout(then));
      });
      if (element.scrollTop !== last) {
        [last, still, since] = [element.scrollTop, 0, performance.now()];
      }
    }
  });

/**
 * Listens for the next turn of the wheel. What comes back waits until the page has heard of it: a browser takes it at once, but
 * a busy machine only tells the page some pictures later.
 */
export async function listenForWheel(page: Page): Promise<() => Promise<void>> {
  const heard = await page.evaluateHandle(() => ({
    wheel: new Promise((then) => {
      window.addEventListener("wheel", then, { capture: true, passive: true, once: true });
    }),
  }));
  return () =>
    heard.evaluate(async (all) => {
      await all.wheel;
    });
}
/** Turns the wheel where the mouse is, until the page has heard of it. */
export async function wheel(page: Page, across: number, down: number): Promise<void> {
  const hasHeard = await listenForWheel(page);
  await page.mouse.wheel(across, down);
  await hasHeard();
}

/**
 * Listens for the next press of this. What comes back waits until the page has heard of it: a browser makes a press of a
 * finger's tap only a moment after the finger has gone up.
 */
export async function listenForPress(what: Locator): Promise<() => Promise<void>> {
  const heard = await what.evaluateHandle((one) => ({
    press: new Promise((then) => {
      one.addEventListener("click", then, { capture: true, once: true });
    }),
  }));
  return () =>
    heard.evaluate(async (all) => {
      await all.press;
    });
}

/**
 * Gives this the focus, and it's in sight. Safari only brings it there with one of its next pictures. A key that comes before
 * that gets lost, or it moves a page that somebody has just looked at. So here it's in sight first, and nothing is left to do.
 */
export async function focus(what: Locator): Promise<void> {
  await what.scrollIntoViewIfNeeded();
  await what.evaluate((one: HTMLElement) => one.focus({ preventScroll: true }));
  await expect(what).toBeFocused();
}
/** Goes there with the keyboard, and presses it. */
export async function enter(what: Locator): Promise<void> {
  await focus(what);
  await what.page().keyboard.press("Enter");
}
