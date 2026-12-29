// What people and agents say to each other beside the drawing, and what each thread points at there.
import { expect, test } from "playwright/test";
import {
  agentDoes,
  begin,
  errorsOf,
  far,
  field,
  HANDS,
  open,
  pins,
  press,
  signs,
  tell,
  threads,
  words,
} from "./talking";
import { PATIENT } from "./waits";

test.use({ contextOptions: { reducedMotion: "reduce" } });

for (const hand of HANDS) {
  test(`one points at boxes while one writes, and everybody sees their numbers: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const [ada, ben] = await open(page, browserName, hand);
    const before = await ada.kept();
    await begin(ada, page, "Hoard.Dragon");
    await expect(signs(ada)).toHaveText(["Dragon"]);
    // A press adds a box, another one takes it off, and what is selected stays that.
    await ada.press(await ada.spot("Hoard.Coins"));
    await ada.press(await ada.spot("Raid.Troll"));
    await expect(signs(ada)).toHaveText(["Dragon", "Coins", "Troll"]);
    await expect(pins(ada)).toHaveCount(3);
    await ada.press(await ada.spot("Hoard.Coins"));
    await expect(signs(ada)).toHaveText(["Dragon", "Troll"]);
    await expect(field(ada)).toBeFocused();
    await ada.type("Make these alike");
    await expect(words(ada)).toHaveText(["Make these alike"]);
    await expect(ada.part("word .sign")).toHaveText(["1Dragon", "2Troll"]);
    await expect(pins(ada)).toHaveText(["1", "2"]);
    expect(await far(ada, pins(ada).first(), "Hoard.Dragon")).toBeLessThan(1);
    expect(await far(ada, pins(ada).last(), "Raid.Troll")).toBeLessThan(1);
    await expect(signs(ada)).toHaveCount(0);
    // The next word goes into the same thread, and a box keeps its number.
    await ada.press(await ada.spot("Hoard.Coins"));
    await ada.press(await ada.spot("Raid.Troll"));
    await ada.type("Or [2] like this");
    await expect(ada.part("word").last().locator(".sign")).toHaveText(["3Coins"]);
    await expect(words(ada).last()).toHaveText("Or 2 like this");
    // Ben sees that there's something, and nothing of it on the board.
    await expect(threads(ben)).toHaveAccessibleName("Threads, 2 new");
    await expect(pins(ben)).toHaveCount(0);
    await press(ben, threads(ben));
    await expect(words(ben)).toHaveText(["Make these alike", "Or 2 like this"]);
    await expect(ben.part("word .who b")).toHaveText(["Ada"]);
    await expect(pins(ben)).toHaveText(["1", "2", "3"]);
    await expect(threads(ben)).toHaveAccessibleName("Threads");
    await press(ben, ben.button("Close"));
    await expect(pins(ben)).toHaveCount(0);
    // None of it is in the drawing, and there's nothing to take back.
    expect(await ada.kept()).toEqual(before);
    await expect(ada.button("Undo")).toHaveAttribute("aria-disabled", "true");
    expect(errorsOf(ada, ben)).toEqual([]);
  });
}

test("one key goes to the field from anywhere, and another one back in two steps", async ({
  page,
}) => {
  const [ada] = await open(page);
  // In a name, it's a letter like any other.
  await ada.press(await ada.spot("Hoard.Coins"));
  await page.keyboard.press("Enter");
  await page.keyboard.type("Coins/gems");
  await expect(ada.part("board > textarea")).toHaveValue("Coins/gems");
  await expect(ada.part("threads")).toBeHidden();
  await page.keyboard.press("Enter");
  await page.keyboard.press("/");
  await expect(signs(ada)).toHaveText(["Coins gems"]);
  await page.keyboard.type("Is this right/wrong");
  await page.keyboard.press("Escape");
  await expect(ada.part("board")).toBeFocused();
  await expect(field(ada)).toHaveValue("Is this right/wrong");
  // The keys are for the board now, and for what is selected there.
  await page.keyboard.press("Control+d");
  await expect.poll(() => ada.isShown("Hoard.Coins gems 2")).toBe(true);
  await page.keyboard.press("/");
  await expect(signs(ada)).toHaveText(["Coins gems", "Coins gems 2"]);
  await page.keyboard.press("Enter");
  await expect(words(ada)).toHaveText("Is this right/wrong");
  await page.keyboard.press("Escape");
  await expect(ada.part("threads")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ada.part("threads")).toBeHidden();
  // The box is still selected. That was the third thing, and this press ends it.
  await expect(ada.button("Name: Coins gems 2")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ada.button("Name: Hoard")).toBeVisible();
  // With the panel closed, it begins another thread, also from a button of the bar.
  await page.keyboard.press("Escape");
  await ada.button("Whole board").focus();
  await page.keyboard.press("/");
  await expect(ada.part("row")).toHaveCount(1);
  await expect(field(ada)).toHaveAccessibleName("Begin a thread");
  // Whoever goes away without a word hasn't pointed at anything.
  await page.keyboard.press("Escape");
  await ada.press(await ada.spot("Hoard.Dragon"));
  await page.keyboard.press("/");
  await expect(signs(ada)).toHaveText(["Dragon"]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(ada.part("threads")).toBeHidden();
  await ada.press([40, 400]);
  await page.keyboard.press("/");
  await expect(field(ada)).toBeFocused();
  await expect(signs(ada)).toHaveCount(0);
  // Whoever selects something after that means the board first.
  await page.keyboard.press("Escape");
  await ada.press(await ada.spot("Raid.Troll"));
  await page.keyboard.press("Escape");
  await expect(ada.button("Name: Raid")).toBeVisible();
  await expect(ada.part("threads")).toBeVisible();
  expect(ada.errors).toEqual([]);
});

test("whoever draws or presses the bar in between is at the board again", async ({ page }) => {
  const [ada] = await open(page);
  await begin(ada, page, "Hoard.Dragon");
  await page.keyboard.type("Here is one: ");
  await ada.draw("Box", await ada.spot("Raid", 0.1, 0.5), await ada.spot("Raid", 0.6, 0.7));
  await expect(ada.part("board")).toBeFocused();
  await ada.type("Lair");
  await expect.poll(() => ada.isShown("Raid.Lair")).toBe(true);
  await expect(field(ada)).toHaveValue("Here is one: ");
  await page.keyboard.press("/");
  await expect(signs(ada)).toHaveText(["Dragon", "Lair"]);
  // First its name, and then the box itself.
  await ada.button("Undo").click();
  await expect(ada.part("board")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(signs(ada)).toHaveText(["Dragon"]);
  await expect(pins(ada)).toHaveCount(1);
  await page.keyboard.press("Control+Shift+z");
  await page.keyboard.press("Control+Shift+z");
  await expect(pins(ada)).toHaveCount(2);
  // A press beside all boxes ends it as well.
  await page.keyboard.press("/");
  await expect(field(ada)).toBeFocused();
  await ada.press([40, 400]);
  await expect(ada.part("board")).toBeFocused();
  await expect(signs(ada)).toHaveText(["Dragon", "Lair"]);
  expect(ada.errors).toEqual([]);
});

test("from a pin in a word to its box, and from a pin on the board to its word", async ({
  page,
}) => {
  const [ada] = await open(page);
  const says = "Four things: [1] is large, [2] is hidden, and [7] is nothing.";
  const on = ["Hoard.Dragon", "Raid.Map.Cave"];
  await tell(page, { id: "0", thread: "a", says, on });
  for (let k = 1; k <= 30; k++) {
    await tell(page, { id: `${k}`, thread: "a", says: `And another ${k}` });
  }
  await tell(page, { id: "last", thread: "a", says: "Look at [2] once more" });
  await press(ada, threads(ada));
  await expect(words(ada)).toHaveCount(32);
  await expect(words(ada).first()).toHaveText(
    "Four things: 1 is large, 2 is hidden, and [7] is nothing.",
  );
  await expect(words(ada).last()).toBeInViewport({ ratio: 1 });
  await expect(words(ada).first()).not.toBeInViewport();
  // This one lies on top of its page, and is hidden until somebody wants to see it.
  await expect(pins(ada).last()).toBeHidden();
  await words(ada).last().getByRole("button", { name: "2: Cave" }).click();
  await expect.poll(() => ada.isShown("Raid.Map.Cave")).toBe(true);
  await expect(ada.button("Name: Cave")).toBeVisible();
  await expect(pins(ada).last()).toBeVisible();
  expect(await far(ada, pins(ada).last(), "Raid.Map.Cave")).toBeLessThan(1);
  // The way back.
  await pins(ada).first().click();
  await expect(words(ada).first()).toBeInViewport({ ratio: 1 });
  await expect(ada.part("word").first()).toHaveClass(/found/);
  expect(ada.errors).toEqual([]);
});

test("a pin stays with its box, whatever that is called, and says when it has gone", async ({
  page,
}) => {
  const [ada, ben] = await open(page);
  await begin(ada, page, "Hoard.Coins");
  await ada.press(await ada.spot("Hoard.Dragon"));
  await ada.type("What about [1] and the other one?");
  await expect(pins(ada)).toHaveText(["1", "2"]);
  // Somebody else gives it another name, while one is about to point at it once more.
  await ada.press(await ada.spot("Hoard.Dragon"));
  await ben.press(await ben.spot("Hoard.Dragon"));
  await page.keyboard.press("Enter");
  await ben.type("Wyrm");
  await expect(signs(ada)).toHaveText(["Wyrm"]);
  await expect(ada.part("word .sign")).toHaveText(["2Wyrm"]);
  expect(await far(ada, pins(ada).last(), "Hoard.Wyrm")).toBeLessThan(1);
  // It goes to another page, and then it's gone.
  await ben.pull(await ben.spot("Hoard.Wyrm"), await ben.spot("Raid", 0.5, 0.9));
  await expect.poll(() => ada.isShown("Raid.Wyrm")).toBe(true);
  expect(await far(ada, pins(ada).last(), "Raid.Wyrm")).toBeLessThan(1);
  await page.keyboard.press("Delete");
  await expect(ada.part("word .sign")).toHaveText(["2is gone"]);
  await expect(pins(ada)).toHaveText(["1"]);
  await expect(ada.button("2 is gone")).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Control+z");
  await expect(ada.part("word .sign")).toHaveText(["2Wyrm"]);
  await expect(pins(ada).last()).toHaveText("2");
  expect(errorsOf(ada, ben)).toEqual([]);
});

test("an agent has heard it, and says what it does in the thread that it's about", async ({
  page,
}) => {
  const [ada, ben] = await open(page);
  await agentDoes(page, { does: "waits" });
  await tell(page, { id: "1", thread: "old", says: "I have drawn two pages." });
  await ada.press([40, 400]);
  await begin(ada, page);
  await ada.type("Mock the tabs next");
  const doing = ada.part("doing");
  await expect(doing).toHaveText("Ada's agent is thinking");
  await press(ben, threads(ben));
  // He sees it in the list, at the right thread.
  await expect(ben.part("row")).toHaveCount(2);
  await expect(ben.part("row span").first()).toHaveText("Ada's agent is thinking");
  await expect(ben.part("row span").last()).toHaveText("Ada's agent: I have drawn two pages.");
  await agentDoes(page, { does: "looks", box: "Hoard.Tabs.Magic" });
  await expect(doing).toHaveText("Ada's agent is looking at Magic");
  await page.evaluate(() => {
    const { agent } = window as unknown as {
      agent: { page: string; at: number; send: (sent: object) => Promise<unknown> };
    };
    const box = { name: "Spell book", kind: "screen", wide: 390, high: 844 };
    const changes = [{ do: "add", box }];
    void agent.send({ id: "drawn", page: agent.page, at: agent.at, changes });
  });
  await expect(doing).toHaveText("Ada's agent is drawing Spell book");
  await tell(page, { id: "2", thread: "old", says: "Something else" });
  await agentDoes(page, { does: "waits" });
  await expect(doing).toHaveText("", PATIENT);
  expect(errorsOf(ada, ben)).toEqual([]);
});

for (const hand of HANDS) {
  test(`a question is a word in a thread, and the next word answers it: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const [ada, ben] = await open(page, browserName, hand);
    const says = "How large is [1] at most?";
    await tell(page, { id: "1", thread: "a", says, on: ["Hoard.Coins"], asks: true });
    const asked = ada.part("asked button");
    await expect(asked).toHaveText("Ada's agent asks: How large is Coins at most?");
    await expect(threads(ada)).toHaveAccessibleName("Threads, 1 new");
    await expect(ada.part("bubble")).toHaveCount(0);
    await expect(pins(ada)).toHaveCount(0);
    // One press, and one can answer.
    await press(ada, asked);
    await expect(asked).toHaveCount(0);
    await expect(field(ada)).toBeFocused();
    await expect(field(ada)).toHaveAccessibleName("Answer");
    await expect(pins(ada)).toHaveText(["1"]);
    await expect(ada.part("word")).toHaveClass(/asks/);
    await ada.type("4,210 coins");
    await expect(words(ada)).toHaveText(["How large is 1 at most?", "4,210 coins"]);
    await expect(field(ada)).toHaveAccessibleName("Say something");
    // Somebody else has answered. So nobody asks him any more, but it's new to him.
    await expect(ben.part("asked button")).toHaveCount(0, PATIENT);
    await expect(threads(ben)).toHaveAccessibleName("Threads, 2 new");
    expect((await ada.kept()).says).toEqual([]);
    expect(errorsOf(ada, ben)).toEqual([]);
  });

  test(`whoever opens a thread sees all its pins, or the newest ones when the rest lie far away: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const [ada] = await open(page, browserName, hand);
    await agentSend(page, "raid-low", [
      { do: "add", into: "Hoard.Dragon", box: { name: "Eye", high: 40 } },
      { do: "add", into: "Raid", box: { name: "Gate", high: 180 } },
      { do: "add", into: "Raid", box: { name: "Book", high: 80 } },
      { do: "add", into: "Raid", box: { name: "Cast", high: 56 } },
      { do: "add", into: "Raid", box: { name: "Throw", high: 56 } },
    ]);
    await expect.poll(() => ada.isShown("Raid.Throw")).toBe(true);

    // 1. Three pins under the panel: the view shifts at the same zoom until all three are clear.
    const beforeCovered = await ada.where("Hoard");
    await tell(page, {
      id: "c1",
      thread: "covered",
      says: "[1], [2] and [3] hide under the panel.",
      on: ["Raid.Book", "Raid.Cast", "Raid.Throw"],
    });
    await expect(threads(ada)).toHaveAccessibleName("Threads, 1 new");
    await press(ada, threads(ada));
    await expect(pins(ada)).toHaveText(["1", "2", "3"]);
    expect(await clearPins(ada, 3)).toEqual([true, true, true]);
    const afterCovered = await ada.where("Hoard");
    expect(afterCovered.wide).toBeCloseTo(beforeCovered.wide, 1);
    // A word arriving while open, or closing the thread, leaves the view where it is.
    await tell(page, {
      id: "c2",
      thread: "covered",
      says: "And [4] is elsewhere.",
      on: ["Hoard.Dragon"],
    });
    await expect(words(ada)).toHaveCount(2);
    expect(await ada.where("Hoard")).toEqual(afterCovered);
    await press(ada, ada.button("Close"));
    expect(await ada.where("Hoard")).toEqual(afterCovered);

    // 2. All pins already in sight: nothing moves.
    await press(ada, ada.button("Whole board"));
    const beforeSeen = await ada.where("Hoard");
    await tell(page, {
      id: "s1",
      thread: "seen",
      says: "[1] and [2] are already in sight.",
      on: ["Hoard.Dragon", "Hoard.Dragon.Eye"],
    });
    await expect(threads(ada)).toHaveAccessibleName("Threads, 1 new");
    await press(ada, threads(ada));
    await expect(pins(ada)).toHaveText(["1", "2"]);
    expect(await clearPins(ada, 2)).toEqual([true, true]);
    expect(await ada.where("Hoard")).toEqual(beforeSeen);
    await press(ada, ada.button("Close"));

    // 3. Pins on two pages far apart: keep zoom above half and show the newest pins.
    await agentSend(
      page,
      "far-page",
      [
        { do: "add", box: { name: "Far", kind: "screen", wide: 390, high: 844 } },
        { do: "add", into: "Far", box: { name: "Chest", high: 120 } },
        { do: "add", into: "Far", box: { name: "Gem", high: 100 } },
      ],
      { places: { Far: [4000, 0] } },
    );
    await expect.poll(() => ada.isShown("Far.Gem")).toBe(true);
    const beforeFar = await ada.where("Hoard");
    await tell(page, {
      id: "f1",
      thread: "apart",
      says: "[1] was first, then [2] and [3] far away.",
      on: ["Hoard.Dragon", "Far.Chest", "Far.Gem"],
    });
    await expect(threads(ada)).toHaveAccessibleName("Threads, 1 new");
    await press(ada, threads(ada));
    await expect(pins(ada)).toHaveText(["1", "2", "3"]);
    expect((await clearPins(ada, 3)).slice(1)).toEqual([true, true]);
    expect((await ada.where("Far")).wide).toBeGreaterThanOrEqual(beforeFar.wide / 2);
    expect(ada.errors).toEqual([]);
  });
}

async function agentSend(
  page: Parameters<typeof open>[0],
  id: string,
  changes: readonly object[],
  beside?: object,
): Promise<void> {
  await page.evaluate(
    async ([strokeId, list, side]) => {
      const { agent } = window as unknown as {
        agent: { page: string; at: number; send: (sent: object) => Promise<unknown> };
      };
      await agent.send({
        id: strokeId,
        page: agent.page,
        at: agent.at,
        changes: list,
        ...(side && { beside: side }),
      });
    },
    [id, changes, beside] as const,
  );
}

async function clearPins(
  board: Awaited<ReturnType<typeof open>>[0],
  count: number,
): Promise<boolean[]> {
  const [boardBox, panelBox] = await Promise.all([
    board.part("board").boundingBox(),
    board.part("threads").boundingBox(),
  ]);
  const out: boolean[] = [];
  for (let at = 0; at < count; at++) {
    const pinBox = await pins(board).nth(at).boundingBox();
    if (!boardBox || !panelBox || !pinBox || pinBox.width === 0) {
      out.push(false);
      continue;
    }
    const inBoard =
      pinBox.x >= boardBox.x &&
      pinBox.y >= boardBox.y &&
      pinBox.x + pinBox.width <= boardBox.x + boardBox.width &&
      pinBox.y + pinBox.height <= boardBox.y + boardBox.height;
    const underPanel =
      pinBox.x + pinBox.width > panelBox.x &&
      pinBox.x < panelBox.x + panelBox.width &&
      pinBox.y + pinBox.height > panelBox.y &&
      pinBox.y < panelBox.y + panelBox.height;
    out.push(inBoard && !underPanel);
  }
  return out;
}
