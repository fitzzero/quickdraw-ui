// What somebody does with a choice, and what code hears of it. The list is the browser's own, so its hands and its keys are, too.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { App, State } from "./choice-app";
import { registerSearchChoiceTests } from "./choice-search-tests";
import { registerChoiceFollowUpTests } from "./choice-stay-tests";
import { runApp } from "./run-app";
import { focus, quiet } from "./waits";

type Shown = Window & { readonly app: App };
const SIZE = "Shirt size";
test.use({ viewport: { width: 400, height: 600 } });

/** Runs a test twice: while the engine draws the page, and while the browser does. */
function always(name: string, run: (page: Page, browserName: string) => Promise<void>): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({
      page,
      browserName,
    }) => {
      page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
      await runApp(page, "choice-app.ts", [400, 600], isPlain);
      await run(page, browserName);
    });
  }
}
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);
const heard = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.heard());
const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.said);
const list = (page: Page, name: string): Locator =>
  page.getByRole("combobox", { name, exact: true });
const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });
/** The words that one sees in it. */
const wordsIn = (what: Locator): Promise<string> =>
  what.evaluate(
    ({ options, selectedIndex }: HTMLSelectElement) => options[selectedIndex]?.text ?? "nothing",
  );
const expectWords = (what: Locator, words: string): Promise<void> =>
  expect.poll(() => wordsIn(what)).toBe(words);

always("code hears once what somebody has chosen, by its id", async (page) => {
  const [size, fit] = [list(page, SIZE), list(page, "Ada's fit")];
  await expectWords(size, "Choose a size");
  await size.selectOption("Medium");
  expect(await heard(page)).toEqual(['size "m"']);
  await expectWords(size, "Medium");
  // In a row, and with a number for an id. Whoever chooses there doesn't press the row.
  await expectWords(fit, "Fit");
  await fit.selectOption("46");
  await expectWords(fit, "46");
  await expectWords(list(page, "Cleo's fit"), "Wide");
  await expectWords(list(page, "Ben's fit"), "Fit");
  await fit.click();
  expect(await heard(page)).toEqual(["Ada 46"]);
  expect(await said(page)).toEqual([]);
});

always("each key that leads to another option is a choice of its own", async (page) => {
  const size = list(page, SIZE);
  await focus(size);
  for (const [key, id, words] of [
    ["ArrowDown", "s", "Small"],
    ["ArrowDown", "m", "Medium"],
    ["ArrowUp", "s", "Small"],
    // The first letter of one.
    ["l", "l", "Large"],
  ] as const) {
    await page.keyboard.press(key);
    await expect.poll(() => heard(page)).toEqual([`size ${JSON.stringify(id)}`]);
    await expectWords(size, words);
    await expect(size).toBeFocused();
  }
});

always("whoever doesn't take it over goes on showing what code says", async (page) => {
  await set(page, { does: "refuse" });
  const size = list(page, SIZE);
  await size.selectOption("Large");
  expect(await heard(page)).toEqual(['size "l"']);
  await expectWords(size, "Choose a size");
  await set(page, { size: "s" });
  await expectWords(size, "Small");
  await size.selectOption("Large");
  expect(await heard(page)).toEqual(['size "l"']);
  await expectWords(size, "Small");
  // With a key, it's the same.
  await focus(size);
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => heard(page)).toEqual(['size "m"']);
  await expectWords(size, "Small");
});

always("nobody can choose while there is nothing to choose from", async (page) => {
  const size = list(page, SIZE);
  for (const options of [undefined, []]) {
    await set(page, { options });
    await expect(size).toBeDisabled();
    await expectWords(size, "Choose a size");
  }
  await set(page, { does: "forget", options: ["s", "m"] });
  await expect(size).toBeDisabled();
  await set(page, { does: "take" });
  await expect(size).toBeEnabled();
  await expectWords(size, "Choose a size");
  // What is chosen can be known before all the others are.
  await set(page, { size: "m", options: undefined });
  await expectWords(size, "Choose a size");
  await set(page, { options: ["s", "m"] });
  await expectWords(size, "m");
  expect(await said(page)).toEqual([]);
});

always(
  "a value that no option has shows the words of the drawing, and one hears why",
  async (page) => {
    await set(page, { size: "xl" });
    const why =
      'Order.Size: it has the value "xl", and none of its options is called that. As long as nothing is chosen, write `value: null`';
    await expect.poll(() => said(page)).toEqual([why]);
    await expectWords(list(page, SIZE), "Choose a size");
  },
);

always("other options come in while somebody is there, and what they have stays", async (page) => {
  const size = list(page, SIZE);
  await focus(size);
  await set(page, { size: "m" });
  const before = await size.elementHandle();
  const first = await size.locator("option").nth(1).elementHandle();
  await set(page, { options: ["xs", { id: "m", says: "Medium" }, "xl", "xxl"] });
  await expectWords(size, "Medium");
  await expect(size.locator("option")).toHaveText(["Choose a size", "xs", "Medium", "xl", "xxl"]);
  await set(page, { options: [{ id: "m", says: "In the middle" }] });
  await expectWords(size, "In the middle");
  await expect(size.locator("option")).toHaveText(["Choose a size", "In the middle"]);
  await expect(size).toBeFocused();
  // Each of them is still the same element. So a list that is open stays open.
  expect(await size.evaluate((one, other) => one === other, before)).toBe(true);
  expect(
    await size
      .locator("option")
      .nth(1)
      .evaluate((one, other) => one === other, first),
  ).toBe(true);
  await set(page, { options: ["a", "b"], size: null });
  await expectWords(size, "Choose a size");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => heard(page)).toEqual(['size "a"']);
});

always(
  "whatever somebody chooses is there already, and nothing gets written for it",
  async (page) => {
    await set(page, { size: "s", options: ["s", "m"] });
    const size = list(page, SIZE);
    await expectWords(size, "s");
    await page.evaluate(() => {
      const seen: MutationRecord[] = [];
      const all = { subtree: true, childList: true, characterData: true, attributes: true };
      const root = document.getElementById("app") as HTMLElement;
      new MutationObserver((changes) => seen.push(...changes)).observe(root, all);
      Object.assign(window, { seen });
    });
    const written = (): Promise<number> =>
      page.evaluate(() => (window as unknown as { seen: unknown[] }).seen.length);
    await size.selectOption("m");
    await expect.poll(() => heard(page)).toEqual(['size "m"']);
    await list(page, "Ben's fit").selectOption("Slim");
    await expect.poll(() => heard(page)).toEqual(['Ben "Slim"']);
    // Neither for another list that says the same.
    await set(page, { options: ["s", "m"], name: "Ada" });
    await expect(page.getByRole("textbox")).toHaveValue("Ada");
    expect(await written()).toBe(0);
  },
);

always("one hears what it's for, what is chosen, and what is wrong with it", async (page) => {
  const size = list(page, SIZE);
  await expect(size).toHaveAccessibleDescription("");
  await size.selectOption("Small");
  // A label is all of its name, and what is chosen is its value.
  await expect(size).toHaveAccessibleName(SIZE);
  await set(page, { wrong: true });
  await expect(size).toHaveAttribute("aria-invalid", "true");
  await expect(size).toHaveAccessibleDescription("None of these is left");
  await set(page, { wrong: "Small is sold out" });
  await expect(size).toHaveAccessibleDescription("Small is sold out");
  await expect(page.getByText("Small is sold out")).toBeVisible();
  await set(page, { wrong: false });
  await expect(size).toHaveAccessibleDescription("");
  await expect(size).not.toHaveAttribute("aria-invalid");
  // Whoever presses the label is in the list, as in a field.
  await page.getByText(SIZE, { exact: true }).click();
  await expect(size).toBeFocused();
  await page.getByText("Ben's fit", { exact: true }).click();
  await expect(list(page, "Ben's fit")).toBeFocused();
  expect(await heard(page)).toEqual(['size "s"']);
});

always("whoever comes from a field to a list has left the field", async (page) => {
  const name = page.getByRole("textbox");
  await name.click();
  await list(page, SIZE).click();
  await expect.poll(() => heard(page)).toEqual(["left"]);
  // With a key, it's no other list that closes.
  await focus(name);
  await focus(list(page, SIZE));
  await expect.poll(() => heard(page)).toEqual(["left"]);
});

always("a server can take its time, and then the focus is back", async (page) => {
  const size = list(page, SIZE);
  await set(page, { does: "wait" });
  await focus(size);
  await page.keyboard.press("ArrowDown");
  await expect(size).toBeDisabled();
  await expectWords(size, "Small");
  await expect(size).not.toBeFocused();
  // Until then, it's on the box around it, so Tab goes on from there.
  await expect(size.locator("..")).toBeFocused();
  await page.evaluate(() => (window as unknown as Shown).app.answer());
  await expect(size).toBeEnabled();
  await expect(size).toBeFocused();
  expect(await heard(page)).toEqual(['size "s"']);
});

always("nobody lands in a list by themselves, when a button beside it goes", async (page) => {
  const color = list(page, "Color");
  await color.selectOption("Blue");
  await focus(button(page, "Take it back"));
  await page.keyboard.press("Enter");
  await expect(button(page, "Take it back")).toHaveCount(0);
  await expectWords(color, "Any");
  // It's at the words before the list. Whoever hears its box would think that they are in there, and could choose nothing.
  await expect(page.getByText("Color", { exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(color).toBeFocused();
});

always(
  "in a dialog, Escape is first for the list, and then for the dialog",
  async (page, browserName) => {
    await button(page, "Ask").click();
    const role = list(page, "Role");
    await expect(role).toBeVisible();
    await expect(role).toBeFocused();
    // Only Chrome opens a list where there is no window, and that takes the key. In a window, all of them do.
    if (browserName === "chromium") {
      await role.click();
      await expect.poll(() => role.evaluate((one) => one.matches(":open"))).toBe(true);
      await page.keyboard.press("Escape");
      await expect.poll(() => role.evaluate((one) => one.matches(":open"))).toBe(false);
      await quiet(page);
      await expect(role).toBeVisible();
      expect(await heard(page)).toEqual([]);
    }
    await page.keyboard.press("Escape");
    await expect(role).toBeHidden();
    expect(await heard(page)).toEqual(["closed"]);
  },
);

always("in a menu, the arrows go through the list and not through the menu", async (page) => {
  await focus(button(page, "More"));
  await page.keyboard.press("Enter");
  const sort = list(page, "Sort by");
  await expect(sort).toBeFocused();
  for (const role of ["Captain", "Cook"]) {
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => heard(page)).toEqual([`sort "${role}"`]);
  }
  await page.keyboard.press("Home");
  await expect.poll(() => heard(page)).toEqual(['sort "Captain"']);
  await expect(sort).toBeFocused();
  // The way out of it is the same as everywhere.
  await page.keyboard.press("Escape");
  await expect(sort).toBeHidden();
  await expect(button(page, "More")).toBeFocused();
});

always("no key of a list turns the page around it", async (page) => {
  await set(page, { shirts: Array.from({ length: 40 }, (_, k) => `Sailor ${k}`) });
  const [view, fit] = [page.locator(".v"), list(page, "Sailor 0's fit")];
  await focus(fit);
  for (const key of ["End", "Home", "PageDown", "PageUp"]) {
    await page.keyboard.press(key);
  }
  await quiet(page);
  await expect(fit).toBeFocused();
  expect(await view.evaluate(({ scrollTop }) => scrollTop)).toBe(0);
  for (const what of await heard(page)) {
    expect(what).toMatch(/^Sailor 0 /);
  }
});

always("a page with many long lists has all of them, but not at once", async (page) => {
  const fittings = Array.from({ length: 50 }, (_, k) => ({ id: k, says: `Size ${k}` }));
  // Thirty rows with fifty in each would be 1,500 elements more before anybody sees the page.
  const shirts = Array.from({ length: 30 }, (_, k) => `Sailor ${k}`);
  const [chosen, over, focused, last] = [
    "Sailor 1's",
    "Sailor 2's",
    "Sailor 3's",
    "Sailor 29's",
  ].map((name) => list(page, `${name} fit`)) as [Locator, Locator, Locator, Locator];
  await set(page, { shirts: [] });
  await expect(page.locator(".r")).toHaveCount(0);
  const counts = await page.evaluate(
    async (all) => {
      const root = document.getElementById("app") as HTMLElement;
      // Right when they have come, before any time goes by.
      const come = new Promise((then) => {
        new MutationObserver(then).observe(root, { subtree: true, childList: true });
      });
      (window as unknown as Shown).app.set(() => all);
      await come;
      const lists = [...document.querySelectorAll<HTMLSelectElement>(".r select")];
      const first = lists.map(({ length }) => length);
      const seen = lists[1]?.selectedOptions[0]?.text;
      // Before somebody can open one, everything is in there.
      lists[2]?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
      lists[3]?.focus();
      return { first, seen, then: lists.slice(1, 5).map(({ length }) => length) };
    },
    { fittings, shirts, fits: { "Sailor 1": 33 } },
  );
  expect(counts.first.reduce((sum, one) => sum + one, 0)).toBe(31);
  expect(counts).toMatchObject({ seen: "Size 33", then: [2, 51, 51, 1] });
  await expectWords(chosen, "Size 33");
  await expectWords(over, "Fit");
  await expect(focused).toBeFocused();
  // The others come by themselves, for whoever reads all that is on a page.
  await last.selectOption("Size 49");
  await expect.poll(() => heard(page)).toEqual(["Sailor 29 49"]);
  await expect(page.locator(".r option")).toHaveCount(30 * 51);
  await expectWords(chosen, "Size 33");
  await chosen.selectOption("Size 0");
  expect(await heard(page)).toEqual(["Sailor 1 0"]);
  await expectWords(chosen, "Size 0");
});

always("a long list stays the same one when somebody changes the drawing", async (page) => {
  const fittings = Array.from({ length: 50 }, (_, k) => ({ id: k, says: `Size ${k}` }));
  const fit = list(page, "Ada's fit");
  await set(page, { shirts: [] });
  await expect(page.locator(".r")).toHaveCount(0);
  const kept = await page.evaluate(
    async (all) => {
      const { app } = window as unknown as Shown;
      const listNow = (): Element | null => document.querySelector(".r select");
      const show = async (more: Partial<State>): Promise<void> => {
        app.set(() => more);
        await new Promise((then) => {
          requestAnimationFrame(() => setTimeout(then));
        });
      };
      await show(all);
      const before = listNow();
      // The rest of its options is still to come, for the page before and for this one. And by then, something else is chosen.
      await show({ isChanged: true });
      await show({ fits: { Ada: 44 } });
      return before !== null && before === listNow();
    },
    { fittings, shirts: ["Ada"], fits: { Ada: 7 } },
  );
  expect(kept).toBe(true);
  await expect(fit.locator("option")).toHaveCount(51);
  await expectWords(fit, "Size 44");
  await focus(fit);
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => heard(page)).toEqual(["Ada 45"]);
  await expectWords(fit, "Size 45");
});

always("whatever a server sends for an option is only text", async (page) => {
  const evil = '<img src=x onerror="document.title=1">';
  const options = [
    { id: evil, says: evil },
    { id: "b", says: { html: evil } as unknown as string },
    { says: evil } as unknown as string,
    null as unknown as string,
    { id: "</option></select><b>c</b>", says: "" },
  ];
  await set(page, { options, size: evil, wrong: evil });
  const size = list(page, SIZE);
  await expectWords(size, evil);
  await expect(size.locator("option")).toHaveText([
    ...["Choose a size", evil, "b"],
    "</option></select><b>c</b>",
  ]);
  await expect(size).toHaveAccessibleDescription(evil);
  await expect(page.locator("#app :is(img,b)")).toHaveCount(0);
  await size.selectOption("b");
  expect(await heard(page)).toEqual(['size "b"']);
});

always(
  "an open choice is one stop for Tab, roves with arrows, ignores a click on its group label, and reverts when refused",
  async (page, browserName) => {
    await set(page, { mode: "cabin" });
    const deck = page.getByRole("radiogroup", { name: "Deck" });
    const [lower, main, upper] = ["Lower", "Main", "Upper"].map((name) =>
      deck.getByRole("radio", { name }),
    ) as [Locator, Locator, Locator];
    await expect(lower).not.toBeChecked();
    await expect(main).not.toBeChecked();
    // Clicking the group's external `.for` label must not choose the first radio by mistake.
    await page.getByText("Deck", { exact: true }).click();
    await expect(lower).not.toBeChecked();
    expect(await heard(page)).toEqual([]);
    // Tab enters the radiogroup as one stop, and Tab again leaves it without stopping on sibling radios.
    if (browserName !== "webkit") {
      await focus(list(page, SIZE));
      await page.keyboard.press("Tab");
      await expect(lower).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("checkbox", { name: "Bag" })).toBeFocused();
    }
    await main.click();
    await expect(main).toBeChecked();
    expect(await heard(page)).toEqual(['deck "main"']);
    await focus(main);
    await page.keyboard.press("ArrowRight");
    await expect(upper).toBeChecked();
    await expect(upper).toBeFocused();
    expect(await heard(page)).toEqual(['deck "up"']);
    // Controlled rejection restores the radio that code still says is chosen.
    await set(page, { does: "refuse" });
    await lower.click();
    expect(await heard(page)).toEqual(['deck "low"']);
    await expect(upper).toBeChecked();
    await expect(lower).not.toBeChecked();
    // Mistakes and disabling reach both the group and its radios.
    await set(page, { does: "take", deckWrong: "Sold out on upper deck" });
    await expect(deck).toHaveAttribute("aria-invalid", "true");
    await expect(deck).toHaveAccessibleDescription("Sold out on upper deck");
    await set(page, { does: "forget" });
    await expect(upper).toBeDisabled();
  },
);

always(
  "several options can be ticked by hand or Space, and a tick turns with its label and reverts when refused",
  async (page) => {
    await set(page, { mode: "cabin" });
    const extras = page.getByRole("group", { name: "Extras" });
    const [bag, tag, map] = ["Bag", "Tag", "Map"].map((name) =>
      extras.getByRole("checkbox", { name }),
    ) as [Locator, Locator, Locator];
    await map.click();
    await expect(map).toBeChecked();
    expect(await heard(page)).toEqual(['extras ["Map"]']);
    await focus(bag);
    await page.keyboard.press("Space");
    await expect(bag).toBeChecked();
    // Chosen ids stay in the order of `options`.
    expect(await heard(page)).toEqual(['extras ["Bag","Map"]']);
    await bag.click();
    await expect(bag).not.toBeChecked();
    expect(await heard(page)).toEqual(['extras ["Map"]']);
    await expect(tag).not.toBeChecked();

    const packed = page.getByRole("checkbox", { name: /Pack it|Packed/ });
    await expect(packed).not.toBeChecked();
    // Pressing the external `.for` label of a tick turns and focuses it.
    await page.getByText("Pack it", { exact: true }).click();
    await expect(packed).toBeChecked();
    expect(await heard(page)).toEqual(["packed true"]);
    await set(page, { does: "refuse" });
    await packed.click();
    expect(await heard(page)).toEqual(["packed false"]);
    await expect(packed).toBeChecked();
  },
);

always(
  "Escape closes a dialog from an open choice or a tick, and turning screens keeps the focus and choice",
  async (page) => {
    await set(page, { mode: "cabin" });
    await button(page, "Ask").click();
    const aisle = page.getByRole("radio", { name: "Aisle" });
    await aisle.click();
    await expect(aisle).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(aisle).toBeHidden();
    expect(await heard(page)).toEqual(['seat "Aisle"', "closed"]);

    await button(page, "Ask").click();
    const confirm = page.getByRole("checkbox", { name: "I'm sure" });
    await confirm.click();
    await expect(confirm).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    expect(await heard(page)).toEqual(["confirm true", "closed"]);

    // Desktop open `choice.row` <-> phone closed `choice` sharing the name `Deck`.
    const main = page.getByRole("radio", { name: "Main" });
    await main.click();
    await focus(main);
    expect(await heard(page)).toEqual(['deck "main"']);
    await set(page, { mode: "phone" });
    const phoneDeck = list(page, "Deck");
    await expectWords(phoneDeck, "Main");
    await expect(phoneDeck).toBeFocused();
    await set(page, { mode: "cabin" });
    await expect(page.getByRole("radio", { name: "Main" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "Main" })).toBeFocused();
  },
);

always(
  "a tick that removes its row hands the focus to the same tick in the next row, past a closed choice",
  async (page) => {
    await set(page, { mode: "cabin", tasks: ["First", "Second"] });
    const rows = page.locator(".r").filter({ hasText: /First|Second/ });
    await expect(rows).toHaveCount(2);
    const clearFirst = rows.nth(0).getByRole("checkbox", { name: "Clear" });
    await focus(clearFirst);
    await page.keyboard.press("Space");
    expect(await heard(page)).toEqual(['cleared "First"']);
    await expect(rows).toHaveCount(1);
    const clearSecond = rows.nth(0).getByRole("checkbox", { name: "Clear" });
    await expect(clearSecond).toBeFocused();
    await page.keyboard.press("Space");
    expect(await heard(page)).toEqual(['cleared "Second"']);
    await expect(rows).toHaveCount(0);
  },
);

registerSearchChoiceTests(always);
registerChoiceFollowUpTests(always);
