// The ink that everything is drawn in. One chooses it in the menu of a board, and only other people have a color.
import { expect, type FrameLocator, type Locator, type Page, test } from "playwright/test";
import type { Ink } from "#skin/ink";
import { ink, type InkName } from "#skin/inks";
import { Board } from "./board";
import { colorsAt, expectSame } from "./pictures";
import { enter, quiet } from "./waits";

test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: { width: 1280, height: 720 } });

const PAGE = `Page: screen, 390 x 600
  Day: field "Which day?"
  Save: button "Save"
`;
const dot = (within: Page | FrameLocator, name: InkName): Locator =>
  within.getByRole("group", { name: "Ink" }).getByRole("button", { name, exact: true });
const css = (color = 0): string => `#${(color >>> 8).toString(16).padStart(6, "0")}`;
const partsOf = (color: string): readonly number[] =>
  [1, 3, 5].map((from) => Number.parseInt(color.slice(from, from + 2), 16));
const sideOf = ({ day, night }: Ink, isDark = false): Ink["day"] => (isDark ? night : day);
const rgb = (color: number): string =>
  `rgb(${[24, 16, 8].map((by) => (color >>> by) & 255).join(", ")})`;
/** The color of the dot for an ink, as the menu shows it. */
const dotColor = (page: Page, name: InkName): Promise<string> =>
  dot(page, name).evaluate((one) => getComputedStyle(one, "::before").backgroundColor);
/** The colors of these spots of the window, as somebody sees them. */
const seenAt = async (page: Page, ...at: readonly (readonly [number, number])[]) =>
  colorsAt(
    page,
    await page.screenshot(),
    at.map(([x, y]) => [Math.floor(x), Math.floor(y)] as const),
  );

test("one press, and all of the board is in another ink, also the next time", async ({
  page,
}, info) => {
  const board = await Board.with(page, PAGE);
  const before = await board.kept();
  await board.press(await board.spot("Page.Save"));
  await expect(board.button("Words: Save")).toBeVisible();
  // The menu stays open, so one can try the next one.
  await board.button("Menu").click();
  const { x, y } = await board.where("Page.Save");
  // Beside the page, and in the button.
  const spots = [
    [60, 200],
    [x + 6, y + 20],
  ] as const;
  for (const isDark of [false, true]) {
    await page.emulateMedia({ colorScheme: isDark ? "dark" : "light" });
    for (const name of ["green", "bone", "violet"] as const) {
      await dot(page, name).click();
      await expect(dot(page, name)).toHaveAttribute("aria-pressed", "true");
      await board.rest();
      const { board: around, press } = sideOf(ink(name), isDark);
      const seen = await seenAt(page, ...spots);
      expect(seen, name).toEqual([css(around.fill), css(press.fill)]);
    }
  }
  // It's about how things look. So nothing is drawn or gone, and what was selected still is.
  expect(await board.kept()).toEqual(before);
  await expect(board.button("Words: Save")).toBeVisible();
  // Out of the menu, out of the button, and out of the page.
  for (let k = 0; k < 3; k++) {
    await page.keyboard.press("Escape");
  }
  await page.mouse.move(1, 1);
  await quiet(page);
  const drawn = await page.screenshot();
  await page.reload();
  await board.button("Menu").click();
  await expect(dot(page, "violet")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await page.mouse.move(1, 1);
  await quiet(page);
  await expectSame(page, info, { html: await page.screenshot(), engine: drawn });
  expect(board.errors).toEqual([]);
});

test("the app hears each time that it's another ink, and not when it's the same", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  const kept = (): Promise<string | null> =>
    page.evaluate(() => localStorage.getItem("quickdraw-ink"));
  expect(await kept()).toBeNull();
  await board.button("Menu").click();
  await expect(dot(page, "bone")).toHaveAttribute("aria-pressed", "true");
  await dot(page, "amber").click();
  expect(await kept()).toBe("amber");
  await page.evaluate(() => localStorage.setItem("quickdraw-ink", "nothing heard"));
  await dot(page, "amber").click();
  expect(await kept()).toBe("nothing heard");
  // The app can change it as well. Then the menu says so. And once the board is gone, nothing comes of that.
  const set = (name: InkName, isGone = false): Promise<void> =>
    page.evaluate(
      ([chosen, isOver]) => {
        const { board: own } = window as unknown as {
          board: { close: () => void; setInk: (one: Ink) => void };
        };
        if (isOver) {
          own.close();
        }
        own.setInk(chosen);
      },
      [ink(name), isGone] as const,
    );
  await set("green");
  await expect(dot(page, "green")).toHaveAttribute("aria-pressed", "true");
  await expect(dot(page, "amber")).toHaveAttribute("aria-pressed", "false");
  expect(await kept()).toBe("green");
  await set("blue", true);
  expect(await kept()).toBe("green");
  expect(board.errors).toEqual([]);
});

test("while the mouse stays over one of them, all of the board is in that ink already", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  const ground = async (): Promise<string> => (await seenAt(page, [60, 200]))[0] ?? "";
  const groundIn = (name: InkName): string => css(ink(name).day.board.fill);
  const heard = (): Promise<string | null> =>
    page.evaluate(() => localStorage.getItem("quickdraw-ink"));
  await board.button("Menu").click();
  // Every ink that the board has been in since then, as its own parts say it.
  await board.part("board").evaluate((one) => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const now = one.style.getPropertyValue("--ground").slice(0, 7);
      if (seen.at(-1) !== now) {
        seen.push(now);
      }
    }).observe(one, { attributes: true, attributeFilter: ["style"] });
  });
  for (const name of ["blue", "green"] as const) {
    await dot(page, name).hover();
    await expect.poll(ground).toBe(groundIn(name));
    // Nobody has chosen it yet, and the app hears nothing.
    await expect(dot(page, "bone")).toHaveAttribute("aria-pressed", "true");
    expect(await heard()).toBeNull();
  }
  await page.mouse.move(800, 200);
  await expect.poll(ground).toBe(groundIn("bone"));
  // On the way from one to the next, it doesn't go back in between.
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen).toEqual([groundIn("blue"), groundIn("green"), groundIn("bone")]);
  // The menu can also close below the mouse.
  await dot(page, "amber").hover();
  await expect.poll(ground).toBe(groundIn("amber"));
  await page.keyboard.press("Escape");
  await expect(page.getByRole("group", { name: "Ink" })).toBeHidden();
  await expect.poll(ground).toBe(groundIn("bone"));
  // What one sees is what one gets with a press, also once the mouse is gone.
  await board.button("Menu").click();
  await dot(page, "amber").hover();
  await expect.poll(ground).toBe(groundIn("amber"));
  await dot(page, "amber").click();
  await expect(dot(page, "amber")).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(800, 200);
  await board.rest();
  expect([await ground(), await heard()]).toEqual([groundIn("amber"), "amber"]);
  expect(board.errors).toEqual([]);
});

test("with keys one gets to each of them, and at night they have the colors of the night", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  const menu = board.button("Menu");
  await enter(menu);
  await expect(board.button("Copy for an agent")).toBeFocused();
  // They stand below the others, and the arrows go from one to the next.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Home");
  const names = ["bone", "violet", "blue", "amber", "green"] as const;
  await dot(page, "bone").focus();
  for (const name of names.slice(1)) {
    await page.keyboard.press("ArrowRight");
    await expect(dot(page, name)).toBeFocused();
  }
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(dot(page, "amber")).toHaveAttribute("aria-pressed", "true");
  await expect(dot(page, "bone")).toHaveAttribute("aria-pressed", "false");
  // Whoever has come with keys is still there, and the menu as well.
  await expect(dot(page, "amber")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(board.button("Copy for an agent")).toBeVisible();
  for (const side of ["day", "night"] as const) {
    await page.emulateMedia({ colorScheme: side === "night" ? "dark" : "light" });
    for (const name of names) {
      await expect.poll(() => dotColor(page, name)).toBe(rgb(ink(name)[side].board.hand));
    }
  }
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  expect(board.errors).toEqual([]);
});

test("an app with a switch says in which light one sees the board, whatever the device does", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await Board.with(page, PAGE);
  await page.goto("/board/index.html?light=night");
  const board = Board.on(page);
  await board.rest();
  await board.button("Menu").click();
  const turn = (light?: "day" | "night"): Promise<void> =>
    page.evaluate((to) => {
      const own = window as unknown as { board: { setLight: (light?: "day" | "night") => void } };
      own.board.setLight(to);
    }, light);
  /** The board itself, its bars with what is in them, and what a browser draws by itself. */
  const expectSide = async (side: "day" | "night", scheme: string): Promise<void> => {
    const { board: around, depths } = ink("bone")[side];
    await expect.poll(async () => (await seenAt(page, [60, 200]))[0]).toBe(css(around.fill));
    expect(await dotColor(page, "violet")).toBe(rgb(ink("violet")[side].board.hand));
    const [raised, own] = await board.part("tools").evaluate((bar) => {
      const { colorScheme } = getComputedStyle(bar);
      return [getComputedStyle(bar).getPropertyValue("--raised"), colorScheme];
    });
    expect(raised).toBe(`${css(depths[side === "night" ? 1 : 0])}ff`);
    expect(own).toBe(scheme);
  };
  await expectSide("night", "dark");
  // Somebody turns the switch while the board is open, and the menu stays open.
  await turn("day");
  await expectSide("day", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await quiet(page);
  await expectSide("day", "light");
  await turn("night");
  await expectSide("night", "dark");
  // And without one, it goes with the device again.
  await turn();
  await expectSide("night", "normal");
  await page.emulateMedia({ colorScheme: "light" });
  await expectSide("day", "normal");
  // Once the board is gone, nothing comes of it.
  await page.evaluate(() => (window as unknown as { board: { close: () => void } }).board.close());
  await turn("night");
  await expect(page.locator("#board > *")).toHaveCount(0);
  expect(board.errors).toEqual([]);
});

test("a thumb hits each of them, and an app that keeps none has nothing to choose", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize({ width: 360, height: 700 });
  const board = await Board.open(page, true);
  await board.button("Menu").click();
  const dots = page.getByRole("group", { name: "Ink" }).getByRole("button");
  await expect(dots).toHaveCount(5);
  for (const one of await dots.all()) {
    const { x = 0, width = 0, height = 0 } = (await one.boundingBox()) ?? {};
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    expect(x).toBeGreaterThanOrEqual(8);
    expect(x + width).toBeLessThanOrEqual(352);
  }
  await dot(page, "green").click();
  await expect(dot(page, "green")).toHaveAttribute("aria-pressed", "true");
  await page.goto("/board/index.html?new&mute");
  await board.button("Menu").click();
  await expect(board.button("Copy for an agent")).toBeVisible();
  await expect(page.getByRole("group", { name: "Ink" })).toHaveCount(0);
  expect(board.errors).toEqual([]);
});

test("each of two people has an ink, and nobody else's color looks like that", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 760 });
  const [ada, ben] = await Board.together(page, PAGE);
  const own = (locator: Locator, name: string): Promise<string> =>
    locator.evaluate((one, what) => getComputedStyle(one).getPropertyValue(what), name);
  const [bens, adas] = [ada.button("Follow Ben"), ben.button("Follow Ada")];
  const before = [await own(bens, "--own"), await own(adas, "--own")];
  const others = page.frameLocator("iframe[title=Ben]");
  // Ada is nearly blue for him. So once that's what he draws in, she gets another color.
  await ben.button("Menu").click();
  await dot(others, "blue").click();
  await expect
    .poll(() => own(ben.part("tools"), "--hand"))
    .toBe(`${css(ink("blue").day.board.hand)}ff`);
  const after = await own(adas, "--own");
  expect(after).not.toBe(before[1]);
  expect(after).toMatch(/^#[0-9a-f]{6}ff$/);
  // For herself, nothing is another one, nor is he.
  expect(await own(ada.part("tools"), "--hand")).toBe(`${css(ink("bone").day.board.hand)}ff`);
  expect(await own(bens, "--own")).toBe(before[0]);
  // And she keeps the new one while he goes back.
  await dot(others, "bone").click();
  await expect
    .poll(() => own(ben.part("tools"), "--hand"))
    .toBe(`${css(ink("bone").day.board.hand)}ff`);
  expect(await own(adas, "--own")).toBe(after);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

test("in the lab, a page is in it, whoever draws the page", async ({ page }, info) => {
  await page.setViewportSize({ width: 1700, height: 1100 });
  for (const [name, says] of [
    ["amber", "Amber"],
    ["violet", "Violet"],
  ] as const) {
    await page.goto(`/#chats/Chats?on=phone&skin=${says}`);
    // Without its round corners, because behind those one sees whatever is around it.
    const picture = async (frame: Locator): Promise<Buffer> => {
      const { x = 0, y = 0, width = 0, height = 0 } = (await frame.boundingBox()) ?? {};
      const clip = { x: x + 8, y: y + 8, width: width - 16, height: height - 16 };
      return page.screenshot({ clip });
    };
    const look = page.getByRole("figure", { name: "empty", exact: true });
    await expect(look.getByText("No chats yet.")).toBeVisible();
    const html = await picture(look.locator(".frame"));
    await page.getByRole("link", { name: "empty", exact: true }).click();
    await expect(page.locator("canvas:visible")).toHaveCount(1);
    const frame = page.locator(".alone .frame");
    await expectSame(page, info, { html, engine: await picture(frame) });
    const { x = 0, y = 0 } = (await frame.boundingBox()) ?? {};
    // In the page, and around it.
    const seen = await seenAt(page, [x + 5, y + 200], [x - 60, y + 200]);
    expect(seen, name).toEqual([css(ink(name).day.depths[0]), css(ink(name).day.board.fill)]);
  }
});

test("the dots near a hand are brighter while it draws, and as before once it lets go", async ({
  page,
}) => {
  const board = await Board.open(page);
  // The hand pulls to the right and down. So right below it there is nothing but dots.
  const [from, to] = [
    [200, 160],
    [420, 380],
  ] as const;
  const [ground = [0]] = (await seenAt(page, to)).map(partsOf);
  /** How bright the dot is that stands so far to the right of the hand, and a bit below. */
  const seen = async (): Promise<readonly number[]> => {
    await board.rest();
    const picture = await page.screenshot();
    const all: number[] = [];
    for (const right of [4, 54, 104, 164]) {
      const spots = Array.from({ length: 26 * 26 }, (_, k) => {
        return [to[0] + right + (k % 26), to[1] + 6 + Math.floor(k / 26)] as const;
      });
      const parts = (await colorsAt(page, picture, spots)).map(partsOf);
      all.push(Math.max(...parts.map((one) => Math.abs((one[0] ?? 0) - (ground[0] ?? 0)))));
    }
    return all;
  };
  await page.mouse.move(...to);
  const before = await seen();
  // A tool alone draws nothing yet.
  await board.choose("Arrow");
  expect(await seen()).toEqual(before);
  await board.choose("Page");
  await board.down(from);
  await board.move(from, to);
  const drawing = await seen();
  const [near = 0, further = 0, far = 0, away] = drawing.map((one, k) => one - (before[k] ?? 0));
  expect(near).toBeGreaterThan(further);
  expect(further).toBeGreaterThan(far);
  expect(far).toBeGreaterThan(10);
  expect(away).toBe(0);
  await page.keyboard.press("Escape");
  await board.up();
  await board.choose("Select");
  expect(await seen()).toEqual(before);
  // Whoever only pushes the board draws nothing.
  await page.mouse.move(...to);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(to[0] + 40, to[1]);
  await page.mouse.move(...to);
  expect(await seen()).toEqual(before);
  await page.mouse.up({ button: "middle" });
  // And whoever draws with the keyboard has no hand there, also where a tool has just shown what a press would do.
  await board.draw("Page", [900, 160], [1100, 500]);
  await page.mouse.move(...to);
  await board.choose("Box");
  await board.choose("Select");
  const still = await seen();
  await page.keyboard.press(">");
  expect(await seen()).toEqual(still);
  expect(board.errors).toEqual([]);
});

test("paper has the same ink by day, whatever the light is, on plain white and without dots", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const board = await Board.with(page, PAGE);
  await board.button("Menu").click();
  await dot(page, "violet").click();
  // Somebody can print while a hand draws. That one isn't on the paper either.
  await board.choose("Page");
  await board.down([200, 160]);
  await board.move([200, 160], [420, 380]);
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  const colors = await page.locator("#board .paper").evaluate((paper: HTMLCanvasElement) => {
    const { width, height } = paper;
    const data = paper.getContext("2d")?.getImageData(0, 0, width, height).data ?? [];
    const count: Record<string, number> = {};
    for (let at = 0; at < data.length; at += 4) {
      const color = [0, 1, 2].map((k) => (data[at + k] ?? 0).toString(16).padStart(2, "0"));
      count[`#${color.join("")}`] = (count[`#${color.join("")}`] ?? 0) + 1;
    }
    /** Left of the page, as far as its edge goes. */
    const beside = new Set<string>();
    for (let y = 0; y < height; y++) {
      const at = (y * width + 40) * 4;
      beside.add([data[at], data[at + 1], data[at + 2]].join());
    }
    return { count, beside: [...beside] };
  });
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  expect(colors.beside).toEqual(["255,255,255"]);
  const { day, night } = ink("violet");
  const most = Object.entries(colors.count).sort(([, one], [, other]) => other - one);
  const seen = most.slice(0, 8).map(([color]) => color);
  expect(seen).toEqual(expect.arrayContaining(["#ffffff", css(day.press.fill)]));
  for (const never of [day.board.fill, day.board.dots, night.depths[0], night.press.fill]) {
    expect(colors.count[css(never)] ?? 0, css(never)).toBeLessThan(20);
  }
  await page.keyboard.press("Escape");
  await board.up();
  expect(board.errors).toEqual([]);
});
