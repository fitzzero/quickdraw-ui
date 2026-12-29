// What a hand does while rows are on their way: what one sees is what one presses.
import { expect, test } from "playwright/test";
import { Dice } from "#board/robot";
import type { Picture } from "./glide-app";
import {
  expectAgreed,
  goneIn,
  type Hatch,
  moved,
  NAMES,
  open,
  pictures,
  PITCH,
  pressed,
  rowOf,
  set,
  TAKES,
  topOf,
  WINDOW,
} from "./glide";
import { colorsAt, onScreen, photoOf } from "./pictures";

test.use({ viewport: WINDOW });

test("a press belongs to the row that one sees there", async ({ page }) => {
  await open(page, { rows: NAMES });
  const top = await topOf(page, "Ada");
  await set(page, { rows: moved(NAMES, 6, 2) });
  await page.clock.runFor(130);
  const pressAt = async (y: number): Promise<readonly string[]> => {
    await page.mouse.click(200, y);
    return pressed(page);
  };
  // That's far away from where it was, and from where it's going to be. There, it lies over another one.
  const [gia, dan] = [await topOf(page, "Gia"), await topOf(page, "Dan")];
  expect(await pressAt(gia + 25)).toEqual(["Gia"]);
  expect(dan).toBeLessThan(gia - 2);
  expect(dan + 50).toBeGreaterThan(gia + 2);
  expect(await pressAt(gia + 2)).toEqual(["Gia"]);
  expect(await pressAt(gia - 2)).toEqual(["Dan"]);
  // Those that make room are where one sees them as well, and where they were is nothing right now.
  expect(await pressAt((await topOf(page, "Cleo")) + 25)).toEqual(["Cleo"]);
  expect(await pressAt(top + 2 * PITCH + 25)).toEqual([]);
  await page.clock.runFor(1000);
  // A hand takes a moment to let go, and what it has pressed glides on meanwhile.
  await set(page, { rows: NAMES });
  await page.clock.runFor(100);
  await page.mouse.move(200, (await topOf(page, "Gia")) + 25);
  await page.mouse.down();
  await page.clock.runFor(90);
  expect(await topOf(page, "Gia")).toBeGreaterThan((page.viewportSize()?.height ?? 0) / 2);
  await page.mouse.up();
  expect(await pressed(page)).toEqual(["Gia"]);
  // Where nothing glides, it's as everywhere: a mouse that slips off a button by a few pixels hasn't pressed that.
  await page.clock.runFor(1000);
  const more = rowOf(page, "Ben").getByRole("button", { name: "More" });
  const { x = 0, y = 0 } = (await more.boundingBox()) ?? {};
  await page.mouse.move(x + 2, y + 20);
  await page.mouse.down();
  await page.mouse.move(x - 2, y + 20);
  await page.mouse.up();
  expect(await pressed(page)).toEqual(["Ben"]);
  await expect(page.getByRole("button", { name: "Share" })).toBeHidden();
  // Whoever pulls their hand away has changed their mind.
  await page.clock.runFor(1000);
  await page.mouse.move(200, (await topOf(page, "Ben")) + 25);
  await page.mouse.down();
  await page.mouse.move(200, (await topOf(page, "Dan")) + 25);
  await page.mouse.up();
  expect(await pressed(page)).toEqual([]);
});

test("a row on its way lies over others, but not over what comes after the list", async ({
  page,
}) => {
  await open(page, { page: "Bag", rows: NAMES.slice(0, 4) });
  const gift = page.getByRole("switch");
  const top = (await gift.boundingBox())?.y ?? 0;
  await set(page, { rows: NAMES.slice(1, 4) });
  await page.clock.runFor(50);
  // It has made room at once, and stands where the last row still is.
  const { y = 0 } = (await gift.boundingBox()) ?? {};
  const last = await page.locator(".r>*").last().boundingBox();
  expect(y).toBe(top - PITCH);
  expect(last?.y).toBeGreaterThan(y - 20);
  await page.mouse.click(40, y + 10);
  expect(await pressed(page)).toEqual(["Gift"]);
});

test("the mouse, the focus and marked words go with the rows", async ({ page }) => {
  await open(page, { rows: NAMES });
  await page.evaluate(() => (window as unknown as Hatch).app.wear("red"));
  await page.clock.runFor(1000);
  const top = await topOf(page, "Ada");
  await rowOf(page, "Gia").focus();
  // It rests in the middle of the fourth row, where there are no words.
  const at = [220, top + 3 * PITCH + 25] as const;
  await page.mouse.move(...at);
  await page.clock.runFor(1000);
  await set(page, { rows: moved(NAMES, 6, 0) });
  const seen = new Set<string>();
  for (let time = 0; time <= TAKES + 32; time += 16) {
    await page.clock.runFor(16);
    const [below, focused] = await page.evaluate(
      ([x, y]) => [
        document.elementFromPoint(x, y)?.closest(".r")?.querySelector("span")?.textContent ?? "",
        document.activeElement?.getBoundingClientRect().top,
      ],
      at,
    );
    // The engine draws the row below the mouse in red, and it's the one that the browser finds there. In between are gaps.
    const isRed = async (): Promise<boolean> =>
      (await colorsAt(page, await page.screenshot(), [at]))[0] === "#ff0000";
    await expect.poll(isRed, `${below} at ${time}`).toBe(below !== "");
    seen.add(below);
    expect(focused).toBe(await topOf(page, "Gia"));
  }
  // Dan was there, then Gia went by, and Cleo stays.
  expect([...seen].filter((one) => one !== "")).toEqual(["Dan", "Gia", "Cleo"]);
  // When all of them arrive at once, the very next picture knows the row below the mouse, and not only a later one.
  await set(page, { rows: moved(moved(NAMES, 6, 0), 3, 9) });
  await page.clock.runFor(32);
  const [red, name] = await page.evaluate(([x, y]) => {
    const { app } = window as unknown as Hatch;
    app.plain(true);
    app.plain(false);
    const copy = document.createElement("canvas").getContext("2d");
    copy?.drawImage(document.querySelector("canvas") as HTMLCanvasElement, -x, -y);
    return [
      [...(copy?.getImageData(0, 0, 1, 1).data ?? [])],
      document.elementFromPoint(x, y)?.closest(".r")?.querySelector("span")?.textContent,
    ];
  }, at);
  expect([red, name]).toEqual([[255, 0, 0, 255], "Dan"]);
  await set(page, { rows: moved(NAMES, 6, 0) });
  await page.clock.runFor(1000);
  // Whoever marks words in a row has pressed there, so it has the focus as well.
  await rowOf(page, "Dan").focus();
  await page.getByText("Dan", { exact: true }).evaluate((words) => {
    getSelection()?.selectAllChildren(words);
  });
  const from = await topOf(page, "Dan");
  await set(page, { rows: NAMES });
  for (let time = 0; time <= TAKES; time += 80) {
    await page.clock.runFor(80);
    const [words, y] = await page.evaluate(() => {
      const range = getSelection()?.getRangeAt(0);
      return [String(range), range?.getBoundingClientRect().top] as const;
    });
    expect(words).toBe("Dan");
    const now = await topOf(page, "Dan");
    expect(now).toBeLessThan(from);
    expect(y).toBeGreaterThan(now);
    expect(y).toBeLessThan(now + 50);
  }
});

test("nothing glides that somebody moves themselves", async ({ page }) => {
  await open(page, { rows: NAMES });
  const isStill = async (what: () => Promise<unknown>, most: number): Promise<void> => {
    await pictures(page);
    await what();
    // A browser says a bit later that something is scrolled or has another size, and it has a clock of its own for that.
    const isThere = async (): Promise<boolean> => {
      await page.clock.runFor(16);
      return page.evaluate(() => (window as unknown as Hatch).app.pictures.length > 0);
    };
    await expect.poll(isThere).toBe(true);
    await onScreen(page);
    await page.clock.runFor(1000);
    const all = await pictures(page);
    expect(all.length).toBeLessThanOrEqual(most);
    for (const picture of all) {
      expectAgreed(picture);
      expect(picture.drawn).toEqual(all.at(-1)?.drawn);
    }
  };
  const view = page.locator(".v");
  const sizeOf = (style: string): Promise<void> =>
    page.locator("#app").evaluate((app, next) => {
      app.style.cssText = next;
    }, style);
  const scroll = (to: number): Promise<void> => view.evaluate((one, by) => one.scrollTo(0, by), to);
  await isStill(() => scroll(230), 1);
  await sizeOf("width:100vw;height:100vh");
  await isStill(() => page.setViewportSize({ width: 340, height: 500 }), 2);
  // It's also another size when a page around this one says so, and together with other rows.
  await isStill(() => sizeOf("width:300px;height:420px"), 2);
  await isStill(async () => {
    await page.evaluate(
      (rows) => {
        (document.getElementById("app") as HTMLElement).style.cssText = "width:320px;height:440px";
        (window as unknown as Hatch).app.set({ rows });
      },
      moved(NAMES, 7, 5),
    );
  }, 2);
  await set(page, { rows: NAMES });
  await page.clock.runFor(1000);
  // Others come above, and nobody gets pushed. So nobody has to go anywhere.
  await isStill(() => set(page, { rows: ["Xaver", "Yann", "Zoe", ...NAMES] }), 1);
  expect(await view.evaluate(({ scrollTop }) => scrollTop)).toBe(230 + 3 * PITCH);
  await isStill(() => set(page, { rows: NAMES }), 1);
  // Something above the list comes, and pushes it down as a whole. No row is anywhere else in it.
  await scroll(0);
  await isStill(() => set(page, { notice: "Closed today" }), 1);
});

test("an open menu goes along with the button that it stands at", async ({ page }) => {
  await open(page, { rows: NAMES });
  await rowOf(page, "Gia").getByRole("button", { name: "More" }).click();
  await page.clock.runFor(100);
  const menu = page.locator("[id^=qd-]:visible");
  const button = rowOf(page, "Gia").getByRole("button", { name: "More" });
  const boxes = async (): Promise<readonly { x: number; y: number }[]> => [
    (await menu.boundingBox()) ?? { x: 0, y: 0 },
    (await button.boundingBox()) ?? { x: 0, y: 0 },
  ];
  /** Its corners are round, and there one sees the rows behind it. */
  const pictureOf = async (): Promise<Buffer> => {
    const { x, y, width, height } = (await menu.boundingBox()) ?? {
      ...{ x: 0, y: 0, width: 20, height: 20 },
    };
    const clip = { x: x + 8, y: y + 8, width: width - 16, height: height - 16 };
    return photoOf(page, { clip });
  };
  await page.mouse.move(5, 5);
  const [[own, at] = [], before] = [await boxes(), await pictureOf()];
  await set(page, { rows: moved(NAMES, 6, 1) });
  for (let time = 0; time < TAKES; time += 48) {
    await page.clock.runFor(48);
    const [ownNow, atNow] = await boxes();
    expect((ownNow?.y ?? 0) - (atNow?.y ?? 0)).toBeCloseTo((own?.y ?? 0) - (at?.y ?? 0), 1);
    // The engine draws it there as well.
    expect((await pictureOf()).equals(before)).toBe(true);
  }
});

test("whoever scrolls to where a row has just gone finds it there", async ({ page }) => {
  const rows = Array.from({ length: 1000 }, (_, k) => `Row ${k}`);
  await open(page, { rows });
  const top = await topOf(page, "Row 0");
  const view = page.locator(".v");
  const scrollTo = (to: number, all?: readonly string[]): Promise<void> =>
    view.evaluate(
      (one, [by, next]) =>
        new Promise<void>((then) => {
          one.addEventListener("scroll", () => then(), { once: true });
          if (next) {
            (window as unknown as Hatch).app.set({ rows: next });
          }
          one.scrollTo(0, by);
        }),
      [to, all] as const,
    );
  await scrollTo(30_000);
  await page.clock.runFor(1000);
  await pictures(page);
  // An app can bring one to the top, and whoever has pressed it goes there with it.
  await scrollTo(0, moved(rows, 505, 0));
  await page.clock.runFor(16);
  expect(await topOf(page, "Row 505")).toBe(top);
  const [first] = await pictures(page);
  expect(first?.drawn[0]).toEqual({ x: 24, y: top, much: 1 });
  expectAgreed(first as Picture);
});

/** The list after somebody came, went or moved, or several of them. Mostly that's near the top, where one looks more often. */
function changed(rows: readonly string[], dice: Dice, name: string): readonly string[] {
  const next = [...rows];
  for (let many = 1 + dice.below(3); many > 0; many--) {
    const [one] = dice.next() < 0.7 ? next.splice(dice.below(next.length), 1) : [];
    if (dice.next() < 0.75) {
      next.splice(Math.floor(next.length * dice.next() ** 2), 0, one ?? `${name} ${many}`);
    }
  }
  return next;
}
type Twin = Picture["twin"];
/** All that one sees in one of them and that is in the other one, too, is at the same place there. */
function expectSamePlaces(one: Twin, other: Twin, says: string): void {
  const jumps = Object.entries(one).flatMap(([name, [, y, isSeen]]) => {
    const [, at = y] = other[name] ?? [];
    return isSeen && Math.abs(at - y) >= 1.5 ? [`${name} from ${y} to ${at}`] : [];
  });
  expect(jumps, says).toEqual([]);
}
/** In the last one, up to so many wait in a list of their own. With each change, those can be more or fewer. */
const CASES = [
  ["a list of 20", "List", 20, 0],
  ["a list of 300", "List", 300, 0],
  ["a chat", "Talk", 40, 0],
  ["a chat with some on their way to the server", "Talk", 40, 6],
] as const;
for (const [what, name, count, waits] of CASES) {
  test(`whatever comes into ${what}, and whenever, each row is where one saw it`, async ({
    page,
  }) => {
    const isTalk = name === "Talk";
    let rows: readonly string[] = Array.from({ length: count }, (_, k) => `Row ${k}`);
    /** The newest message comes last, and some of them have several lines. */
    const shown = (): readonly string[] =>
      isTalk
        ? rows.map((one) => `${one}.${" And so on".repeat((one.length * 7) % 12)}`).reverse()
        : rows;
    await open(page, { page: name, rows: shown() });
    const dice = new Dice(count);
    for (let k = 0; k < 40; k++) {
      if (dice.next() < 0.4) {
        // Somebody scrolls, also while rows are on their way.
        await page.locator(".v").evaluate(
          (view, part) =>
            new Promise((then) => {
              view.addEventListener("scroll", then, { once: true });
              const to = part * (view.scrollHeight - view.clientHeight);
              view.scrollTop = Math.abs(view.scrollTop - to) < 2 ? to / 2 + 5 : to;
            }),
          dice.next() ** 2 * (isTalk ? -1 : 1),
        );
      }
      await page.clock.runFor(16 * dice.below(14));
      rows = changed(rows, dice, `New ${k}`);
      const all = shown();
      const has = all.length - (waits && dice.below(waits));
      const [before, after] = await page.evaluate(
        (next) => {
          const { app } = window as unknown as Hatch;
          const was = app.twin();
          app.set(next);
          return [was, app.twin()] as const;
        },
        { rows: all.slice(0, has), others: all.slice(has) },
      );
      expectSamePlaces(before, after, `right after change ${k}`);
      expectSamePlaces(after, before, `right before change ${k}`);
      for (const picture of await pictures(page)) {
        goneIn(picture);
      }
    }
    await page.clock.runFor(1000);
    expectAgreed((await pictures(page)).at(-1) as Picture);
    expect(await page.locator(".r").count()).toBeLessThanOrEqual(200);
    expect(await page.locator('.r[style*="z-index"],.r>[style*="translate"]').count()).toBe(0);
  });
}
