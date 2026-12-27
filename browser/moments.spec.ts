// Two things in the same moment: somebody scrolls or sends something, and right then the page gets another size. On a phone,
// that's how it is, because the keyboard goes with the press. A browser may tell the one or the other first, and a picture
// can come between them.
import { expect, type Locator, type Page, test } from "playwright/test";
import * as places from "./place";
import {
  always,
  button,
  draft,
  drawn,
  expectEnd,
  inPictures,
  messages,
  rewrite,
  scrollUp,
} from "./talk";

const LONG =
  "Somebody has so much to tell that it takes four lines on a phone, or even five of them when the letters are large, and it goes on and on until here.";
/** Another size, and the one from before. */
type Sizes = readonly [side: "width" | "height", other: number, before: number];

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

const sizeIs = (page: Page, side: Sizes[0], size: number): Promise<void> =>
  page.evaluate(
    ([name, px]) => document.getElementById("app")?.style.setProperty(name, `${px}px`, "important"),
    [side, size] as const,
  );
/** Both steps come between two pictures, as a hand and a window do it. So many pictures come between the two, or none. */
const scrollAndSize = (
  view: Locator,
  by: number,
  [side, size]: Sizes,
  { between = 0, isSizeFirst = false } = {},
): Promise<void> =>
  view.evaluate(
    async (element, [far, name, px, count, isFirst]) => {
      const picture = (): Promise<void> =>
        new Promise((then) => {
          requestAnimationFrame(() => setTimeout(then));
        });
      const steps = [
        (): void => {
          element.scrollTop += far;
        },
        (): void => document.getElementById("app")?.style.setProperty(name, `${px}px`, "important"),
      ];
      await picture();
      for (const step of isFirst ? steps.reverse() : steps) {
        step();
        for (let left = count; left > 0; left--) {
          await picture();
        }
      }
    },
    [by, side, size, between, isSizeFirst] as const,
  );

/** Lets both happen. In each picture, this row stands where it was, or where the hand has brought it. */
async function goesBy(
  page: Page,
  row: Locator,
  by: number,
  what: string,
  does: () => Promise<unknown>,
): Promise<void> {
  const topOf = (): Promise<number> =>
    row.evaluate((element) => Math.round(element.getBoundingClientRect().top * 10) / 10);
  const before = await topOf();
  const isGliding = what.includes("wheel") && test.info().project.name.startsWith("webkit");
  const pictures = await inPictures(page, [row], async () => {
    await does();
    if (isGliding) {
      // In Safari's engine, a list glides for a moment after that. Whatever scrolls it meanwhile ends that on its way.
      await page.waitForTimeout(300);
    } else {
      await expect.poll(topOf, what).toBe(before - by);
    }
  });
  const tops = pictures.map(([one]) => Math.round((one?.top ?? 0) * 10) / 10);
  const [from, to] = [Math.min(before, before - by), Math.max(before, before - by)];
  expect(Math.min(...tops), `${what}: ${tops.join(" ")}`).toBeGreaterThanOrEqual(from);
  expect(Math.max(...tops), `${what}: ${tops.join(" ")}`).toBeLessThanOrEqual(to);
}
/** Scrolls up and down in each of these moments. `begin` brings the row there. */
async function everyMoment(
  page: Page,
  [view, row]: readonly [view: Locator, row: Locator],
  sizes: Sizes,
  begin: () => Promise<void>,
): Promise<void> {
  const [side, other, before] = sizes;
  const again = async (): Promise<void> => {
    await sizeIs(page, side, before);
    await begin();
  };
  for (const by of [60, -60]) {
    for (const isSizeFirst of [false, true]) {
      for (const between of [0, 1, 3]) {
        await again();
        const what = `${side} ${by}, ${between} between, ${isSizeFirst ? "the size" : "the hand"} first`;
        await goesBy(page, row, by, what, () =>
          scrollAndSize(view, by, sizes, { between, isSizeFirst }),
        );
      }
    }
  }
  // Now a real wheel, and nobody knows when a browser tells of it.
  await view.hover({ position: { x: 100, y: 150 } });
  for (const [at, wait] of [0, 8, 16, 30, 50].entries()) {
    const by = at % 2 === 0 ? 60 : -60;
    await again();
    await goesBy(page, row, by, `${side} ${by}, ${wait} after the wheel`, async () => {
      const size = page.waitForTimeout(wait).then(() => sizeIs(page, side, other));
      await Promise.all([page.mouse.wheel(0, by), size]);
    });
  }
}
/** This row is so far below the upper edge of its list, and the page has seen that. */
async function putAt(page: Page, [view, row]: readonly [Locator, Locator]): Promise<void> {
  await drawn(page);
  const from = await row.evaluate((element) => element.getBoundingClientRect().top);
  await view.evaluate((element, top) => {
    element.scrollTop += Math.round(top - element.getBoundingClientRect().top) - 150;
  }, from);
  await page.waitForTimeout(200);
}

for (const sizes of [
  ["height", 500, 844],
  ["width", 300, 390],
] as const) {
  always(
    `in a chat, one gets as far as ever when the ${sizes[0]} is another one right then`,
    async (page) => {
      // Lines break elsewhere above and below what one sees, and all that would push it.
      const others = Array.from({ length: 60 }, (_, k) => k).filter((k) => k < 10 || k > 45);
      const short = Array.from({ length: 36 }, (_, k) => [k + 11, `${k + 10}. Short`] as const);
      const words = [...others.map((k) => [k + 1, `${k}. ${LONG}`] as const), ...short];
      await rewrite(page, Object.fromEntries(words));
      const both = [messages(page), messages(page).locator(".r").nth(25)] as const;
      await everyMoment(page, both, sizes, () => putAt(page, both));
    },
  );
}
places.always("in any other list, one gets as far as ever, too", async (page) => {
  await page.setViewportSize({ width: 900, height: 600 });
  const more =
    " who has so much to tell that it takes two lines, or even three on a narrow page like this one";
  await places.set(
    page,
    places.CHATS.map((one, k) => (k < 60 || k > 100 ? { ...one, more } : one)),
  );
  const both = [places.list(page), places.list(page).locator(".r").nth(80)] as const;
  await everyMoment(page, both, ["width", 560, 900], () => putAt(page, both));
});

always("one scrolls on while the page gets another size in each picture", async (page) => {
  await scrollUp(page, 2000);
  const [view, row] = [messages(page), messages(page).locator(".r").nth(28)];
  const before = await row.evaluate((element) => element.getBoundingClientRect().top);
  const pictures = await inPictures(page, [row], async () => {
    for (let k = 1; k <= 20; k++) {
      await scrollAndSize(view, -7, ["height", 844 - Math.min(k, 20 - k) * 31, 844]);
    }
  });
  const by = pictures.map(([one]) => Math.round((one?.top ?? 0) - before));
  // Seven at a time, and nothing else.
  expect(
    by.filter((far) => far % 7 !== 0),
    by.join(" "),
  ).toEqual([]);
  expect(by, by.join(" ")).toEqual([...by].sort((one, other) => one - other));
  expect(by.at(-1)).toBe(140);
});

always("whoever gets to the end in that moment stays there", async (page) => {
  for (const between of [0, 1]) {
    for (const height of [500, 844]) {
      await scrollUp(page, 60);
      await scrollAndSize(messages(page), 60, ["height", height, 844], { between });
      await expectEnd(page);
    }
  }
});

always("what one sends is in sight when the keyboard goes right after that", async (page) => {
  for (const after of [0, 1, 2, 4]) {
    await sizeIs(page, "height", 500);
    await scrollUp(page, 1500);
    await draft(page).fill(`After ${after}`);
    await button(page, "Send").evaluate(async (element: HTMLElement, count) => {
      element.click();
      for (let left = count; left > 0; left--) {
        await new Promise(requestAnimationFrame);
      }
      document.getElementById("app")?.style.setProperty("height", "844px", "important");
    }, after);
    await expectEnd(page, `After ${after}`);
  }
});
