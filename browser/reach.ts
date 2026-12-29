// Whether somebody gets to all of a page. What stands below the edge is no fault as long as one can scroll there. But when nothing
// around it scrolls, or a list has no room left, nobody ever sees it.
import type { Page } from "playwright/test";

/** What nobody can bring into sight: words, whatever one can use, and lists of which one sees next to nothing. */
export const unreached = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => {
    /** So much of a list is enough, in pixels. That's about two rows. */
    const LIST = 120;
    const LINE = 16;
    /** How much of it one sees once everything around it is scrolled there. */
    const seenOf = (one: Element): readonly [wide: number, high: number] => {
      one.scrollIntoView({ block: "nearest", inline: "nearest" });
      for (let up = one.parentElement; up; up = up.parentElement) {
        // Code can scroll what no hand can.
        const { overflowX, overflowY } = getComputedStyle(up);
        up.scrollTo(
          overflowX === "hidden" ? 0 : up.scrollLeft,
          overflowY === "hidden" ? 0 : up.scrollTop,
        );
      }
      const own = one.getBoundingClientRect();
      let [left, right] = [Math.max(0, own.left), Math.min(innerWidth, own.right)];
      let [top, bottom] = [Math.max(0, own.top), Math.min(innerHeight, own.bottom)];
      for (let up = one.parentElement; up && up !== document.body; up = up.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(up);
        const room = up.getBoundingClientRect();
        if (overflowX !== "visible") {
          [left, right] = [Math.max(left, room.left), Math.min(right, room.right)];
        }
        if (overflowY !== "visible") {
          [top, bottom] = [Math.max(top, room.top), Math.min(bottom, room.bottom)];
        }
      }
      return [right - left, bottom - top];
    };
    const isThere = (one: Element): boolean =>
      one.checkVisibility({ visibilityProperty: true }) && one.getBoundingClientRect().height > 0;
    const app = document.getElementById("app") as HTMLElement;
    const lists = [...app.querySelectorAll(".v")].filter(
      (view) => isThere(view) && getComputedStyle(view).overflowY === "auto",
    );
    const words = [...app.querySelectorAll("[class^=b]:not(:has([class^=b]))")].filter(
      (one) => isThere(one) && (one.textContent?.trim() || one.matches(":has(input,textarea)")),
    );
    return [
      ...lists.flatMap((view) => {
        const [, high] = seenOf(view);
        const name = view.parentElement?.getAttribute("aria-label") ?? "";
        return high < Math.min(LIST, view.scrollHeight) - 1
          ? [`one sees ${Math.round(high)} pixels of the list "${name}"`]
          : [];
      }),
      ...words.flatMap((one) => {
        const [wide, high] = seenOf(one);
        const least = Math.min(LINE, one.getBoundingClientRect().height) - 1;
        return wide < 1 || high < least
          ? [`nobody gets to "${(one.textContent ?? "").trim().slice(0, 40)}"`]
          : [];
      }),
    ];
  });
