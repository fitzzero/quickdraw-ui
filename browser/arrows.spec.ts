// Arrows on the board: a hand pulls one out of a box, or draws it with its own tool, and says what it does.
import { readFileSync } from "node:fs";
import { type CDPSession, expect, type Page, test } from "playwright/test";
import { arrowName } from "#bones/address";
import { readText, writeText } from "#bones/text";
import { Board } from "./board";
import { colorsAt } from "./pictures";
import { nothingFor, PATIENT, quiet } from "./waits";

type Point = readonly [x: number, y: number];
/** Not larger than it has to be, because CI has no graphics card. */
const DESK = { width: 900, height: 620 };
const PHONE = { width: 390, height: 780 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

const page = (name: string): string => `${name}: screen, 390 x 844\n`;
const ONE = `${page("One")}  Save: button "Save"\n\n`;
const TWO = ONE + page("Two");
const HANDS = ["mouse", "finger"] as const;
/** Two pages beside each other, with a button in the first one, for this hand. */
async function twoPages(
  tab: Page,
  hand: (typeof HANDS)[number],
  browserName: string,
): Promise<Board> {
  test.skip(hand === "finger" && browserName !== "chromium", "Only Chrome lets a test do that");
  await tab.setViewportSize(hand === "finger" ? PHONE : DESK);
  return Board.with(tab, TWO, {}, hand === "finger");
}
/** For each of these parts of the window, whether an arrow or its words are in it, in their color or in the hand's. */
async function drawnIn(
  board: Board,
  parts: readonly (readonly Point[])[],
): Promise<readonly boolean[]> {
  const inks = await board
    .part("tools")
    .evaluate((bar) =>
      ["--arrows", "--hand"].map((name) => getComputedStyle(bar).getPropertyValue(name)),
    );
  await board.rest();
  const colors = await colorsAt(board.page, await board.page.screenshot(), parts.flat());
  const partsOf = (color: string): readonly number[] =>
    [1, 3, 5].map((from) => Number.parseInt(color.slice(from, from + 2), 16));
  // The thin letters of some browsers have no pixel that is all in this color.
  const isInk = (color: string): boolean =>
    inks.some((ink) => {
      const own = partsOf(ink);
      return partsOf(color).every((part, k) => Math.abs(part - (own[k] ?? 0)) < 40);
    });
  let at = 0;
  return parts.map(({ length }) => colors.slice(at, (at += length)).some(isInk));
}
/** Whether lines go through these points of the window. */
const linesAt = (board: Board, points: readonly Point[]): Promise<readonly boolean[]> =>
  drawnIn(
    board,
    points.map(([x, y]) =>
      [-1, 0, 1].flatMap((down) =>
        [-1, 0, 1].map((right): Point => [Math.floor(x) + right, Math.floor(y) + down]),
      ),
    ),
  );
const isDrawnAt = async (board: Board, at: Point): Promise<boolean> =>
  (await linesAt(board, [at])).includes(true);
/** Between two boxes beside each other, at the height of the first one, right behind it. */
async function behind(board: Board, first: string, second: string): Promise<Point> {
  const [one, two] = [await board.where(first), await board.where(second)];
  const right = one.x + one.wide;
  return [right + (two.x - right) * 0.2, one.y + one.high / 2];
}

test("an arrow that an agent has drawn shows at once, from the button to the dialog", async ({
  page: tab,
}) => {
  await tab.setViewportSize({ width: 1600, height: 760 });
  const [board] = await Board.together(tab, `${ONE}Confirm: dialog, 340 x 200\n`);
  const at = await behind(board, "One.Save", "Confirm");
  expect(await isDrawnAt(board, at)).toBe(false);
  // It comes over the line, as from anybody else.
  await tab.evaluate(() => {
    const { seats } = window as unknown as { seats: { send: (sent: unknown) => void }[] };
    const arrow = { from: "One.Save", to: "Confirm", does: "opens" };
    seats[1]?.send({ id: "agent-1", page: "agent", at: 0, changes: [{ do: "connect", arrow }] });
  });
  await expect.poll(() => isDrawnAt(board, at)).toBe(true);
  expect(await board.arrows()).toEqual(["Save -> Confirm: opens"]);
  // It ends at the edge of the dialog.
  const { x } = await board.where("Confirm");
  expect(await isDrawnAt(board, [x - 4, at[1]])).toBe(true);
  expect(await isDrawnAt(board, [x + 6, at[1]])).toBe(false);
  expect(board.errors).toEqual([]);
});

for (const hand of HANDS) {
  test(`an arrow out of the dot beside a button, with its words, is one undo: ${hand}`, async ({
    page: tab,
    browserName,
  }) => {
    const board = await twoPages(tab, hand, browserName);
    const before = await board.kept();
    await board.press(await board.spot("One.Save"));
    // On the empty board, nothing comes of it.
    const dot = await board.dot("One.Save");
    await board.pull(dot, [dot[0] + 10, 40]);
    expect(await board.kept()).toEqual(before);
    // Nor when somebody stops halfway.
    await board.down(dot);
    await board.move(dot, await board.spot("Two", 0.5, 0.3));
    await tab.keyboard.press("Escape");
    await board.up();
    expect(await board.kept()).toEqual(before);
    await board.pull(dot, await board.spot("Two", 0.5, 0.3));
    expect(await board.arrows()).toEqual(["Save -> Two"]);
    // The field is open already.
    await expect(tab.getByRole("textbox", { name: "What does it do?" })).toBeFocused();
    await board.type("opens");
    expect(await board.arrows()).toEqual(["Save -> Two: opens"]);
    expect(await isDrawnAt(board, await behind(board, "One.Save", "Two"))).toBe(true);
    await tab.keyboard.press("Control+z");
    expect(await board.kept()).toEqual(before);
    await tab.keyboard.press("Control+Shift+z");
    expect(await board.arrows()).toEqual(["Save -> Two: opens"]);
    // There is one already that goes there. So that one gets selected, and no second one comes.
    await board.press(await board.spot("One.Save"));
    await board.pull(dot, await board.spot("Two", 0.5, 0.6));
    await expect(board.button("Name: opens")).toBeVisible();
    expect(await board.arrows()).toEqual(["Save -> Two: opens"]);
    expect(board.errors).toEqual([]);
  });

  test(`with the tool for arrows, a pull from page to page is one, and so are two clicks: ${hand}`, async ({
    page: tab,
    browserName,
  }) => {
    const board = await twoPages(tab, hand, browserName);
    const before = await board.kept();
    const [one, two] = [await board.spot("One", 0.5, 0.6), await board.spot("Two", 0.1, 0.605)];
    await board.draw("Arrow", one, two);
    expect(await board.arrows()).toEqual(["One -> Two"]);
    // Without words it stays, too.
    await tab.keyboard.press("Enter");
    expect(await board.arrows()).toEqual(["One -> Two"]);
    await tab.keyboard.press("Control+z");
    expect(await board.kept()).toEqual(before);
    await board.choose("Arrow");
    await board.press(await board.spot("One.Save"));
    expect(await board.kept()).toEqual(before);
    await board.press(two);
    await board.type("opens");
    expect(await board.arrows()).toEqual(["Save -> Two: opens"]);
    await tab.keyboard.press("Control+z");
    // The tool for boxes never draws one. A line that goes right across a page cuts it, although it ends beside
    // another one.
    await board.draw(
      "Box",
      await board.spot("One", -0.02, 0.6),
      await board.spot("One", 1.05, 0.603),
    );
    const { text } = await board.kept();
    expect(text).not.toBe(before.text);
    expect(await board.arrows()).toEqual([]);
    expect(board.errors).toEqual([]);
  });

  test(`a press on an arrow selects it, and it turns around or goes away: ${hand}`, async ({
    page: tab,
    browserName,
  }) => {
    const board = await twoPages(tab, hand, browserName);
    await board.press(await board.spot("One.Save"));
    await board.pull(await board.dot("One.Save"), await board.spot("Two"));
    await board.type("opens");
    const drawn = await board.arrows();
    await board.press(await board.spot("Two", 0.5, 0.9));
    await expect(board.button("Name: opens")).toBeHidden();
    const at = await behind(board, "One.Save", "Two");
    await board.press(at);
    await expect(board.button("Name: opens")).toBeVisible();
    await board.button("Turn around").click();
    expect(await board.arrows()).toEqual(["Two -> Save: opens"]);
    await tab.keyboard.press("Control+z");
    expect(await board.arrows()).toEqual(drawn);
    await board.press(at);
    await board.button("Delete").click();
    expect(await board.arrows()).toEqual([]);
    expect(await isDrawnAt(board, at)).toBe(false);
    await tab.keyboard.press("Control+z");
    expect(await board.arrows()).toEqual(drawn);
    // The second press on the same one changes its words.
    await board.press(at);
    await board.press(at);
    await board.type("asks first");
    expect(await board.arrows()).toEqual(["Save -> Two: asks first"]);
    expect(board.errors).toEqual([]);
  });
}

/** A service is only as high as what is in it. So right below its end, a hand draws the next box in there. */
for (const hand of HANDS) {
  test(`right below a service, one draws its next box, or an arrow out of it: ${hand}`, async ({
    page: tab,
    browserName,
  }) => {
    test.skip(hand === "finger" && browserName !== "chromium", "Only Chrome lets a test do that");
    await tab.setViewportSize(hand === "finger" ? PHONE : DESK);
    const places = { Api: [0, 0], Db: [0, 300] } as const;
    const text = 'Api: service\n  "Read": text\n\nDb: database\n';
    const board = await Board.with(tab, text, places, hand === "finger");
    const before = await board.kept();
    const [api, db] = [await board.where("Api"), await board.where("Db")];
    const from: Point = [api.x + api.wide * 0.4, api.y + api.high + 6];
    await board.draw("Arrow", from, [from[0] + 2, db.y + db.high / 2]);
    expect(await board.arrows()).toEqual(["Api -> Db"]);
    await board.type("writes");
    expect(await board.arrows()).toEqual(["Api -> Db: writes"]);
    await tab.keyboard.press("Control+z");
    expect(await board.kept()).toEqual(before);
    await board.draw("Box", from, [from[0] + 90, from[1] + 50]);
    expect(await board.shape()).toMatch(/^Api: service\n {2}"Read": text\n {2}Box: /);
    expect(await board.arrows()).toEqual([]);
    expect(board.errors).toEqual([]);
  });
}

/** Where a line begins and where it ends: 0 is the left edge of that page, and 1 the right one. */
const LINES = [
  ["Arrow", ["One", 1.03], ["Two", 0.5], "One -> Two"],
  ["Arrow", ["One", 1.01], ["Two", -0.03], "One -> Two"],
  ["Arrow", ["Two", -0.02], ["One", 0.6], "Two -> One"],
  ["Arrow", ["One", 0.2], ["One", 0.9], "nothing"],
  ["Box", ["Two", -0.03], ["Two", 0.85], "a cut"],
  // And these go right across a page. Nobody hits both edges exactly.
  ["Box", ["One", 1.02], ["Two", 0.99], "a cut"],
  ["Box", ["One", -0.04], ["Two", 0.2], "a cut"],
  ["Box", ["Two", 1.2], ["Two", 1.6], "nothing"],
] as const;
test("a line may begin and end a bit beside a page, and what it becomes is up to the tool", async ({
  page: tab,
}) => {
  // So large that a line has room between the pages. Shorter than 48 pixels, nobody means one.
  await tab.setViewportSize({ width: 1240, height: 800 });
  const board = await Board.with(tab, TWO);
  const { text } = await board.kept();
  for (const [tool, [first, from], [second, to], is] of LINES) {
    await board.draw(
      ...[tool, await board.spot(first, from, 0.7), await board.spot(second, to, 0.702), 3],
    );
    const after = (await board.kept()).text;
    const [arrow = after === text ? "nothing" : "a cut"] = await board.arrows();
    expect(arrow, `${tool} from ${first} ${from} to ${second} ${to}`).toBe(is);
    await tab.keyboard.press("Escape");
    if (after !== text) {
      await tab.keyboard.press("Control+z");
    }
    expect((await board.kept()).text).toBe(text);
  }
  expect(board.errors).toEqual([]);
});

test("the keyboard draws an arrow, from box to box", async ({ page: tab }) => {
  const board = await Board.with(tab, TWO);
  const before = await board.kept();
  await board.press(await board.spot("One.Save"));
  await tab.keyboard.press(">");
  await tab.keyboard.press("ArrowRight");
  await tab.keyboard.press("Escape");
  expect(await board.kept()).toEqual(before);
  await tab.keyboard.press(">");
  await tab.keyboard.press("ArrowRight");
  await tab.keyboard.press("Enter");
  await board.type("opens");
  expect(await board.arrows()).toEqual(["Save -> Two: opens"]);
  // It's selected now, so the next keys are for the arrow.
  await tab.keyboard.press("Delete");
  expect(await board.kept()).toEqual(before);
  expect(board.errors).toEqual([]);
});

test("with many pages, one only sees the arrows of the page that one looks at", async ({
  page: tab,
}) => {
  const names = ["A", "B", "C", "D", "E", "F"];
  // In two rows: A, B and C, and below them D, E and F.
  const board = await Board.with(tab, `${names.map(page).join("\n")}\nA -> B\nE -> F\n`);
  const [upper, lower] = [await behind(board, "A", "B"), await behind(board, "E", "F")];
  const seen = async (): Promise<readonly boolean[]> => [
    await isDrawnAt(board, upper),
    await isDrawnAt(board, lower),
  ];
  await tab.mouse.move(...(await board.spot("A")));
  expect(await seen()).toEqual([true, false]);
  await tab.mouse.move(...(await board.spot("F")));
  expect(await seen()).toEqual([false, true]);
  // On the way from the page to its arrow, nothing goes away.
  await tab.mouse.move(...lower);
  expect(await seen()).toEqual([false, true]);
  await board.press(lower);
  // What is selected always shows, wherever the mouse is.
  await tab.mouse.move(...(await board.spot("A")));
  expect(await seen()).toEqual([true, true]);
  // And a page that is selected counts for more than the one below the mouse.
  await board.press(await board.spot("B"));
  await tab.mouse.move(...(await board.spot("F")));
  expect(await seen()).toEqual([true, false]);
});

test("arrows that an agent has just drawn show for a while, wherever they are", async ({
  page: tab,
}) => {
  await tab.setViewportSize({ width: 1600, height: 760 });
  const names = Array.from({ length: 12 }, (_, k) => `P${k + 1}`);
  const [board] = await Board.together(tab, names.map(page).join("\n"));
  // Nobody is at any of these. Without a mouse, one looks at the page in the middle of the window.
  const pairs = [
    ["P1", "P2"],
    ["P5", "P6"],
    ["P11", "P12"],
  ] as const;
  const points: Point[] = [];
  for (const [from, to] of pairs) {
    points.push(await behind(board, from, to));
  }
  const seen = (): Promise<readonly boolean[]> => linesAt(board, points);
  expect(await seen()).toEqual([false, false, false]);
  await tab.evaluate((all) => {
    const { agent } = window as unknown as {
      agent: { page: string; at: number; send: (sent: unknown) => Promise<unknown> };
    };
    const changes = all.map(([from, to]) => ({
      ...{ do: "connect", arrow: { from, to, does: "goes on" } },
    }));
    return agent.send({ id: "three", page: agent.page, at: agent.at, changes });
  }, pairs);
  await expect.poll(seen).toEqual([true, true, true]);
  // They go by themselves, and stay in the drawing.
  await expect.poll(seen, PATIENT).toEqual([false, false, false]);
  expect(await board.arrows()).toHaveLength(3);
  expect(board.errors).toEqual([]);
});

test("a back end says what each of its arrows does, and no words lie on others", async ({
  page: tab,
}) => {
  await tab.setViewportSize({ width: 1600, height: 900 });
  // That of the app, alone on a board.
  const { tree } = readText(readFileSync("src/board/app.txt", "utf8"));
  const isIn = (path: string): boolean => path.split(".")[0] === "Back end";
  const arrows = tree.arrows.filter(({ from, to }) => isIn(from) && isIn(to));
  const text = writeText({ boxes: tree.boxes.filter(({ name }) => isIn(name)), arrows });
  const board = await Board.with(tab, text);
  expect(arrows).toHaveLength(23);
  const places: Awaited<ReturnType<Board["where"]>>[] = [];
  for (const arrow of arrows) {
    places.push(await board.where(arrowName(arrow)));
  }
  const shared = places.flatMap((one, k) =>
    places.slice(0, k).filter(({ x, y, wide, high }) => {
      const isBeside = one.x >= x + wide || x >= one.x + one.wide;
      return !isBeside && one.y < y + high && y < one.y + one.high;
    }),
  );
  expect(shared).toEqual([]);
  // One really reads something there.
  const parts = places.map(({ x, y, wide, high }) =>
    Array.from({ length: Math.floor(wide) * Math.floor(high) }, (_, k): Point => {
      const down = Math.floor(k / Math.floor(wide));
      return [Math.ceil(x) + (k % Math.floor(wide)), Math.ceil(y) + down];
    }),
  );
  expect(await drawnIn(board, parts)).toEqual(places.map(() => true));
  expect(board.errors).toEqual([]);
});

/** 48 pages with 57 arrows: each to the next page, and some from its button to the one after that. */
function fullBoard(): string {
  const names = Array.from({ length: 48 }, (_, k) => `P${k}`);
  const next = names.slice(1).map((name, k) => `P${k} -> ${name}: goes on`);
  const far = names.slice(2, 12).map((name, k) => `P${k}.Go -> ${name}: opens`);
  const pages = names.map((name) => `${page(name)}  Go: button "Go"\n`);
  return `${pages.join("\n")}\n${[...next, ...far].join("\n")}\n`;
}
/** How often the way of an arrow was looked for since the last time. */
async function waysSince(chrome: CDPSession): Promise<number> {
  const { result } = await chrome.send("Profiler.takePreciseCoverage");
  return result
    .flatMap(({ functions }) => functions)
    .filter(({ functionName }) => functionName === "route")
    .reduce((sum, { ranges }) => sum + (ranges[0]?.count ?? 0), 0);
}
test("moving the view looks for no way again, and at rest nothing runs", async ({
  page: tab,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome tells how often a function was called");
  await tab.addInitScript(() => {
    const counts = { frames: 0 };
    Object.assign(window, { counts });
    const ask = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (then) => {
      counts.frames++;
      return ask(then);
    };
  });
  // Before the page comes, or it misses the calls of whatever Chrome has made faster since.
  const chrome = await tab.context().newCDPSession(tab);
  await chrome.send("Profiler.enable");
  await chrome.send("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  const board = await Board.with(tab, fullBoard());
  expect((await board.arrows()).length).toBe(57);
  await tab.mouse.move(450, 300);
  expect(await waysSince(chrome)).toBeGreaterThanOrEqual(57);
  for (let k = 0; k < 6; k++) {
    await tab.mouse.wheel(30, 20);
    await board.rest();
  }
  await tab.keyboard.down("Control");
  for (let k = 0; k < 3; k++) {
    await tab.mouse.wheel(0, -60);
    await board.rest();
  }
  await tab.keyboard.up("Control");
  expect(await waysSince(chrome)).toBe(0);
  await board.button("Whole board").click();
  const at = await board.spot("P20");
  await tab.mouse.move(...at);
  expect(await waysSince(chrome)).toBe(0);
  // While a hand carries a page, only the arrows around it get new ways, and not all of them in each picture.
  await board.down(at);
  await board.move(at, [at[0] + 20, at[1] + 10]);
  await board.rest();
  const around = await waysSince(chrome);
  expect(around).toBeGreaterThan(0);
  expect(around).toBeLessThan(57);
  await tab.keyboard.press("Escape");
  await board.up();
  await board.press(await board.spot("P0"));
  // Once a page has gone, they all do.
  await waysSince(chrome);
  await tab.keyboard.press("Delete");
  await board.rest();
  expect(await waysSince(chrome)).toBeGreaterThanOrEqual(55);
  const frames = (): Promise<number> =>
    tab.evaluate(() => (window as unknown as { counts: { frames: number } }).counts.frames);
  // Letters get sharp a moment after the last step of zooming.
  await quiet(tab);
  const before = await frames();
  await nothingFor(tab, 700);
  expect(await frames()).toBe(before);
  expect(board.errors).toEqual([]);
});

test("from afar, arrows are thinner, with smaller heads, and paler unless selected", async ({
  page: tab,
}) => {
  const names = ["S0", "S1", "S2", "S3", "S4", "S5"];
  const text = `${names.map((n) => `${n}: service\n  In: queue, 80 high\n`).join("\n")}\nS0 -> S1\n`;
  const places = {
    S0: [0, 0],
    S1: [700, 0],
    S2: [3000, 0],
    S3: [6000, 0],
    S4: [9000, 0],
    S5: [12_000, 0],
  } as const;
  const board = await Board.with(tab, text, places);

  const measureArrow = async (): Promise<{
    readonly peak: number;
    readonly shaftInk: number;
    readonly headInk: number;
    readonly serviceWide: number;
  }> => {
    await board.rest();
    const [s0, s1] = [await board.where("S0"), await board.where("S1")];
    const midX = Math.round(s0.x + s0.wide + (s1.x - (s0.x + s0.wide)) * 0.5);
    const midY = Math.round(s0.y + s0.high * 0.5);
    const tipX = Math.round(s1.x);
    const points: Point[] = [];
    for (let dy = -6; dy <= 6; dy++) {
      points.push([midX, midY + dy]);
    }
    const shaftCount = points.length;
    for (let dx = -10; dx <= -3; dx++) {
      for (let dy = -7; dy <= 7; dy++) {
        points.push([tipX + dx, midY + dy]);
      }
    }
    const groundPt: Point = [midX, Math.max(4, midY - 30)];
    const allColors = await colorsAt(tab, await tab.screenshot(), [groundPt, ...points]);
    const rgb = (hex: string): readonly [number, number, number] => [
      Number.parseInt(hex.slice(1, 3), 16),
      Number.parseInt(hex.slice(3, 5), 16),
      Number.parseInt(hex.slice(5, 7), 16),
    ];
    const [gr, gg, gb] = rgb(allColors[0] ?? "#000000");
    const diff = (hex: string): number => {
      const [r, g, b] = rgb(hex);
      return Math.abs(r - gr) + Math.abs(g - gg) + Math.abs(b - gb);
    };
    const shaft = allColors.slice(1, 1 + shaftCount).map(diff);
    const head = allColors.slice(1 + shaftCount).map(diff);
    return {
      peak: Math.max(...shaft),
      shaftInk: shaft.reduce((sum, d) => sum + d, 0),
      headInk: head.filter((d) => d > 25).length,
      serviceWide: s0.wide,
    };
  };

  // Zoom in so S0 and S1 both stand on screen at full close-up weight.
  await board.press([20, 20]);
  await tab.evaluate(() => {
    const { board: b } = window as unknown as { board: { look: (at: string) => void } };
    b.look("S0");
  });
  await board.button("Further away").click();
  await board.button("Further away").click();
  const near = await measureArrow();
  expect(near.serviceWide).toBeGreaterThan(120);

  // Now view the whole wide back end (~30px wide services).
  await board.button("Whole board").click();
  const far = await measureArrow();
  expect(far.serviceWide).toBeLessThan(45);
  expect(far.peak).toBeGreaterThan(15);
  expect(far.peak).toBeLessThan(near.peak * 0.8);
  expect(far.shaftInk).toBeLessThan(near.shaftInk * 0.55);
  expect(far.headInk).toBeLessThan(near.headInk * 0.5);

  // Selecting the arrow makes it strong again even from afar.
  const [s0, s1] = [await board.where("S0"), await board.where("S1")];
  await board.press([s0.x + s0.wide + (s1.x - (s0.x + s0.wide)) * 0.5, s0.y + s0.high * 0.5]);
  const selected = await measureArrow();
  expect(selected.peak).toBeGreaterThan(far.peak * 1.25);
  expect(board.errors).toEqual([]);
});
