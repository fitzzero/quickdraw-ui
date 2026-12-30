// A table on a page that runs: its columns line up whatever comes into them, its head stays, one goes through it with the keys, and
// whoever can't see it hears what it is.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { Setter } from "#engine/screen";
import type { Boat, State } from "../demo/moorings/screen";
import { setLetters, USUAL } from "./letter-size";
import { onScreen, photoOf } from "./pictures";
import { enter, focus, quiet, wheel } from "./waits";

type Hatch = Window & { set: Setter<State>; lines: (table: Element) => Lines };
const DESK = [1180, 760] as const;
const PHONE = [390, 844] as const;

const boats = (page: Page): Locator => page.getByRole("table", { name: "Boats" });
const head = (page: Page, name: string): Locator => page.getByRole("button", { name, exact: true });
/** The part of the table that goes up and down. */
const list = (page: Page): Locator => boats(page).locator(".v");
const row = (page: Page, says: string): Locator =>
  boats(page).getByRole("row").filter({ hasText: says }).first();

async function open(page: Page, [width, height]: readonly [number, number], asked = "") {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.setViewportSize({ width, height });
  await page.addInitScript(`window.lines = ${lines.toString()}`);
  await page.goto(`/moorings/index.html?${asked}`);
  if (!asked.includes("plain")) {
    await expect(page.locator("canvas")).toBeVisible();
  }
  await quiet(page);
}
/** The boats as they're sorted right now. */
const boatsNow = (page: Page): Promise<readonly Boat[]> =>
  page.evaluate(() => {
    let all: readonly Boat[] = [];
    (window as unknown as Hatch).set(({ boats: now }) => {
      all = now;
      return {};
    });
    return all;
  });
/** The same ones, but one of them has another home. */
const movedTo = async (page: Page, nth: number, home: string): Promise<Partial<State>> => ({
  boats: (await boatsNow(page)).map((one, k) => (k === nth ? { ...one, home } : one)),
});

interface Lines {
  /** Where each column begins in the head, and how wide it is, to a hundredth of a pixel. */
  readonly head: readonly (readonly [left: number, wide: number])[];
  /** So many rows are there, and so far is the one furthest off that. */
  readonly rows: number;
  readonly off: number;
}
/** All rows of a table at the same moment. It stands in the page, so that one can also ask for it with each picture. */
function lines(all: Element): Lines {
  /** A cell around a button is no box of its own. */
  const boxOf = (cell: Element): Element | undefined =>
    getComputedStyle(cell).display === "contents"
      ? [...cell.children].find((one) => one.checkVisibility())
      : cell;
  const cellsOf = (one: Element): readonly (readonly [number, number])[] =>
    [...one.querySelectorAll("[role=cell],[role=columnheader]")].map((cell) => {
      const { left = 0, width = 0 } = boxOf(cell)?.getBoundingClientRect() ?? {};
      return [Math.round(left * 100) / 100, Math.round(width * 100) / 100] as const;
    });
  const [first, ...others] = [...all.querySelectorAll("[role=row]")].map(cellsOf);
  const far = others.map((cells) =>
    Math.max(0, ...cells.map(([left], k) => Math.abs(left - (first?.[k]?.[0] ?? left)))),
  );
  return { head: first ?? [], rows: others.length, off: Math.max(0, ...far) };
}
const linesOf = (table: Locator): Promise<Lines> =>
  table.evaluate((all) => (window as unknown as Hatch).lines(all));
/** Does something, and looks at every picture from then on, until a few have come that are the same. */
const offMeanwhile = (table: Locator, change: Partial<State>): Promise<number> =>
  table.evaluate(async (all, to) => {
    const { set, lines: now } = window as unknown as Hatch;
    let [most, before, still] = [0, "", 0];
    set(() => to);
    while (still < 5) {
      await new Promise((then) => {
        requestAnimationFrame(then);
      });
      const { off, head: columns } = now(all);
      most = Math.max(most, off);
      still = columns.join() === before ? still + 1 : 0;
      before = columns.join();
    }
    return most;
  }, change);
/** Both the browser and the engine round a column to a part of a pixel that nobody sees. */
const NOTHING = 0.1;
const topOf = (one: Locator): Promise<number> =>
  one.evaluate((element) => element.getBoundingClientRect().top);

for (const [name, size] of [
  ["a desk", DESK],
  ["a phone", PHONE],
] as const) {
  test(`all rows of a long table line up with its head on ${name}, wherever somebody scrolls`, async ({
    page,
  }) => {
    await open(page, size);
    const before = await linesOf(boats(page));
    expect(before.head).toHaveLength(6);
    for (const by of [900, 14_000, -3000, 30_000]) {
      await list(page).evaluate((view, far) => view.scrollBy(0, far), by);
      await onScreen(page);
      const { head: columns, rows, off } = await linesOf(boats(page));
      expect(rows).toBeGreaterThan(10);
      expect(rows).toBeLessThan(220);
      expect(off).toBeLessThan(NOTHING);
      // A wider word can have come in from below. But no column ever gets narrower.
      for (const [k, [, wide]] of columns.entries()) {
        expect(k === 0 || wide >= (before.head[k]?.[1] ?? 0) - NOTHING).toBe(true);
      }
    }
  });
}

test("the head stays where it is, and one sees nothing of the rows below it", async ({ page }) => {
  await open(page, DESK);
  const above = { x: 0, y: 0, width: 1180, height: 148 };
  const before = await photoOf(page, { clip: above });
  await list(page).evaluate((view) => view.scrollBy(0, 77));
  await quiet(page);
  expect(await topOf(row(page, "Blue Anchor"))).toBeLessThan(148);
  expect((await photoOf(page, { clip: above })).equals(before)).toBe(true);
});

test("all rows make room for a wider word at once, and none goes up or down", async ({ page }) => {
  await open(page, DESK);
  await list(page).evaluate((view) => view.scrollBy(0, 580));
  await quiet(page);
  const seen = row(page, "Blue Button 6");
  const [before, top] = [await linesOf(boats(page)), await topOf(seen)];
  // In no picture does one row have the new column and another one the old.
  const wider = await movedTo(page, 14, "Kingston upon Hull");
  expect(await offMeanwhile(boats(page), wider)).toBeLessThan(NOTHING);
  const after = await linesOf(boats(page));
  expect(after.head[1]?.[1]).toBeGreaterThan((before.head[1]?.[1] ?? 0) + 15);
  expect(await topOf(seen)).toBe(top);
  // Then the word goes, and the column is as narrow as before.
  expect(await offMeanwhile(boats(page), await movedTo(page, 14, "Cork"))).toBeLessThan(NOTHING);
  expect((await linesOf(boats(page))).head[1]).toEqual(before.head[1]);
});

test("a column gets wider when somebody scrolls to a wider word, stays like that, and nothing jumps", async ({
  page,
}) => {
  await open(page, DESK);
  const before = await linesOf(boats(page));
  await offMeanwhile(boats(page), await movedTo(page, 500, "Kingston upon Hull"));
  expect((await linesOf(boats(page))).head).toEqual(before.head);
  // Row by row. Each stands exactly where the way of the wheel has it.
  await list(page).evaluate((view) => view.scrollTo(0, 498 * 58));
  await onScreen(page);
  const [number, top] = await list(page).evaluate((view) => {
    const [one] = [...view.querySelectorAll("[role=row]")].filter(
      (each) => each.getBoundingClientRect().top >= view.getBoundingClientRect().top + 10,
    );
    return [Number(one?.getAttribute("aria-rowindex")), one?.getBoundingClientRect().top] as const;
  });
  // The first one that one sees as a whole is where it would be without any other width.
  const start = await topOf(list(page));
  expect(top).toBeCloseTo(start + 10 + (number - 2) * 58 - 498 * 58, 1);
  const wider = await linesOf(boats(page));
  expect(wider.head[1]?.[1]).toBeGreaterThan((before.head[1]?.[1] ?? 0) + 15);
  await list(page).evaluate((view) => view.scrollTo(0, 0));
  await onScreen(page);
  expect((await linesOf(boats(page))).head).toEqual(wider.head);
});

test("a table that is too wide for a phone goes to the side with its head, and the page stays", async ({
  page,
}) => {
  await open(page, PHONE);
  const view = boats(page).locator(":scope > .w");
  const [wide, room] = await view.evaluate(({ scrollWidth, clientWidth }) => [
    scrollWidth,
    clientWidth,
  ]);
  expect(wide).toBeGreaterThan(room ?? 0);
  const [before, title] = [await linesOf(boats(page)), page.getByRole("heading")];
  const at = await title.boundingBox();
  await view.evaluate((one) => one.scrollBy(120, 0));
  await quiet(page);
  const after = await linesOf(boats(page));
  expect(after.off).toBeLessThan(NOTHING);
  expect(after.head.map(([left]) => left)).toEqual(
    before.head.map(([left]) => expect.closeTo(left - 120, 1) as unknown),
  );
  expect(await title.boundingBox()).toEqual(at);
  // It still goes up and down as well, wherever it is.
  await list(page).evaluate((one) => one.scrollBy(0, 400));
  await onScreen(page);
  expect((await linesOf(boats(page))).off).toBeLessThan(NOTHING);
});

// Firefox sends one turn of the wheel after the other to the same box, until somebody moves the mouse. So each has its own page.
for (const [where, across, down] of [
  ["down in it", 0, 300],
  ["to the side when it's wider than its place", 200, 0],
] as const) {
  test(`a wheel over a table goes ${where}`, async ({ page }) => {
    await open(page, PHONE);
    await page.mouse.move(200, 500);
    await wheel(page, across, down);
    const view = across > 0 ? boats(page).locator(":scope > .w") : list(page);
    const far = (): Promise<number> =>
      view.evaluate(({ scrollLeft, scrollTop }) => scrollLeft + scrollTop);
    await expect.poll(far).toBeGreaterThan(50);
  });
}

test("a press on a head sorts the rows, and the head says which way", async ({ page }) => {
  await open(page, DESK);
  const sorted = boats(page).locator("[aria-sort]");
  await expect(sorted).toHaveAttribute("aria-sort", "ascending");
  await expect(sorted).toHaveText("Boat");
  const before = await linesOf(boats(page));
  await head(page, "Length").click();
  await expect(sorted).toHaveText("Length");
  await expect(sorted).toHaveAttribute("aria-sort", "ascending");
  await expect(boats(page).getByRole("row").nth(1)).toContainText("5.0 m");
  // The sign takes no room. So no head has got wider or narrower by it.
  const widths = (all: Lines): readonly number[] => all.head.slice(2).map(([, wide]) => wide);
  expect(widths(await linesOf(boats(page)))[1]).toBe(widths(before)[1]);
  await head(page, "Length").click();
  await expect(sorted).toHaveAttribute("aria-sort", "descending");
  await expect(boats(page).getByRole("row").nth(1)).toContainText("23.9 m");
});

test("somebody chooses a row with a press or with Enter, and it says so", async ({ page }) => {
  await open(page, DESK);
  const chosen = boats(page).locator("[aria-selected=true]");
  await expect(chosen).toHaveCount(0);
  await row(page, "Blue Anchor 3").click({ position: { x: 300, y: 20 } });
  await expect(chosen).toHaveCount(1);
  await expect(chosen).toContainText("Blue Anchor 3");
  await expect(page.getByRole("heading", { name: "Blue Anchor 3" })).toBeVisible();
  await focus(chosen);
  await page.keyboard.press("ArrowDown");
  await expect(row(page, "Blue Anchor 4")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(chosen).toContainText("Blue Anchor 4");
  await enter(chosen);
  await expect(chosen).toHaveCount(0);
});

test("a table is one stop for Tab, and the arrows go from row to row, also to one that isn't there yet", async ({
  page,
}) => {
  await open(page, DESK);
  await focus(head(page, "Here since"));
  await page.keyboard.press("Tab");
  await expect(row(page, "Blue Anchor")).toBeFocused();
  for (const key of ["ArrowDown", "ArrowDown", "ArrowUp"]) {
    await page.keyboard.press(key);
  }
  await expect(row(page, "Blue Anchor 2")).toBeFocused();
  await page.keyboard.press("End");
  const focused = boats(page).locator("[role=row]:focus");
  await expect(focused).toHaveAttribute("aria-rowindex", "1001");
  await page.keyboard.press("Home");
  await expect(focused).toHaveAttribute("aria-rowindex", "2");
});

test("whoever listens hears a table with its name, how many rows there are, its heads and its cells", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chrome says what it tells a screen reader");
  await open(page, DESK);
  await expect(boats(page)).toHaveAttribute("aria-rowcount", "1001");
  await expect(boats(page).getByRole("columnheader")).toHaveCount(6);
  const client = await page.context().newCDPSession(page);
  const { nodes } = await client.send("Accessibility.getFullAXTree");
  const known = new Map(nodes.map((node) => [node.nodeId, node]));
  /** From the outside in, and only what says something about itself. */
  const heardIn = (id: string): readonly string[] => {
    const { role, name, ignored = true, childIds = [] } = known.get(id) ?? {};
    const own = `${String(role?.value)} ${String(name?.value ?? "")}`.trim();
    const isSilent = ignored || /^(generic|StaticText|InlineTextBox|none)\b/.test(own);
    return [...(isSilent ? [] : [own]), ...childIds.flatMap(heardIn)];
  };
  const table = nodes.find(({ name, role }) => role?.value === "table" && name?.value === "Boats");
  const said = (...cells: readonly string[]) => ["row", ...cells.map((one) => `cell ${one}`)];
  expect(heardIn(table?.nodeId ?? "").slice(0, 27)).toEqual([
    ...["table Boats", "row"],
    ...["Boat", "Home port", "Berth", "Length", "Here since"].flatMap((one) => [
      `columnheader ${one}`,
      `button ${one}`,
    ]),
    "columnheader Paid",
    ...said("Blue Anchor", "Aarhus", "B 110", "5.1 m", "18 April", "Ask"),
    "button Ask",
    ...said("Blue Anchor 2", "Galway", "B 126", "18.5 m", "22 April", "Yes").slice(0, 6),
  ]);
});

test("columns that code adds are there at once in all rows, and what one sees stays", async ({
  page,
}) => {
  await open(page, PHONE);
  await page.getByRole("button", { name: "Night watch" }).click();
  const nights = page.getByRole("table", { name: "Watches" });
  await expect(nights.getByRole("columnheader")).toHaveCount(5);
  const view = nights.locator(":scope > .w");
  for (let count = 4; count < 12; count++) {
    await page.getByRole("button", { name: "One more night" }).click();
    await expect(nights.getByRole("columnheader")).toHaveCount(count + 2);
    expect((await linesOf(nights)).off).toBeLessThan(NOTHING);
  }
  // By now, it's far too wide. Somebody looks at the middle of it while one more comes.
  await view.evaluate((one) => one.scrollTo(200, 0));
  await quiet(page);
  const before = await linesOf(nights);
  expect(await offMeanwhile(nights, { nights: 12 })).toBeLessThan(NOTHING);
  const after = await linesOf(nights);
  expect(await view.evaluate(({ scrollLeft }) => scrollLeft)).toBe(200);
  expect(after.head.slice(0, 9)).toEqual(before.head.slice(0, 9));
  for (const count of [0, 1, 7]) {
    expect(await offMeanwhile(nights, { nights: count })).toBeLessThan(NOTHING);
    expect((await linesOf(nights)).head).toHaveLength(count + 2);
  }
});

test("on paper, all rows are there and line up, and after that the screen is as before", async ({
  page,
}) => {
  await open(page, DESK, "count=300");
  await list(page).evaluate((view) => view.scrollTo(0, 4000));
  await quiet(page);
  const [before, photo] = [await linesOf(boats(page)), await photoOf(page)];
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  const paper = await linesOf(boats(page));
  expect(paper.rows).toBe(300);
  expect(paper.off).toBeLessThan(NOTHING);
  // They stand below each other, and the last one is far below the end of the screen.
  expect(await topOf(boats(page).getByRole("row").last())).toBeGreaterThan(300 * 50);
  await page.emulateMedia({ media: null });
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await quiet(page);
  expect((await linesOf(boats(page))).off).toBeLessThan(NOTHING);
  expect((await linesOf(boats(page))).rows).toBeLessThan(220);
  expect(before.off).toBeLessThan(NOTHING);
  expect((await photoOf(page)).equals(photo)).toBe(true);
});

/** The two ways in which a browser writes a page in another language: in elements of its own, or in the place of our words. */
const TRANSLATORS = {
  "in elements of their own": (text: Text): void => {
    const other = document.createElement("font");
    other.textContent = `${text.data} oder etwas in der Art`;
    text.replaceWith(other);
  },
  "in the place of ours": (text: Text): void => {
    text.data = `${text.data} oder etwas in der Art`;
  },
};
for (const [how, write] of Object.entries(TRANSLATORS)) {
  test(`all rows go along when a translator writes longer words ${how}`, async ({ page }) => {
    await open(page, DESK);
    const before = await linesOf(boats(page));
    await boats(page).evaluate((table, code) => {
      const translate = new Function(`return ${code}`)() as (text: Text) => void;
      const rows = [...table.querySelectorAll("[role=row]")].slice(0, 12);
      for (const cell of rows.flatMap((one) => [...one.querySelectorAll("p,span,button")])) {
        const text = cell.firstChild;
        if (text instanceof Text) {
          translate(text);
        }
      }
    }, write.toString());
    await expect(page.locator("canvas")).toBeHidden();
    const after = await linesOf(boats(page));
    expect(after.off).toBeLessThan(NOTHING);
    expect(after.head[1]?.[1]).toBeGreaterThan((before.head[1]?.[1] ?? 0) + 60);
    // Then somebody scrolls on to what nobody has translated yet.
    await list(page).evaluate((view) => view.scrollBy(0, 9000));
    await onScreen(page);
    expect((await linesOf(boats(page))).off).toBeLessThan(NOTHING);
  });
}

for (const [name, size] of [
  ["a desk", DESK],
  ["a phone", PHONE],
] as const) {
  test(`all rows line up in letters twice as large on ${name}, also when they come while it's open`, async ({
    page,
  }) => {
    await open(page, size, "count=300");
    const before = await linesOf(boats(page));
    await setLetters(page, USUAL * 2);
    await expect
      .poll(async () => (await linesOf(boats(page))).head[2]?.[1] ?? 0)
      .toBeGreaterThan((before.head[2]?.[1] ?? 0) * 1.5);
    await quiet(page);
    expect((await linesOf(boats(page))).off).toBeLessThan(NOTHING);
    await list(page).evaluate((view) => view.scrollBy(0, 5000));
    await onScreen(page);
    expect((await linesOf(boats(page))).off).toBeLessThan(NOTHING);
  });
}
