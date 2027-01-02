// Whatever one sees from the side, one can press there, as from the front: arrows, sentences, and the small words at the corner
// of a box. One sees which page is in front of another one and which is behind it, what others have selected, and what somebody
// asks at a box.
import { expect, type Locator, type Page, test } from "playwright/test";
import { Board } from "./board";
import { countIn, now } from "./counts";
import { DESK, FACES, type Point, press } from "./die";
import { colorsAt, findColor, photoOf } from "./pictures";
import { isAbout } from "./several";
import { quiet } from "./waits";

test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

type Rect = Awaited<ReturnType<Board["where"]>>;
const middle = ({ x, y, wide, high }: Rect): Point => [x + wide / 2, y + high / 2];
const farFrom = (one: Point, two: Point): number => Math.hypot(one[0] - two[0], one[1] - two[1]);
/** How far two parts of the window are from each other. When they touch, that's zero. */
const between = (one: Rect, two: Rect): number =>
  Math.hypot(
    Math.max(0, one.x - two.x - two.wide, two.x - one.x - one.wide),
    Math.max(0, one.y - two.y - two.high, two.y - one.y - one.high),
  );
async function rectOf(part: Locator): Promise<Rect> {
  const { x = 0, y = 0, width = 0, height = 0 } = (await part.boundingBox()) ?? {};
  return { x, y, wide: width, high: height };
}
/** Looks from this face of the die, and says which side the board has now. */
async function look(board: Board, face: number): Promise<void> {
  await board.page.keyboard.press(String(face));
  await quiet(board.page);
  await expect(board.button("3D")).toHaveAttribute("aria-pressed", String(face !== 1));
}
/** The board itself around this point, without anything that lies over it. */
const around = (page: Page, [x, y]: Point): Promise<Buffer> =>
  photoOf(page, {
    clip: { x: Math.round(x) - 30, y: Math.round(y) - 14, width: 60, height: 28 },
    style: ".bar, .die, .corner, .tip, .say, .others { visibility: hidden !important }",
  });

const TEXT = `Home: screen, 390 x 844
  Head: 90 high
  List: rest
    Row: 90 high, only in filled, many
    Hint: 90 high, only in empty
Room: screen, 390 x 844
  Back: 60 high, only in signed in
  Next: 60 high, only in signed out

Home -> Room: opens
`;
const PLACES = { Home: [0, 0], Room: [640, 0] } as const;
/** So many pixels of the board are at least one of the window, or nobody could read the names on the edges. */
const near = async (board: Board): Promise<void> => {
  while ((await board.where("Home")).wide < 280) {
    await board.button("Nearer").click();
    await quiet(board.page);
  }
};

test("arrows and the small words for states do from each side what they do from the front", async ({
  page,
}) => {
  const board = await Board.with(page, TEXT, PLACES);
  const kept = await board.kept();
  await near(board);
  for (const face of FACES) {
    await look(board, face);
    const words = middle(await board.where("Home -> Room"));
    const state = middle(await board.where("Home.List: empty"));
    // What the mouse is over is lit. On a table, there are no words on the edges.
    for (const at of face === 4 ? [words] : [words, state]) {
      await page.mouse.move(at[0], at[1] + 70);
      const before = await around(page, at);
      await page.mouse.move(...at);
      await expect.poll(async () => (await around(page, at)).equals(before)).toBe(false);
    }
    await board.press(words);
    await expect(board.button("Name: opens"), `the arrow from ${face}`).toBeVisible();
    // Once more is nothing: whoever types does that from the front.
    await board.press(words);
    await expect(board.part("words")).toBeHidden();
    await page.keyboard.press("Escape");
    // The state of a page is beside its name, and that lies on the board.
    for (const [says, box] of [
      ["Room: signed out", "Room.Next"],
      ["Room: signed in", "Room.Back"],
    ] as const) {
      await board.press(middle(await board.where(says)));
      expect(await board.isShown(box), `${says} from ${face}`).toBe(true);
    }
    // That of a box stands on its edge. On a table it would be in the way, and a press there takes the box that one sees.
    await board.press(state);
    expect(await board.isShown("Home.List.Hint"), `from ${face}`).toBe(face !== 4);
    if (face === 4) {
      await expect(board.bar("Selected")).toBeVisible();
    } else {
      await board.press(middle(await board.where("Home.List: filled")));
      expect(await board.isShown("Home.List.Row")).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(board.button("3D")).toHaveAttribute("aria-pressed", "true");
  }
  expect(await board.kept()).toEqual(kept);
  expect(board.errors).toEqual([]);
});

test("a sentence can be selected from each side, alone and with others", async ({ page }) => {
  const [says, text] = ["1 Coming in", "Page: screen, 390 x 844\n  Head: 90 high\n"];
  const notes = [{ id: "one", says, at: [470, 300] as const }];
  const board = await Board.with(page, text, { Page: [0, 0] }, false, { notes });
  for (const face of FACES) {
    await look(board, face);
    const at = middle(await board.where('"one'));
    await board.press(at);
    await expect(board.button(`Name: ${says}`), `from ${face}`).toBeVisible();
    await board.press(at);
    await expect(board.part("words")).toBeHidden();
    await page.keyboard.down("Shift");
    await board.press(await board.spot("Page"));
    await page.keyboard.up("Shift");
    await isAbout(board, "a page and a sentence");
    await page.keyboard.press("Escape");
  }
  expect(board.errors).toEqual([]);
});

/** Half a page of boxes that are so thin that one sees their edges everywhere, and half a page of nothing. */
const thin = (name: string): string =>
  `  ${name}: rest, row\n${Array.from({ length: 12 }, (_, k) => `    L${k}: rest\n`).join("")}`;
const plain = (name: string): string => `  ${name}: rest\n`;
/**
 * From the left, whatever is higher moves to the right, and what is lower to the left. So there the first page covers the lines
 * of the middle one, and that one covers those of the last one. From the right and on a table, it's the other way.
 */
const DEEP = {
  2: `Base: row, 400 x 400
${thin("Full")}${plain("Free")}Near: 200 x 300, 300 in front of Base
Far: row, 400 x 300, 300 behind Base
${thin("Waves")}${plain("Sea")}`,
  3: `Base: row, 400 x 400
${plain("Free")}${thin("Full")}Near: 200 x 300, 300 in front of Base
Far: row, 400 x 300, 300 behind Base
${plain("Sea")}${thin("Waves")}`,
  4: `Base: 400 x 400
${plain("Free")}${thin("Full")}Near: 300 x 200, 450 in front of Base
Far: 300 x 400, 460 behind Base
${plain("Sea")}${thin("Waves")}`,
} as const;
const AROUND = {
  2: { Base: [0, 0], Near: [-240, -100], Far: [440, 150] },
  3: { Base: [0, 0], Near: [440, -100], Far: [-440, 150] },
  4: { Base: [0, 0], Near: [50, 440], Far: [50, -540] },
} as const;
/** Where on the board a sentence lies, so that one sees the page that is behind below it. */
const SAID = { 2: [470, 100], 3: [-120, 100], 4: [90, -115] } as const;
/** Where in a box there is nothing else: no name, and nothing of the shadow beside it. */
const SPOTS = { 2: [0.8, 0.7], 3: [0.2, 0.7], 4: [0.75, 0.6] } as const;
const isIn = ([x, y]: Point, rect: Rect): boolean =>
  x > rect.x && x < rect.x + rect.wide && y > rect.y && y < rect.y + rect.high;
/** Escape goes from a box to the one around it first. Until then, the bar can lie over what comes next. */
async function letGo(board: Board): Promise<void> {
  while (await board.bar("Selected").isVisible()) {
    await board.page.keyboard.press("Escape");
    await board.rest();
  }
}
/** The color of the board at this point, and how much of what is around it has the same one. */
async function colorAt(
  page: Page,
  [x, y]: Point,
): Promise<readonly [color: string, share: number]> {
  const clip = { x: Math.round(x) - 15, y: Math.round(y) - 8, width: 30, height: 16 };
  const picture = await photoOf(page, { clip });
  const [color = ""] = await colorsAt(page, picture, [[17, 9]]);
  const { count } = await findColor(page, picture, color);
  return [color, count / 30 / 16];
}
for (const face of FACES) {
  test(`one page floats in front of another one, and one sees the last one through the board, from ${face}`, async ({
    page,
  }) => {
    const notes = [{ id: "one", says: "Tide", at: SAID[face] }];
    const board = await Board.with(page, DEEP[face], AROUND[face], false, { notes });
    const kept = await board.kept();
    await look(board, face);
    const spots: Point[] = [];
    for (const name of ["Near", "Far.Waves", "Far.Sea"]) {
      spots.push(await board.spot(name, ...SPOTS[face]));
    }
    const [above, covered, beside] = spots as [Point, Point, Point];
    // There are lines below both, and one sees none of them.
    expect(isIn(above, await board.where("Base.Full"))).toBe(true);
    expect(isIn(covered, await board.where("Base.Free"))).toBe(true);
    const free = await colorAt(page, covered);
    expect([(await colorAt(page, above))[1], free[1]]).toEqual([1, 1]);
    // What is behind has the same color where nothing lies over it but the dots of the board.
    const [color, share] = await colorAt(page, beside);
    expect(color).toBe(free[0]);
    expect(share).toBeGreaterThan(0.9);
    // The words on the board lie over it.
    const said = middle(await board.where('"one'));
    expect(isIn(said, await board.where("Far.Sea"))).toBe(true);
    expect((await colorAt(page, said))[1]).toBeLessThan(0.8);
    // A press takes what one sees there.
    for (const [at, name] of [
      [above, "Near"],
      [covered, "Free"],
      [beside, "Sea"],
      [said, "Tide"],
    ] as const) {
      await board.press(at);
      await expect(board.button(`Name: ${name}`)).toBeVisible();
      await letGo(board);
    }
    expect(await board.kept()).toEqual(kept);
    expect(board.errors).toEqual([]);
  });
}

test("a page that floats hides what an arrow says below it, and a press takes what one sees there", async ({
  page,
}) => {
  const board = await Board.with(
    page,
    `Left: 300 x 400
  Go: button "Go"
Right: 300 x 400
Near: 260 x 300, 300 in front of Left

Left.Go -> Right: opens
`,
    { Left: [0, 0], Right: [700, 0], Near: [133, -340] },
  );
  // Only from the left, the page is in front of these words.
  for (const [face, isHidden] of [
    [1, false],
    [2, true],
    [3, false],
  ] as const) {
    await page.keyboard.press(String(face));
    await quiet(page);
    const words = middle(await board.where("Left.Go -> Right"));
    expect(isIn(words, await board.where("Near")), `from ${face}`).toBe(isHidden);
    const [, share] = await colorAt(page, words);
    expect(share === 1, `from ${face}, ${share} of it is plain`).toBe(isHidden);
    await board.press(words);
    await expect(board.button(isHidden ? "Name: Near" : "Name: opens")).toBeVisible();
    await letGo(board);
  }
  expect(board.errors).toEqual([]);
});

/** A page with a free box, and a button below that. */
const card = (name: string, turn: string, wide = 300): string =>
  `${name}: ${wide} x 400, turned ${turn}\n  Free: rest\n  Foot: 120 high, row\n    Go: button "Go"\n`;
/**
 * The higher edge of the first page is in front of the second one from here, which has lines everywhere. From the left, that's
 * its right edge. The third page shows its back.
 */
const askew = (side: "left" | "right"): string =>
  `${card("Map", `60 ${side}`, 500)}Base: 300 x 400\n${thin("Full")}${card("Back", `160 ${side}`)}`;
const ASKEW = { 2: askew("left"), 3: askew("right"), 4: askew("left") } as const;
const BESIDE = {
  2: { Map: [0, 0], Base: [520, 0], Back: [900, 0] },
  3: { Map: [0, 0], Base: [-320, 0], Back: [-700, 0] },
  4: { Map: [0, 0], Base: [225, -420], Back: [600, 0] },
} as const;
/** Where one sees something of the free box in front of those lines, in parts of all that one sees of that box. */
const HIGHER = { 2: [0.88, 0.5], 3: [0.12, 0.5], 4: [0.85, 0.3] } as const;
for (const face of FACES) {
  test(`a page that stands turned covers what is behind it, and a press takes what one sees there, from ${face}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const board = await Board.with(page, ASKEW[face], BESIDE[face]);
    const kept = await board.kept();
    await look(board, face);
    // Lines go on below it there, and one sees none of them.
    const higher = await board.spot("Map.Free", ...HIGHER[face]);
    expect(isIn(higher, await board.where("Base.Full"))).toBe(true);
    expect((await colorAt(page, higher))[1]).toBe(1);
    // By day, only the face of a button is as white as that. So one sees one of them, and it's where the board says.
    const picture = await photoOf(page, {
      style: ".bar, .die, .corner, .tip, .say, #inks { visibility: hidden !important }",
    });
    const [white, button] = [
      await findColor(page, picture, "#ffffff"),
      await board.where("Map.Foot.Go"),
    ];
    expect(white.count).toBeGreaterThan(200);
    expect(farFrom(middle(white), middle(button))).toBeLessThan(2.5);
    for (const way of ["wide", "high"] as const) {
      expect(button[way] - white[way], way).toBeGreaterThan(0);
      expect(button[way] - white[way], way).toBeLessThan(12);
    }
    // From behind, there is nothing on a page.
    const behind = middle(await board.where("Back"));
    expect((await colorAt(page, behind))[1]).toBe(1);
    for (const [at, name] of [
      [higher, "Name: Free"],
      [middle(button), "Words: Go"],
      [behind, "Name: Back"],
    ] as const) {
      await board.press(at);
      await expect(board.button(name)).toBeVisible();
      await letGo(board);
    }
    expect(await board.kept()).toEqual(kept);
    expect(board.errors).toEqual([]);
  });
}

test("a page that stands turned hides what an arrow says behind its higher edge, and only from there", async ({
  page,
}) => {
  const board = await Board.with(
    page,
    `Left: 300 x 400
  Go: button "Go"
Right: 300 x 400
Near: 400 x 300, turned 70 left

Left.Go -> Right: opens
`,
    { Left: [0, 0], Right: [700, 0], Near: [100, -340] },
  );
  for (const [face, isHidden] of [
    [1, false],
    [2, true],
    [3, false],
  ] as const) {
    await page.keyboard.press(String(face));
    await quiet(page);
    const words = middle(await board.where("Left.Go -> Right"));
    expect(isIn(words, await board.where("Near")), `from ${face}`).toBe(isHidden);
    const [, share] = await colorAt(page, words);
    expect(share === 1, `from ${face}, ${share} of it is plain`).toBe(isHidden);
    await board.press(words);
    await expect(board.button(isHidden ? "Name: Near" : "Name: opens")).toBeVisible();
    await letGo(board);
  }
  expect(board.errors).toEqual([]);
});

/** Whether somebody else's pointer is on this box. */
async function pointsAt(board: Board, path: string): Promise<boolean> {
  const [{ x, y, wide }, box] = [await rectOf(board.part("pointer")), await board.where(path)];
  return wide > 0 && isIn([x, y], box);
}
for (const [stands, turn] of [
  ["lies flat", ""],
  ["stands turned", ", turned 20 left"],
] as const) {
  test(`one sees from each side what somebody else has selected on a page that ${stands}, in their color and with their name`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 2562, height: 800 });
    const button = `Page: screen, 390 x 844${turn}\n  Head: 90 high\n  Foot: 90 high, row\n    Save: button "Save"\n`;
    const [ada, ben] = await Board.together(page, button);
    await ada.press(await ada.spot("Page.Foot.Save"));
    const tag = ben.part("tag");
    for (const face of FACES) {
      // The mouse is in his window then. So hers points at nothing, and her name stands at the box.
      await press(ben, face);
      await ben.quiet();
      await expect(tag).toHaveText("Ada");
      await expect(tag).toBeVisible();
      const color = await tag.evaluate((one) => {
        const pen = new OffscreenCanvas(1, 1).getContext("2d") as OffscreenCanvasRenderingContext2D;
        pen.fillStyle = getComputedStyle(one).getPropertyValue("--own");
        return pen.fillStyle;
      });
      const box = await ben.where("Page.Foot.Save");
      expect(between(await rectOf(tag), box), `from ${face}`).toBeLessThan(12);
      const picture = await photoOf(page, {
        style: ".corner, .others { visibility: hidden !important }",
      });
      const ring = await findColor(page, picture, color);
      // It goes around the box as one sees that from here, six pixels away from it.
      expect(farFrom(middle(ring), middle(box)), `from ${face}`).toBeLessThan(3);
      expect(ring.wide - box.wide, `from ${face}`).toBeGreaterThan(5);
      expect(ring.wide - box.wide, `from ${face}`).toBeLessThan(18);
      // What she points at is that also for him, although a button stands high above the board.
      await page.mouse.move(...(await ada.spot("Page.Foot.Save", 0.5, 0.6)));
      await expect.poll(() => pointsAt(ben, "Page.Foot.Save"), `from ${face}`).toBe(true);
    }
    // And when she looks from the side herself, he sees her on it from the front.
    await press(ben, "tip");
    await press(ada, 2);
    await ada.quiet();
    await page.mouse.move(...(await ada.spot("Page.Foot.Save")));
    await expect.poll(() => pointsAt(ben, "Page.Foot.Save")).toBe(true);
    expect([ada.errors, ben.errors]).toEqual([[], []]);
  });
}

const ASKED = `Page: screen, 390 x 844
  Head: 90 high
  Day: field "Which day?"
  Save: button "Save"
  Foot: rest
`;
const BOXES = ["Head", "Day", "Save"].map((name) => `Page.${name}`);
type Place = readonly [left: number, top: number, right: number, bottom: number];
test("an open question stands beside its box from each side, and goes along while the board turns", async ({
  page,
}) => {
  await countIn(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const asks = {
    id: "asked",
    says: "A weekday, or a date?",
    on: "Page.Day",
    by: "Eva",
    asks: true,
  };
  const board = await Board.with(page, ASKED, {}, false, { notes: [asks] });
  const question = page.locator(".bubble.asks");
  await expect(question).toBeVisible();
  // Each place on its way.
  await question.evaluate((bubble) => {
    const way: Place[] = [];
    Object.assign(window, { way });
    new MutationObserver(() => {
      const { left, top, right, bottom } = bubble.getBoundingClientRect();
      way.push([left, top, right, bottom]);
    }).observe(bubble, { attributes: true, attributeFilter: ["style"] });
  });
  for (const face of [2, 3, 4, 1]) {
    const { spots } = await now(page);
    await page.keyboard.press(String(face));
    await quiet(page);
    const way = await page.evaluate(() => (window as unknown as { way: Place[] }).way.splice(0));
    expect(way.length, `on the way to ${face}`).toBeGreaterThan(4);
    for (const [left, top, right, bottom] of way) {
      const least = Math.min(left, top, DESK.width - right, DESK.height - bottom);
      expect(least, `on the way to ${face}`).toBeGreaterThan(0);
    }
    // Once the board is there, it looks around a single time.
    expect((await now(page)).spots - spots, `at ${face}`).toBe(1);
    const [own, line] = [await rectOf(question), await rectOf(page.locator(".bubbles .line"))];
    const box = await board.where("Page.Day");
    expect(between(own, box), `from ${face}`).toBeLessThan(200);
    // A thin line goes from there to its box.
    expect(Math.max(between(own, line), between(box, line)), `from ${face}`).toBeLessThan(2);
    for (const name of BOXES) {
      expect(between(own, await board.where(name)), `${name} from ${face}`).toBeGreaterThan(0);
    }
  }
  expect(board.errors).toEqual([]);
});
