// The editor of a layer: everything that a drawing says about what is selected, in one place. With a mouse, only with keys,
// and while somebody else draws.
import { expect, test } from "playwright/test";
import { Board } from "./board";
import { drawn, edit, field, layer, lineOf, named, option, PLACES, TEXT } from "./editor";
import { nothingFor } from "./waits";

const DESK = { width: 1280, height: 800 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

test("the same lines in the same order for every kind, and what doesn't fit one isn't there", async ({
  page,
}) => {
  const board = await edit(page, "Hoard.Coins.Crown.Sell");
  await expect(layer(board)).toHaveRole("form");
  await expect(layer(board)).toHaveAccessibleName("Everything about Sell");
  // Whoever listens hears a name for everything in there.
  const names = layer(board).evaluate((one) =>
    [...one.querySelectorAll<HTMLElement>("input, textarea, button:not(.pad *)")].flatMap((part) =>
      part.offsetHeight > 0 ? (part.getAttribute("aria-label") ?? "") : [],
    ),
  );
  expect(await names).toEqual([
    ...["Name", "Close", "Copy its address", "What it is: Button"],
    ...["What it says", "Only an example"],
    ...[
      "Wide",
      "Wide: as its words",
      "High",
      "High: as its words",
      "At most",
      "Lines",
      "Fills its room",
      "Somewhere else",
    ],
    ...["Many", "Takes the rest", "On top", "On", "Disabled"],
    ...["Make a part", "Only in this state", "Remark"],
    ...["Copy", "Paste", "One more", "Say something", "Delete", "More"],
  ]);
  const lines = (): Promise<readonly string[]> =>
    layer(board).evaluate((one) =>
      [...one.querySelectorAll<HTMLElement>(".fact")].flatMap((line) =>
        line.offsetHeight > 0 ? (line.firstElementChild?.textContent ?? "") : [],
      ),
    );
  const all = ["What it is", "Size", "Stands", "Part", "Only in", "Remark"];
  await board.press(await board.spot("Hoard.Dragon.Picture"));
  expect(await lines()).toEqual(all);
  await board.press(await board.spot("Hoard.Coins", 0.5, 0.8));
  expect(await lines()).toEqual(["What it is", "Its boxes", "States", ...all.slice(1)]);
  await board.press(await board.spot("Magic.Side"));
  // It shows a part already.
  expect(await lines()).toEqual(["Same as", ...all.filter((name) => name !== "Part")]);
  await named(board, "Go to Hoard.Bar").click();
  await expect(field(board, "Name")).toHaveValue("Bar");
  // A page has the screens that people draw for. It stands in nothing.
  await page.keyboard.press("Home");
  await board.press(await board.spot("Magic", 0.5, 0.7));
  expect(await lines()).toEqual(["What it is", "Its boxes", "States", "Size", "", "Remark"]);
  await expect(named(board, "Phone")).toHaveAttribute("aria-pressed", "true");
  await named(board, "Tablet").click();
  expect(await lineOf(board, "Magic")).toBe("Magic: screen, 820 x 1180");
  // While all of that is there, no small bar lies over the drawing.
  await expect(board.bar("Selected")).toBeHidden();
  expect(board.errors).toEqual([]);
});

test("what an arrow does, and what a sentence says, stand in the same panel", async ({ page }) => {
  const board = await Board.with(page, TEXT, PLACES, false, {
    notes: [{ id: "a", says: "A game", at: [0, -140] }],
  });
  await page.keyboard.press("e");
  const words = await board.where("Hoard.Buy all -> Magic");
  await board.press([words.x + words.wide / 2, words.y + words.high / 2]);
  await field(board, "What it does").fill("asks first");
  await page.keyboard.press("Enter");
  expect(await board.arrows()).toEqual(["Buy all -> Magic: asks first"]);
  await named(board, "Turn around").click();
  expect(await board.arrows()).toEqual(["Magic -> Buy all: asks first"]);
  const { x, y } = await board.where("Hoard");
  const zoom = (await board.where("Hoard")).wide / 390;
  await board.press([x + 20, y - 128 * zoom]);
  await expect(named(board, "Copy its address")).toBeHidden();
  await field(board, "What it says").fill("A game with a dragon");
  await page.keyboard.press("Enter");
  expect((await board.kept()).says).toEqual(["A game with a dragon"]);
  await named(board, "Delete").click();
  expect((await board.kept()).says).toEqual([]);
  await expect(layer(board)).toBeHidden();
  expect(board.errors).toEqual([]);
});

test("the board shows a choice before it's made, and each one is one step back", async ({
  page,
}) => {
  const board = await edit(page, "Hoard.Buy all");
  const before = await board.kept();
  const rect = await board.where("Hoard.Buy all");
  const steps: [does: () => Promise<void>, line: string][] = [
    [() => named(board, "Bottom right").click(), '"Buy all": button, bottom right'],
    [() => named(board, "Fills its room").click(), '"Buy all": button, bottom'],
    [() => named(board, "On").click(), '"Buy all": button, bottom, on'],
    [() => named(board, "Disabled").click(), '"Buy all": button, bottom, on, disabled'],
    [() => named(board, "Many").click(), '"Buy all": button, bottom, on, disabled, many'],
  ];
  const picture = (): Promise<Buffer> => drawn(page);
  await page.mouse.move(1100, 700);
  await board.rest();
  const empty = await picture();
  await named(board, "Bottom right").hover();
  await expect.poll(async () => (await picture()).equals(empty)).toBe(false);
  expect(await board.kept()).toEqual(before);
  await page.mouse.move(1100, 700);
  await expect.poll(async () => (await picture()).equals(empty)).toBe(true);
  // So do the lists.
  await named(board, "What it is: Button").click();
  await option(board, "Picture").hover();
  await expect.poll(async () => (await picture()).equals(empty)).toBe(false);
  await page.keyboard.press("Escape");
  await expect(board.part("popup")).toBeHidden();
  // Something else is below the mouse now, but it hasn't moved. So nobody wants to see what that would do.
  await expect.poll(async () => (await picture()).equals(empty)).toBe(true);
  expect(await board.kept()).toEqual(before);
  // Whoever has just pressed a button is still over it. What they have chosen stays, also when the mouse moves a bit.
  const many = named(board, "Many");
  await many.click();
  await board.rest();
  const chosen = await picture();
  expect(chosen.equals(empty)).toBe(false);
  const { x = 0, y = 0 } = (await many.boundingBox()) ?? {};
  await page.mouse.move(x + 6, y + 6, { steps: 3 });
  await nothingFor(page, 200);
  expect((await picture()).equals(chosen)).toBe(true);
  // Once it has been elsewhere, it shows again what a press would do.
  await page.mouse.move(1100, 700);
  await many.hover();
  await expect.poll(async () => (await picture()).equals(chosen)).toBe(false);
  await page.mouse.move(1100, 700);
  await page.keyboard.press("Control+z");
  for (const [does, line] of steps) {
    await does();
    expect((await lineOf(board, "Buy all")).split(", ").sort()).toEqual(line.split(", ").sort());
  }
  for (const [k] of steps.entries()) {
    await page.keyboard.press("Control+z");
    const line = steps.at(-2 - k)?.[1] ?? '"Buy all": button';
    expect((await lineOf(board, "Buy all")).split(", ").sort()).toEqual(line.split(", ").sort());
  }
  expect(await board.kept()).toEqual(before);
  expect(await board.where("Hoard.Buy all")).toEqual(rect);
  await named(board, "What it is: Button").click();
  await option(board, "Link").click();
  expect(await lineOf(board, "Buy all")).toBe('"Buy all": link');
  expect(board.errors).toEqual([]);
});

test("what one only looks at is gone once it's about something else, or once somebody else draws", async ({
  page,
}) => {
  const board = await edit(page, "Hoard.Dragon");
  const picture = (): Promise<Buffer> => drawn(page);
  const looks = async (): Promise<void> => {
    const before = await picture();
    await named(board, "Row").hover();
    await expect.poll(async () => (await picture()).equals(before)).toBe(false);
  };
  await page.mouse.move(1100, 700);
  await page.keyboard.press("Escape");
  await expect(field(board, "Name")).toHaveValue("Hoard");
  await board.rest();
  const around = await picture();
  await board.press(await board.spot("Hoard.Dragon", 0.5, 0.9));
  await looks();
  // The mouse still lies over that button, and now it's about the page.
  await page.keyboard.press("Escape");
  await expect(field(board, "Name")).toHaveValue("Hoard");
  await expect.poll(async () => (await picture()).equals(around)).toBe(true);
  // While one looks at something, somebody else draws on the same page. One sees that at once.
  await board.press(await board.spot("Hoard.Dragon", 0.5, 0.9));
  await looks();
  const { wide } = await board.where("Hoard");
  await page.evaluate(() => {
    const { wire } = window as unknown as {
      wire: { seat: (who: object) => { send: (sent: object) => Promise<unknown> } };
    };
    const { n } = JSON.parse(localStorage.getItem("quickdraw-board") ?? "{}") as { n: number };
    const changes = [{ do: "set", box: "Hoard.Coins", facts: { high: 260 }, not: ["rest"] }];
    return wire.seat({ id: "ben", name: "Ben" }).send({ id: "one", page: "ben", at: n, changes });
  });
  const high = async (): Promise<number> =>
    Math.round(((await board.where("Hoard.Coins")).high * 390) / wide);
  await expect.poll(high).toBe(260);
  expect(board.errors).toEqual([]);
});

test("a number is typed, goes up and down with keys, and follows a hand that pulls its letter", async ({
  page,
}) => {
  const board = await edit(page, "Hoard.Dragon");
  const [wide, high] = [field(board, "Wide"), field(board, "High")];
  await expect(high).toHaveValue("200");
  await high.fill("301");
  await page.keyboard.press("Enter");
  expect(await lineOf(board, "Dragon")).toBe("Dragon: 301 high");
  // Up and down by four, and with Shift by one. As long as one holds the key, it's one step.
  await high.focus();
  await page.keyboard.press("ArrowUp");
  expect(await lineOf(board, "Dragon")).toBe("Dragon: 305 high");
  await page.keyboard.press("Shift+ArrowDown");
  expect(await lineOf(board, "Dragon")).toBe("Dragon: 304 high");
  await page.keyboard.down("ArrowDown");
  await page.keyboard.down("ArrowDown");
  await page.keyboard.down("ArrowDown");
  await expect(high).toHaveValue("292");
  // The board shows it already.
  const zoom = (await board.where("Hoard")).wide / 390;
  await expect
    .poll(async () => Math.round((await board.where("Hoard.Dragon")).high / zoom))
    .toBe(292);
  expect(await lineOf(board, "Dragon")).toBe("Dragon: 304 high");
  await page.keyboard.up("ArrowDown");
  expect(await lineOf(board, "Dragon")).toBe("Dragon: 292 high");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  expect(await lineOf(board, "Dragon")).toBe("Dragon: 304 high");
  // The edge goes along with the hand.
  const letter = layer(board).getByTitle("High: pull to the side");
  const { x = 0, y = 0 } = (await letter.boundingBox()) ?? {};
  const low = await board.where("Hoard.Dragon");
  await board.pull([x + 4, y + 10], [x + 64, y + 14]);
  const now = await board.where("Hoard.Dragon");
  expect(Math.abs(now.high - low.high - 60)).toBeLessThan(4);
  await page.keyboard.press("Control+z");
  expect(await lineOf(board, "Dragon")).toBe("Dragon: 304 high");
  // What makes it so large is one press away.
  await named(board, "High: this number").click();
  await option(board, "takes the rest").click();
  expect(await lineOf(board, "Dragon")).toBe("Dragon: rest");
  await expect(named(board, "High: takes the rest")).toHaveText("takes the rest");
  // Something that isn't a number changes nothing.
  await wide.fill("wide");
  await page.keyboard.press("Enter");
  await expect(wide).toHaveValue("366");
  expect(board.errors).toEqual([]);
});

test("one finds every line with keys alone, and gets back to the board", async ({ page }) => {
  const board = await edit(page, "Hoard.Coins.Crown.Sell");
  const name = field(board, "Name");
  await page.keyboard.press("F2");
  await expect(name).toBeFocused();
  // Letters are only letters in here.
  await page.keyboard.type("Price vb");
  await board.expectTool("Select");
  await page.keyboard.press("Enter");
  await expect(board.part("board")).toBeFocused();
  expect(await lineOf(board, "Price vb")).toBe('Price vb: button "Sell"');
  // Escape leaves everything as it was.
  await page.keyboard.press("F2");
  await page.keyboard.type("Nothing");
  await page.keyboard.press("Escape");
  await expect(name).toHaveValue("Price vb");
  await expect(board.part("board")).toBeFocused();
  // Tab goes from line to line, and what one has typed counts.
  await page.keyboard.press("F2");
  await page.keyboard.type("Price");
  for (const next of ["Close", "Copy its address", "What it is: Button"]) {
    await page.keyboard.press("Tab");
    await expect(named(board, next)).toBeFocused();
  }
  expect(await lineOf(board, "Price")).toBe('Price: button "Sell"');
  await page.keyboard.press("Enter");
  await expect(option(board, "Button")).toBeFocused();
  await page.keyboard.press("f");
  await expect(option(board, "Field")).toBeFocused();
  await page.keyboard.press("Enter");
  expect(await lineOf(board, "Price")).toBe('Price: field "Sell"');
  await expect(named(board, "What it is: Field")).toBeFocused();
  // Whoever is quick types already while Tab is still down. What was in there is gone all the same.
  await page.keyboard.down("Tab");
  await page.keyboard.type("Buy");
  await page.keyboard.up("Tab");
  await expect(field(board, "What it says")).toBeFocused();
  await expect(field(board, "What it says")).toHaveValue("Buy");
  await page.keyboard.press("Tab");
  await expect(named(board, "Only an example")).toBeFocused();
  // Its size has four stops, and only a field has the two after them. The nine places are one, and the arrows go through them.
  for (let k = 0; k < 4; k++) {
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Tab");
  await expect(named(board, "Up to")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(field(board, "Lines")).toBeFocused();
  // Only a field has these as well: what somebody types there, and the texts for it.
  for (const next of ["What somebody types there: anything", "Add a label", "Add a mistake"]) {
    await page.keyboard.press("Tab");
    await expect(named(board, next)).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(named(board, "Middle left")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(named(board, "Top left")).toBeFocused();
  await page.keyboard.press("Enter");
  expect(await lineOf(board, "Price")).toBe('Price: field "Buy", top');
  await page.keyboard.press("Escape");
  await expect(board.part("board")).toBeFocused();
  // Enter still types on the board itself.
  await page.keyboard.press("Enter");
  await expect(board.part("board > textarea")).toHaveValue("Buy");
  await page.keyboard.press("Escape");
  // In there, the same keys go to the name and close it, but not where somebody types.
  await page.keyboard.press("F2");
  await page.keyboard.press("Tab");
  await expect(named(board, "Close")).toBeFocused();
  await page.keyboard.press("F2");
  await expect(name).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("e");
  await expect(layer(board)).toBeHidden();
  await expect(board.part("board")).toBeFocused();
  expect(board.errors).toEqual([]);
});

test("a name that is taken gets a number, and one hears that", async ({ page }) => {
  const board = await edit(page, "Hoard.Dragon");
  await field(board, "Name").fill("Coins");
  await page.keyboard.press("Enter");
  await expect(field(board, "Name")).toHaveValue("Coins 2");
  await expect(board.part("say")).toHaveText(
    'There is a "Coins" already, so this one is "Coins 2".',
  );
  // One without any letter leaves it as it is.
  await field(board, "Name").fill("  ");
  await page.keyboard.press("Enter");
  await expect(field(board, "Name")).toHaveValue("Coins 2");
  await named(board, "Copy its address").click();
  await expect(board.part("say")).toHaveText("Copied.");
  expect(board.errors).toEqual([]);
});

test("what it says can be only an example, and then its name isn't made of that", async ({
  page,
}) => {
  const board = await edit(page, "Hoard.Coins.Crown.Sell");
  const example = named(board, "Only an example");
  await expect(example).toHaveAttribute("aria-pressed", "false");
  await example.click();
  await expect(example).toHaveAttribute("aria-pressed", "true");
  expect(await lineOf(board, "Button")).toBe('Button: button "Sell", example');
  await expect(field(board, "Name")).toHaveValue("Button");
  // It can say something else, and that's an example again.
  await expect(field(board, "What it says")).toHaveValue("Sell");
  await field(board, "What it says").fill("Sell for 40");
  await page.keyboard.press("Enter");
  expect(await lineOf(board, "Button")).toBe('Button: button "Sell for 40", example');
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  expect(await lineOf(board, "Sell")).toBe('"Sell": button');
  await expect(example).toHaveAttribute("aria-pressed", "false");
  // What says nothing yet gets its words from the app anyway.
  await field(board, "What it says").fill("");
  await page.keyboard.press("Enter");
  await expect(example).toHaveAttribute("aria-disabled", "true");
  expect(board.errors).toEqual([]);
});

test("when it's there, and what it says to whoever builds it", async ({ page }) => {
  const board = await edit(page, "Hoard.Coins.Crown.Sell");
  await field(board, "Remark").fill("Never the last one");
  await page.keyboard.press("Enter");
  expect((await board.kept()).says).toEqual(["Never the last one"]);
  await expect(board.part("remarks")).toHaveCount(1);
  // One reads it in the editor, so nothing opens beside the box.
  await expect(board.part("bubble")).toBeHidden();
  await field(board, "Remark").fill("");
  await page.keyboard.press("Enter");
  expect((await board.kept()).says).toEqual([]);
  // Whoever says that sees that state from then on. Otherwise the box would be gone.
  const only = layer(board).getByRole("combobox", { name: "Only in this state" });
  await expect(named(board, "Always there")).toBeHidden();
  await only.fill(" Rich.");
  await page.keyboard.press("Enter");
  expect(await lineOf(board, "Sell")).toBe('"Sell": button, only in rich');
  await expect(only).toHaveValue("rich");
  expect(await board.isShown("Hoard.Coins.Crown.Sell")).toBe(true);
  await page.keyboard.press("Control+z");
  expect(await lineOf(board, "Sell")).toBe('"Sell": button');
  await page.keyboard.press("Control+Shift+z");
  await named(board, "Always there").click();
  expect(await lineOf(board, "Sell")).toBe('"Sell": button');
  await expect(only).toHaveValue("");
  expect(board.errors).toEqual([]);
});

test("a box says what it can look like, one sees each of these, and makes another one", async ({
  page,
}) => {
  const board = await edit(page, "Hoard.Coins");
  const states = layer(board).getByRole("group", { name: "States" }).getByRole("button");
  await expect(states).toHaveCount(0);
  await field(board, "New state").fill("Empty");
  await page.keyboard.press("Enter");
  // What was in there is only there when it's filled, and one looks at the new state.
  await expect(states).toHaveText(["filled", "empty"]);
  await expect(named(board, "empty")).toHaveAttribute("aria-pressed", "true");
  await expect(field(board, "New state")).toHaveValue("");
  expect(await lineOf(board, "Crown")).toMatch(/only in filled$/);
  expect(await board.isShown("Hoard.Coins.Crown")).toBe(false);
  // A mouse that only goes over the other one shows that, and nothing comes of it.
  const picture = (): Promise<Buffer> => drawn(page);
  await page.mouse.move(1100, 700);
  await board.rest();
  const empty = await picture();
  await named(board, "filled").hover();
  await expect.poll(async () => (await picture()).equals(empty)).toBe(false);
  // What one sees first can still be on its way.
  await board.quiet();
  const seen = await picture();
  await expect(named(board, "empty")).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(1100, 700);
  await expect.poll(async () => (await picture()).equals(empty)).toBe(true);
  // A press stays with that. What it looks like then is what one has seen before.
  await named(board, "filled").click();
  expect(await board.isShown("Hoard.Coins.Crown")).toBe(true);
  await expect.poll(async () => (await picture()).equals(seen)).toBe(true);
  // While somebody looks at a state, everything else that they only think about shows that one, too.
  await named(board, "Row").hover();
  await board.rest();
  expect((await picture()).equals(empty)).toBe(false);
  await named(board, "Column").hover();
  await expect.poll(async () => (await picture()).equals(seen)).toBe(true);
  expect(board.errors).toEqual([]);
});

test("while somebody else changes it, one goes on typing, and when it's gone, so is the editor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 2562, height: 800 });
  const [ada, ben] = await Board.together(page, TEXT);
  await ada.press(await ada.spot("Hoard.Dragon", 0.5, 0.9));
  await page.keyboard.press("e");
  await expect(layer(ada)).toBeVisible();
  await field(ada, "Remark").click();
  await page.keyboard.type("As large as ");
  const send = (change: object): Promise<void> =>
    page.evaluate((one) => {
      const { seats } = window as unknown as {
        seats: { page: string; at: number; send: (sent: object) => Promise<unknown> }[];
      };
      const [, his] = seats;
      void his?.send({
        id: `ben ${JSON.stringify(one)}`,
        page: his.page,
        at: his.at,
        changes: [one],
      });
    }, change);
  await send({ do: "set", box: "Hoard.Dragon", facts: { high: 260 } });
  await expect(field(ada, "High")).toHaveValue("260");
  await send({ do: "rename", box: "Hoard.Dragon", name: "Goldtooth" });
  await expect(field(ada, "Name")).toHaveValue("Goldtooth");
  await expect(field(ada, "Remark")).toHaveValue("As large as ");
  await page.keyboard.type("it can be");
  await page.keyboard.press("Enter");
  await expect(ben.part("remarks")).toHaveAccessibleName("Ada at Goldtooth");
  await send({ do: "remove", box: "Hoard.Goldtooth" });
  await expect(layer(ada)).toBeHidden();
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

test("holding an arrow in a size field while moving over the board throws nothing, and the ring follows a renamed preview", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  const board = await edit(page, "Hoard.Dragon.Picture");
  const high = field(board, "High");
  await high.focus();
  await page.keyboard.down("ArrowUp");
  const over = await board.spot("Hoard.Dragon", 0.5, 0.85);
  await page.mouse.move(over[0], over[1], { steps: 4 });
  await page.mouse.move(over[0] + 40, over[1] + 20, { steps: 4 });
  await page.keyboard.up("ArrowUp");
  await expect(high).toHaveValue("104");

  // Picture's name came from its kind; previewing Button renames it to Button and keeps the selection ring around it.
  const zoom = (await board.where("Hoard")).wide / 390;
  await named(board, "What it is: Picture").click();
  const choice = (await option(board, "Button").boundingBox()) as {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  await page.mouse.move(choice.x + choice.width / 2, choice.y + choice.height / 2, { steps: 3 });
  await expect
    .poll(async () => Math.round((await board.where("Hoard.Dragon.Picture")).high / zoom))
    .toBe(44);
  const previewed = await board.where("Hoard.Dragon.Picture");
  // Sample the ring 4 px above the previewed button's upper edge: it has the selection ink (#17181b), not the pale Dragon fill.
  const shot = await drawn(page);
  const ringPixel = await page.evaluate(
    async ([bytes, x, y]) => {
      const blob = new Blob([new Uint8Array(bytes)], { type: "image/png" });
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [bmp.width, bmp.height];
      const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
      ctx.drawImage(bmp, 0, 0);
      const by = bmp.width / window.innerWidth;
      const [r = 255, g = 255, b = 255] = ctx.getImageData(
        Math.round(x * by),
        Math.round(y * by),
        1,
        1,
      ).data;
      return Math.max(r, g, b);
    },
    [[...shot], previewed.x + 24, previewed.y - 2] as const,
  );
  expect(ringPixel).toBeLessThan(80);
  await page.keyboard.press("Escape");
  expect(board.errors).toEqual([]);
});
