// Two things in the same moment: somebody scrolls or sends something, and right then the page gets another size. On a phone,
// that's how it is, because the keyboard goes with the press. A browser may tell the one or the other first, and a picture
// can come between them.
import { expect, type Locator, type Page, test } from "playwright/test";
import { bones } from "#skin/bones";
import type { Skin } from "#skin/skin";
import * as places from "./place";
import {
  always,
  button,
  draft,
  drawn,
  expectEnd,
  inPictures,
  messages,
  openTalk,
  rewrite,
  scrollAndRest,
  scrollUp,
  type Talk,
} from "./talk";
import { listenForWheel, nothingFor, stops } from "./waits";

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

type Noted = Element & { isEarly?: boolean };
/** Notes from now on whether a script scrolls the list of this row while the browser still has it where it is. */
const noteScripts = (row: Locator): Promise<void> =>
  row.evaluate((element) => {
    const view = element.closest(".v") as Noted;
    const { scrollTop } = view;
    view.isEarly = false;
    view.scrollBy = (...how: unknown[]): void => {
      view.isEarly = view.scrollTop === scrollTop;
      Reflect.apply(Element.prototype.scrollBy, view, how);
    };
  });
/**
 * Now and then, Firefox forgets a wheel when a script scrolls the list before Firefox has done that. It does so on a page
 * without any of our code, too. Then the row is still where it was `before`, a second later. When Firefox itself had scrolled
 * by then, whoever takes that back is us.
 */
async function isForgotten(
  row: Locator,
  topOf: () => Promise<number>,
  before: number,
): Promise<boolean> {
  for (let left = 20; left > 0 && (await topOf()) === before; left--) {
    await nothingFor(row.page(), 50);
  }
  const isEarly = await row.evaluate((one) => (one.closest(".v") as Noted).isEarly === true);
  return isEarly && (await topOf()) === before;
}
/** Lets both happen. In each picture, this row stands where it was, or where the hand has brought it. */
async function goesBy(
  page: Page,
  [view, row]: readonly [view: Locator, row: Locator],
  by: number,
  what: string,
  does: () => Promise<unknown>,
): Promise<void> {
  const topOf = (): Promise<number> =>
    row.evaluate((element) => Math.round(element.getBoundingClientRect().top * 10) / 10);
  const before = await topOf();
  const wheelIn = (browser: string): boolean =>
    what.includes("wheel") && test.info().project.name.startsWith(browser);
  if (wheelIn("firefox")) {
    await noteScripts(row);
  }
  const pictures = await inPictures(page, [row], async () => {
    await does();
    if (wheelIn("webkit")) {
      // In Safari's engine, a list glides for a moment after that. Whatever scrolls it meanwhile ends that on its way.
      await stops(view);
    } else if (!(wheelIn("firefox") && (await isForgotten(row, topOf, before)))) {
      await expect.poll(topOf, what).toBe(before - by);
    }
  });
  const tops = pictures.map(([one]) => Math.round((one?.top ?? 0) * 10) / 10);
  const [from, to] = [Math.min(before, before - by), Math.max(before, before - by)];
  expect(Math.min(...tops), `${what}: ${tops.join(" ")}`).toBeGreaterThanOrEqual(from);
  expect(Math.max(...tops), `${what}: ${tops.join(" ")}`).toBeLessThanOrEqual(to);
}
/** So many pictures are between the two, and so many milliseconds between a wheel and the size. */
const MOMENTS = { pictures: [0, 1, 3], waits: [0, 8, 16, 30, 50] };
/** Scrolls up and down in each of these moments. `begin` brings the row there. */
async function everyMoment(
  page: Page,
  [view, row]: readonly [view: Locator, row: Locator],
  sizes: Sizes,
  begin: () => Promise<void>,
  { pictures, waits } = MOMENTS,
): Promise<void> {
  const [side, other, before] = sizes;
  const again = async (): Promise<void> => {
    await sizeIs(page, side, before);
    await begin();
  };
  for (const by of [60, -60]) {
    for (const isSizeFirst of [false, true]) {
      for (const between of pictures) {
        await again();
        const what = `${side} ${by}, ${between} between, ${isSizeFirst ? "the size" : "the hand"} first`;
        await goesBy(page, [view, row], by, what, () =>
          scrollAndSize(view, by, sizes, { between, isSizeFirst }),
        );
      }
    }
  }
  // Now a real wheel, and nobody knows when a browser tells of it.
  await view.hover({ position: { x: 100, y: 150 } });
  for (const [at, wait] of waits.entries()) {
    const by = at % 2 === 0 ? 60 : -60;
    await again();
    const hasHeard = await listenForWheel(page);
    await goesBy(page, [view, row], by, `${side} ${by}, ${wait} after the wheel`, async () => {
      const size = nothingFor(page, wait).then(() => sizeIs(page, side, other));
      await Promise.all([page.mouse.wheel(0, by), size]);
      await hasHeard();
    });
  }
}
/** This row is so far below the upper edge of its list, and the page has seen that. */
async function putAt(page: Page, [view, row]: readonly [Locator, Locator]): Promise<void> {
  await drawn(page);
  const from = await row.evaluate((element) => element.getBoundingClientRect().top);
  const to = await view.evaluate(
    (element, top) =>
      element.scrollTop + Math.round(top - element.getBoundingClientRect().top) - 150,
    from,
  );
  await scrollAndRest(view, to);
}

/** Lines break elsewhere above and below what one sees, and all that would push it. */
const WORDS = Object.fromEntries(
  Array.from({ length: 60 }, (_, k) => [k + 1, `${k}. ${k < 10 || k > 45 ? LONG : "Short"}`]),
);
/** Messages are so slow in this one that they're still on their way when a moment is over. */
const SLOW: Skin = { ...bones, many: { ...bones.many, moves: 6000 } };
for (const sizes of [
  ["height", 500, 844],
  ["width", 300, 390],
] as const) {
  always(
    `in a chat, one gets as far as ever when the ${sizes[0]} is another one right then`,
    async (page) => {
      await rewrite(page, WORDS);
      const both = [messages(page), messages(page).locator(".r").nth(25)] as const;
      await everyMoment(page, both, sizes, () => putAt(page, both));
    },
  );
  test(`that's also so for the ${sizes[0]} while messages are on their way`, async ({ page }) => {
    await openTalk(page);
    await rewrite(page, WORDS);
    const [view, row] = [messages(page), messages(page).locator(".r").nth(25)];
    let isThere = true;
    const begin = async (): Promise<void> => {
      // With that, whoever is still on their way from the last time has arrived.
      await page.evaluate((skin) => (window as unknown as Talk).playing.wear(skin), SLOW);
      await putAt(page, [view, row]);
      // One right below it goes, and comes back the next time. The others make room for that, and it's one of them.
      isThere = !isThere;
      await page.evaluate(
        (isBack) =>
          (window as unknown as Talk).set(({ messages: all }) => ({
            messages: isBack
              ? [...all.slice(0, 27), { id: 28, says: "27. Short" }, ...all.slice(27)]
              : all.filter(({ id }) => id !== 28),
          })),
        isThere,
      );
      await drawn(page);
      const [goal = 0, now = 0] = await row.evaluate((around) =>
        [around, around.firstElementChild].map((one) => one?.getBoundingClientRect().top ?? 0),
      );
      expect(Math.abs(now - goal), "it's on its way").toBeGreaterThan(10);
    };
    // The row around it is where it goes. So that's what nobody may push.
    await everyMoment(page, [view, row], sizes, begin, { pictures: [0], waits: [16] });
  });
}
always(
  "nobody gets pushed right after a change, before the page has looked again",
  async (page) => {
    await rewrite(page, WORDS);
    const [view, row] = [messages(page), messages(page).locator(".r").nth(25)];
    for (const by of [60, -60]) {
      await sizeIs(page, "height", 844);
      await putAt(page, [view, row]);
      const went = await row.evaluate(async (element, far) => {
        const picture = (): Promise<void> =>
          new Promise((then) => {
            requestAnimationFrame(() => setTimeout(then));
          });
        const topOf = (): number => element.getBoundingClientRect().top;
        // One right below it goes. The page has held on to a single message for that, and the others stand elsewhere now.
        (window as unknown as Talk).set(({ messages: all }) => ({
          messages: all.filter((_, k) => k !== 27),
        }));
        await picture();
        const before = topOf();
        (element.closest(".v") as Element).scrollTop += far;
        document.getElementById("app")?.style.setProperty("height", "500px", "important");
        await picture();
        await picture();
        return before - topOf();
      }, by);
      expect(went).toBeCloseTo(by, 0);
    }
  },
);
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
  // With several lines, the field below gets lower in the same moment.
  for (const [after, more] of [0, 1, 2, 4].flatMap((k) => [
    [k, ""] as const,
    [k, "\nand\nmore"] as const,
  ])) {
    const says = `After ${after}${more}`;
    await sizeIs(page, "height", 500);
    await scrollUp(page, 1500);
    await draft(page).fill(says);
    await button(page, "Send").evaluate(async (element: HTMLElement, count) => {
      element.click();
      for (let left = count; left > 0; left--) {
        await new Promise(requestAnimationFrame);
      }
      document.getElementById("app")?.style.setProperty("height", "844px", "important");
    }, after);
    await expectEnd(page, says);
  }
});
