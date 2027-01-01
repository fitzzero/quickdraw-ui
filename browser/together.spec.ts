// Two people at one board, each in a window of their own. The line of each of them can break at any time.
import { expect, type Page, test } from "playwright/test";
import { Dice } from "#board/robot";
import { readText } from "#bones/text";
import { Board } from "./board";
import { anyHand, DRAWN, inAllStates, letGo, type Point } from "./hands";
import { expectSame } from "./pictures";
import { PATIENT } from "./waits";

test.use({
  ...{ contextOptions: { reducedMotion: "reduce" }, viewport: { width: 1600, height: 760 } },
});

/** What the page gives to the console: Ada's line, and Ben's. */
interface Seats {
  readonly seats: readonly {
    readonly turn: (isUp: boolean) => void;
    readonly let: (canDraw: boolean) => void;
    send: (sent: unknown) => Promise<unknown>;
  }[];
}
type Whose = 0 | 1;
const [ADA, BEN]: readonly [Whose, Whose] = [0, 1];
const turn = (page: Page, whose: Whose, isUp: boolean): Promise<void> =>
  page.evaluate(([k, up]) => (window as unknown as Seats).seats[k]?.turn(up), [
    whose,
    isUp,
  ] as const);
const letDraw = (page: Page, whose: Whose, canDraw: boolean): Promise<void> =>
  page.evaluate(([k, can]) => (window as unknown as Seats).seats[k]?.let(can), [
    whose,
    canDraw,
  ] as const);
/** The line breaks so many milliseconds after the next stroke has gone. */
const cutSoon = (page: Page, whose: Whose, after: number): Promise<void> =>
  page.evaluate(
    ([k, wait]) => {
      const seat = (window as unknown as Seats).seats[k];
      if (seat) {
        const { send } = Object.getPrototypeOf(seat) as typeof seat;
        seat.send = (sent) => {
          seat.send = send;
          setTimeout(() => seat.turn(false), wait);
          return send.call(seat, sent);
        };
      }
    },
    [whose, after] as const,
  );
const PAGE = `Page: screen, 390 x 844
  Card: 200 high
`;
const NO_LINE = "No connection. What you draw is kept here.";

test("two windows see each other's hand, and the box grow that the other one pulls", async ({
  page,
}) => {
  const [ada, ben] = await Board.together(page, PAGE);
  const pointer = ben.part("pointer");
  const [from, to] = [await ada.spot("Page", 0.1, 0.35), await ada.spot("Page", 0.8, 0.7)];
  // Only the left half of where the box is going to be, so the pointer isn't in the picture.
  const [left, top] = await ben.spot("Page", 0.05, 0.3);
  const [right, bottom] = await ben.spot("Page", 0.3, 0.8);
  const clip = { x: left, y: top, width: right - left, height: bottom - top };
  await ada.choose("Box");
  const picture = (): Promise<Buffer> => page.screenshot({ clip });
  const pictures = [await picture()];
  await ada.down(from);
  const steps = [0.5, 1].map(
    (part) => [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part] as const,
  );
  for (const at of steps) {
    await ada.move(from, at);
    const last = pictures.at(-1) as Buffer;
    await expect.poll(async () => (await picture()).equals(last)).toBe(false);
    await ben.quiet();
    pictures.push(await picture());
  }
  const [none, half, whole] = pictures;
  expect(half?.equals(none as Buffer)).toBe(false);
  expect(whole?.equals(half as Buffer)).toBe(false);
  expect(await ben.isShown("Page.Box")).toBe(false);
  await expect(pointer).toHaveText("Ada");
  // It points at the same spot of the page.
  const { x = 0, y = 0 } = (await pointer.boundingBox()) ?? {};
  const [hisX, hisY] = await ben.spot("Page", 0.8, 0.7);
  expect(Math.hypot(x - hisX, y - hisY)).toBeLessThan(4);
  await ada.up();
  await expect.poll(() => ben.isShown("Page.Box")).toBe(true);
  // When her mouse goes to the other window, her name stands at what she has selected.
  await page.mouse.move(1200, 700);
  await expect(pointer).toBeHidden();
  await expect(ben.part("tag")).toHaveText("Ada");
  await expect(ada.part("pointer")).toHaveText("Ben");
});

test("a finger only points somewhere while it's down", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  const [ada, ben] = await Board.together(page, PAGE, true);
  const [pointer, tag] = [ben.part("pointer"), ben.part("tag")];
  await ada.down(await ada.spot("Page.Card"));
  await expect(pointer).toBeVisible();
  await ada.up();
  // Her finger has selected the card, and that stays.
  await expect(pointer).toBeHidden();
  await expect(tag).toHaveText("Ada");
  await expect(tag).toBeVisible();
});

test("nobody can delete the box in which somebody types, and the board says who", async ({
  page,
}) => {
  const [ada, ben] = await Board.together(page, PAGE);
  await ada.press(await ada.spot("Page.Card"));
  await page.keyboard.press("Enter");
  await page.keyboard.type("Plant");
  await expect(ben.part("tag")).toHaveText("Ada is typing");
  await ben.press(await ben.spot("Page.Card"));
  await page.keyboard.press("Delete");
  await expect(ben.part("say")).toHaveText("Ada is typing in Card right now");
  expect(await ben.isShown("Page.Card")).toBe(true);
  // The page around it can't go either. But it can get another name, and her words still find their box.
  await ben.press(await ben.spot("Page", 0.5, 0.9));
  await page.keyboard.press("Enter");
  await ben.type("Home");
  await expect.poll(() => ada.isShown("Home.Card")).toBe(true);
  await ada.press(await ada.spot("Home", 0.5, 0.9));
  await expect.poll(() => ben.isShown("Home.Plant")).toBe(true);
  await expect(ben.part("tag")).toHaveText("Ada");
});

test("what a box could be goes along with what somebody else does to it", async ({ page }) => {
  // So wide that there is room for that in the small bar.
  await page.setViewportSize({ width: 2002, height: 760 });
  const [ada, ben] = await Board.together(page, PAGE);
  const [what, button] = [ada.button("What it is"), ada.button("Button")];
  await ada.press(await ada.spot("Page.Card"));
  await what.click();
  await expect(button).toBeVisible();
  // The page around it gets another name. Her press still finds the box.
  await ben.press(await ben.spot("Page", 0.5, 0.9));
  await page.keyboard.press("Enter");
  await ben.type("Home");
  await expect.poll(() => ada.isShown("Home.Card")).toBe(true);
  await button.click();
  // A button is only as high as its words. Ben has to have heard that, or he presses below it.
  await expect.poll(async () => (await ben.where("Home.Card")).high).toBeLessThan(100);
  await ben.press(await ben.spot("Home.Card"));
  await ben.button("What it is").click();
  await expect(ben.button("Button")).toHaveAttribute("aria-pressed", "true");
  // Whoever may only look has nothing to choose any more.
  await what.click();
  await expect(button).toBeVisible();
  await letDraw(page, ADA, false);
  await expect(ada.bar("Selected")).toBeHidden();
  await letDraw(page, ADA, true);
  // And neither does anybody when the box is gone.
  await what.click();
  await expect(button).toBeVisible();
  await ben.button("Delete").click();
  await expect(button).toBeHidden();
  await expect(ada.bar("Selected")).toBeHidden();
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

// On its way there, and on the way back of the answer.
for (const after of [5, 45]) {
  test(`the line breaks in the middle of a stroke, and it's there once: after ${after} ms`, async ({
    page,
  }) => {
    const [ada, ben] = await Board.together(page, PAGE);
    const drawInto = async (from: number, to: number, name: string): Promise<void> => {
      await ada.draw("Box", await ada.spot("Page", 0.1, from), await ada.spot("Page", 0.9, to));
      await ada.type(name);
    };
    await cutSoon(page, ADA, after);
    await drawInto(0.35, 0.5, "First");
    // It isn't there for others, but nobody has to wait for that.
    await drawInto(0.6, 0.75, "Second");
    await expect(ada.part("say")).toHaveText(NO_LINE);
    await expect(ada.part("say")).toHaveClass(/on/);
    await ben.draw("Box", await ben.spot("Page", 0.1, 0.85), await ben.spot("Page", 0.9, 0.95));
    await ben.type("His");
    expect(await ada.isShown("Page.His")).toBe(false);
    await turn(page, ADA, true);
    await expect(ada.part("say")).not.toHaveClass(/on/);
    const names = ["Page.First", "Page.Second", "Page.His"];
    for (const board of [ada, ben]) {
      for (const name of names) {
        await expect.poll(() => board.isShown(name), { message: name }).toBe(true);
      }
      for (const name of ["Page.Box", "Page.First 2", "Page.Second 2"]) {
        expect(await board.isShown(name), name).toBe(false);
      }
      expect(board.errors).toEqual([]);
    }
  });
}

test("whoever may only look stops in the middle of a stroke, and can draw again later", async ({
  page,
}) => {
  const [ada, ben] = await Board.together(page, PAGE);
  const [from, to] = [await ada.spot("Page", 0.1, 0.4), await ada.spot("Page", 0.9, 0.7)];
  await ada.choose("Box");
  await ada.down(from);
  await ada.move(from, to);
  await letDraw(page, ADA, false);
  await expect(ada.part("say")).toHaveText("You can only look at this board now.");
  await ada.up();
  // Of the tools, these two are left.
  expect(await ada.names("Tools")).toEqual(["Hand", "Select", "Try"]);
  const before = await ada.where("Page");
  // The same pull pushes the board now.
  await ada.pull(from, to);
  const after = await ada.where("Page");
  expect(Math.round(after.x - before.x)).toBe(Math.round(to[0] - from[0]));
  expect(await ada.isShown("Page.Box")).toBe(false);
  await letDraw(page, ADA, true);
  await ada.draw("Box", await ada.spot("Page", 0.1, 0.4), await ada.spot("Page", 0.9, 0.7));
  await expect.poll(() => ben.isShown("Page.Box")).toBe(true);
});

test("an empty board only tells those to draw who may, and nothing hides behind the app", async ({
  page,
}) => {
  const [ada, ben] = await Board.together(page);
  await letDraw(page, BEN, false);
  await expect(ada.part("hint")).toHaveText("Choose the page, and pull one here.");
  await expect(ben.part("hint")).toHaveText("Nothing here yet.");
  await ada.draw("Page", [200, 200], [400, 700]);
  await page.keyboard.press("Home");
  // The app's own head is 44 pixels high, and the name of a page stands above it.
  expect((await ada.where("Page")).y).toBeGreaterThan(44 + 24);
  const said = await ben.part("say").boundingBox();
  expect(said?.y).toBeGreaterThan(44);
});

test("40 random hands, two at one board, while their lines break", async ({ page }, info) => {
  test.slow();
  // Each window is 699 pixels wide, and the head of the app covers 44 of its height.
  await page.setViewportSize({ width: 1400, height: 660 });
  const boards = await Board.together(page, DRAWN);
  const dice = new Dice(13);
  for (let k = 1; k <= 40; k++) {
    const whose = dice.pick([ADA, BEN]);
    if (dice.next() < 0.15) {
      await turn(page, whose, dice.next() < 0.5);
    }
    const kind = await anyHand(
      boards[whose],
      dice,
      (): Point => [whose * 701 + dice.from(10, 690), dice.from(54, 580)],
    );
    expect(boards[ADA].errors, `hand ${k}, a ${kind}`).toEqual([]);
  }
  expect(await page.evaluate(() => innerWidth)).toBe(1400);
  for (const whose of [ADA, BEN]) {
    await turn(page, whose, true);
  }
  /** Each of them looks at states of their own, and the same can only be on both boards when there are none. */
  const showAll = async (): Promise<void> => {
    const changes = inAllStates((await boards[ADA].kept()).text);
    await page.evaluate((all) => {
      const { agent } = window as unknown as {
        agent: { page: string; at: number; send: (sent: unknown) => Promise<unknown> };
      };
      const id = `all ${agent.at}`;
      return all.length > 0 && agent.send({ id, page: agent.page, at: agent.at, changes: all });
    }, changes);
    for (const board of boards) {
      await letGo(board);
    }
  };
  const calm = async (whose: Whose): Promise<void> => {
    // Beside the bars, so this only takes the focus there.
    await boards[whose].press([whose * 701 + 680, 640]);
    for (let k = 0; k < 8; k++) {
      await page.keyboard.press("Escape");
    }
    // By then, one of them can have turned the board.
    await page.keyboard.press("1");
    await page.keyboard.press("Home");
    // With many pages, one only sees the arrows of the one that the mouse was on last.
    const [first] = readText((await boards[whose].kept()).text).tree.boxes;
    if (first) {
      await page.mouse.move(...(await boards[whose].spot(first.name)));
    }
  };
  const halfOf = (whose: Whose): Promise<Buffer> =>
    page.screenshot({
      clip: { x: whose * 701, y: 44, width: 699, height: 616 },
      style: ".bar, .corner, .say, .tip, .hint, .others, .bubbles, .talks { visibility: hidden }",
    });
  // Whatever has happened, both see the same board once everything has arrived. Each of them also sees what the
  // other one has selected, so first nobody has anything selected any more. How much somebody hasn't read yet is
  // another number for each of them.
  await expect(async () => {
    await showAll();
    await calm(ADA);
    await calm(BEN);
    await page.mouse.move(700, 1);
    // Letters get new pictures a moment after the last step of zooming.
    await Promise.all(boards.map((board) => board.quiet()));
    await expectSame(page, info, { html: await halfOf(ADA), engine: await halfOf(BEN) });
  }).toPass(PATIENT);
  expect(boards[ADA].errors).toEqual([]);
});

test("two names at boxes of nearly the same size stand beside each other", async ({ page }) => {
  const tall = `Hoard: screen, 390 x 844
  Dragon: 820 high
`;
  const [ada, ben] = await Board.together(page, tall);
  await ada.press(await ada.spot("Hoard.Dragon"));
  // Move the mouse out and place another person at the surrounding page, whose upper right corner is 12 px away.
  await page.mouse.move(1200, 700);
  await page.evaluate(() => {
    const { seats } = window as unknown as {
      seats: readonly { readonly handEars: ReadonlySet<(hand: object) => void> }[];
    };
    for (const heard of seats[1]?.handEars ?? []) {
      heard({
        by: { id: "cleo", name: "Cleo" },
        page: "cleo",
        box: "Hoard",
        does: "types",
      });
    }
  });
  const tags = ben.part("tag:not([hidden])");
  await expect(tags).toHaveCount(2);
  const [one, two] = await Promise.all([tags.nth(0).boundingBox(), tags.nth(1).boundingBox()]);
  expect(Boolean(one && two && one.width > 0 && two.width > 0)).toBe(true);
  if (one && two) {
    const overlaps =
      one.x < two.x + two.width &&
      one.x + one.width > two.x &&
      one.y < two.y + two.height &&
      one.y + one.height > two.y;
    expect(overlaps, `${JSON.stringify(one)} vs ${JSON.stringify(two)}`).toBe(false);
  }
  expect(ben.errors).toEqual([]);
});
