// Somebody is quicker than the script of a page: they scroll, type, choose and press on its first picture, which stands in the HTML. All of
// that counts as soon as the script is there, and each press once. How that picture looks stands in first-picture.spec.ts.
import { expect, type Locator, type Page } from "playwright/test";
import { inTwo, PHONE, type Slow, test } from "./first";
import { setLetters, USUAL } from "./letter-size";
import { enter, focus, nothingFor, stops, wheel } from "./waits";

test.use({ viewport: PHONE, hasTouch: true });

const field = (page: Page, name: string): Locator => page.getByRole("textbox", { name });
/** What somebody has marked in a field, or where the cursor stands. */
const markedIn = (one: Locator): Promise<readonly unknown[]> =>
  one.evaluate((element: HTMLInputElement) => [
    element.selectionStart,
    element.selectionEnd,
    element.selectionDirection,
  ]);
const kinds = (page: Page): Locator => page.getByRole("combobox");
const chosen = (list: Locator): Promise<string | undefined> =>
  list.evaluate((one: HTMLSelectElement) => one.selectedOptions[0]?.text);
/** Presses something with the mouse, a finger or a key. */
const PRESSES = {
  "the mouse": (what: Locator) => what.click(),
  "a finger": (what: Locator) => what.tap(),
  "a key": enter,
} as const;

/** Opens a page, does something there, and then its script comes. */
type Before = (slow: Slow, path: string, does: () => Promise<void>) => Promise<void>;
/** With larger letters, all that scrolls on a page is another box. So the page is written anew right after its script has come. */
function atEachSize(tests: (before: Before) => void): void {
  for (const letters of [USUAL, USUAL * 2]) {
    test.describe(`with letters ${letters / USUAL} times as large`, () => {
      tests(async (slow, path, does) => {
        await slow.open(path);
        await setLetters(slow.page, letters);
        await does();
        await slow.run();
        expect(slow.reader.mistakes).toEqual([]);
      });
    });
  }
}

atEachSize((before) => {
  test("all that they have typed is still there, and code has heard of it", async ({
    page,
    slow,
  }) => {
    const [find, idea] = [field(page, "Find a dish"), field(page, "Another idea")];
    await before(slow, "/", async () => {
      await find.pressSequentially("Cake");
      await idea.pressSequentially("Pie");
      await idea.press("ArrowLeft");
    });
    // What code says to the first one takes nothing away from the second one.
    await expect(find).toHaveValue("Cake");
    await expect(idea).toHaveValue("Pie");
    expect(await slow.rows()).toEqual(["Cake 3 0 Vote", "Cake 6 0 Vote"]);
    await expect(idea).toBeFocused();
    expect((await markedIn(idea)).slice(0, 2)).toEqual([2, 2]);
    await idea.press("n");
    await idea.press("Enter");
    await expect(idea).toHaveValue("");
    await find.fill("Pin");
    expect(await slow.rows()).toEqual(["Pine! 0 Vote"]);
  });
  test("the cursor stays in the middle of a word, on a page whose address the build didn't know", async ({
    page,
    slow,
  }) => {
    const note = field(page, "A note");
    await before(slow, "/dish/7", async () => {
      await note.pressSequentially("Good soup");
      for (let k = 0; k < 5; k++) {
        await note.press("ArrowLeft");
      }
      await note.press("Shift+ArrowLeft");
      await note.press("Shift+ArrowLeft");
    });
    await expect(note).toBeFocused();
    expect(await markedIn(note)).toEqual([2, 4, "backward"]);
    await expect(slow.text("Good soup")).toBeVisible();
    await note.pressSequentially("al");
    await expect(slow.text("Goal soup")).toBeVisible();
  });
  test("what they have chosen in a list counts, by hand and with the keys", async ({
    page,
    slow,
  }) => {
    await before(slow, "/", async () => {
      await kinds(page).selectOption("Cake");
    });
    expect(await chosen(kinds(page))).toBe("Cake");
    expect(await slow.rows()).toEqual(["Cake 3 0 Vote", "Cake 6 0 Vote"]);
    await before(slow, "/", async () => {
      await focus(kinds(page));
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
    });
    expect(await chosen(kinds(page))).toBe("Salad");
    expect(await slow.rows()).toEqual(["Salad 2 0 Vote", "Salad 5 0 Vote"]);
    await expect(kinds(page)).toBeFocused();
  });
  test("all of that counts in the order in which they have done it", async ({ page, slow }) => {
    const find = field(page, "Find a dish");
    // Another kind empties the field above it.
    await before(slow, "/", async () => {
      await kinds(page).selectOption("Cake");
      await find.pressSequentially("6");
    });
    await expect(find).toHaveValue("6");
    expect(await slow.rows()).toEqual(["Cake 6 0 Vote", "Cake 36 0 Vote"]);
    await before(slow, "/", async () => {
      await find.pressSequentially("6");
      await kinds(page).selectOption("Cake");
    });
    await expect(find).toHaveValue("");
    expect(await slow.rows()).toEqual(["Cake 3 0 Vote", "Cake 6 0 Vote"]);
  });
});
atEachSize((before) => {
  test("Enter in a field does its thing once, however often somebody presses it", async ({
    page,
    slow,
  }) => {
    const [idea, say] = [field(page, "Another idea"), field(page, "Say something")];
    await before(slow, "/", async () => {
      await idea.pressSequentially("Pie");
      await idea.press("Enter");
      await idea.press("Enter");
      await idea.press("Enter");
    });
    expect(await slow.rows()).toEqual(["Pie! 0 Vote", "Soup 1 0 Vote"]);
    await expect(idea).toHaveValue("");
    // Beside another key, it does nothing there, as on a page that runs.
    await before(slow, "/", async () => {
      await idea.pressSequentially("Pie");
      await idea.press("Control+Enter");
    });
    await expect(idea).toHaveValue("Pie");
    expect(await slow.rows()).toEqual(["Soup 1 0 Vote", "Salad 2 0 Vote"]);
    // From here on, only the page hears of it. In a field that does nothing with it, it's for the browser.
    const isStopped = page.evaluate(
      () =>
        new Promise((then) => {
          addEventListener("keydown", (event) => then(event.defaultPrevented), { once: true });
        }),
    );
    await field(page, "Find a dish").press("Enter");
    expect(await isStopped).toBe(false);
    // In a field for many lines, it doesn't begin a new one when it does something there. With Shift, it does.
    await before(slow, "/dish/7", async () => {
      await say.pressSequentially("One");
      await say.press("Shift+Enter");
      await say.pressSequentially("Two");
      await say.press("Enter");
      await say.press("Enter");
    });
    await expect(say).toHaveValue("");
    await expect(say).toBeFocused();
    const said = page.getByText("One Two");
    await expect(said).toHaveCount(1);
    expect(await said.evaluate((one) => one.textContent)).toBe("One\nTwo");
  });
});
atEachSize((before) => {
  for (const [name, press] of Object.entries(PRESSES)) {
    test(`each thing that they have pressed with ${name} is pressed once, in their order`, async ({
      page,
      slow,
    }) => {
      const vote = slow.row("Cake 3").getByRole("button", { name: "Vote" });
      const quick = page.getByRole("switch");
      await before(slow, "/", async () => {
        await press(vote);
        // A hand can also press its label.
        await press(name === "a key" ? quick : slow.text("Only what is there soon"));
        // Nothing has happened, so they try it again.
        await press(vote);
      });
      await expect(quick).toBeChecked();
      // Of the quick ones, that's the second.
      expect(await slow.rows()).toEqual(["Soup 1 0 Vote", "Cake 3 1 Vote"]);
      await press(vote);
      expect(await slow.rows()).toEqual(["Soup 1 0 Vote", "Cake 3 2 Vote"]);

      // A row, a button on a page whose address the build didn't know, and a link in a text without an address.
      await before(slow, "/", async () => {
        const row = slow.row("Salad 2").locator("[data-press]").first();
        await (name === "a key" ? enter(row) : press(row.getByText("0", { exact: true })));
      });
      await expect(slow.reader.title("Do we eat Salad 2?")).toBeVisible();
      await before(slow, "/dish/7", async () => {
        await press(slow.reader.button("Eat it"));
        await press(page.getByRole("button", { name: "too salty" }));
      });
      await expect(slow.text("7 has been eaten 1 times")).toBeVisible();
      await expect(slow.text("Too salty")).toBeVisible();

      // Whoever opens a menu with a key is in there as soon as it's open. A hand needs no focus for what it presses next.
      await before(slow, "/dish/7", () => press(slow.reader.button("More")));
      const first = slow.reader.button("Freeze it");
      await expect(first).toBeVisible();
      expect(await first.evaluate((one) => one === document.activeElement)).toBe(name === "a key");
    });
  }
});
atEachSize((before) => {
  test("a row is still the same one when the address shows fewer of them", async ({
    page,
    slow,
  }) => {
    const vote = slow.row("Cake 6").getByRole("button");
    await before(slow, "/?find=Cake", async () => {
      // In the HTML, all dishes are there.
      await expect(slow.row("Salad 2")).toBeVisible();
      await vote.click();
    });
    await expect(field(page, "Find a dish")).toHaveValue("Cake");
    expect(await slow.rows()).toEqual(["Cake 3 0 Vote", "Cake 6 1 Vote"]);
    await expect(vote).toBeFocused();
  });
  test("a row that is another one by now gets nothing of what they have done in it", async ({
    slow,
  }) => {
    const cooks = (day: string): Locator => slow.row(day).getByRole("button", { name: "Cook" });
    const wish = (day: string): Locator => slow.row(day).getByRole("textbox");
    const meal = (day: string): Locator => slow.row(day).getByRole("combobox");
    const keep = (day: string): Locator => slow.row(day).getByRole("checkbox", { name: "Pack" });
    await before(slow, "/days", async () => {
      // In the HTML, it's still the first day of the week.
      await cooks("Monday").click();
      await cooks("Tuesday").click();
      await wish("Monday").pressSequentially("Pie");
      await meal("Monday").selectOption("Cake");
      await keep("Monday").click();
    });
    expect(await slow.rows()).toEqual(["Tuesday Cook", "Wednesday Cook"]);
    await expect(slow.text("Nobody cooks")).toBeVisible();
    await expect(wish("Tuesday")).toHaveValue("");
    expect(await chosen(meal("Tuesday"))).toBe("Any meal");
    await expect(keep("Tuesday")).not.toBeChecked();
    // From here on, it's about this day.
    await cooks("Tuesday").click();
    await expect(slow.text("Nobody cooks")).toHaveCount(0);
    await wish("Tuesday").fill("Pie");
    await meal("Tuesday").selectOption("Cake");
    await keep("Tuesday").click();
    await expect(wish("Tuesday")).toHaveValue("Pie");
    expect(await chosen(meal("Tuesday"))).toBe("Cake");
    await expect(keep("Tuesday")).toBeChecked();
  });
  test("ticks and open choices that they turn before the script count once, by hand and Space", async ({
    page,
    slow,
  }) => {
    const cold = page.getByRole("radio", { name: "Cold" });
    const bread = page.getByRole("checkbox", { name: "Bread" });
    const herb = page.getByRole("checkbox", { name: "Herb" });
    const packed = page.getByRole("checkbox", { name: "Take it home" });
    await before(slow, "/about", async () => {
      await cold.click();
      await bread.click();
      await focus(herb);
      await page.keyboard.press("Space");
      await packed.click();
    });
    await expect(cold).toBeChecked();
    await expect(bread).toBeChecked();
    await expect(herb).toBeChecked();
    await expect(packed).toBeChecked();
    await expect(slow.text("Cold:Bread+Herb:packed")).toBeVisible();
  });
});
atEachSize((before) => {
  test("Enter opens what a browser has for files and for a color, also before the script", async ({
    page,
    slow,
  }) => {
    const own = page.getByLabel("A picture of yours");
    await before(slow, "/about", async () => {
      const stopped = await page.evaluateHandle(() => {
        const all: boolean[] = [];
        addEventListener("keydown", (event) => all.push(event.defaultPrevented));
        return all;
      });
      const opens = page.waitForEvent("filechooser");
      await enter(own);
      const chooser = await opens;
      await chooser.setFiles({ name: "pie.png", mimeType: "image/png", buffer: Buffer.of(1) });
      // No test sees a palette, but nobody keeps this key from the browser either.
      await enter(page.getByLabel("Its color"));
      expect(await stopped.jsonValue()).toEqual([false, false]);
    });
    await expect(slow.text("Warm:none:here:pie.png")).toBeVisible();
    await expect(own).toHaveValue("");
  });
});

test("whoever marks words in a row hasn't pressed it", async ({ page, slow }) => {
  await slow.open("/");
  const votes = slow.row("Salad 2").getByText("0", { exact: true });
  const { x = 0, y = 0, width = 0, height = 0 } = (await votes.boundingBox()) ?? {};
  await page.mouse.move(x, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width, y + height / 2);
  await page.mouse.up();
  const marked = (): Promise<string> => page.evaluate(() => String(getSelection()));
  expect(await marked()).toBe("0");
  await slow.run();
  await expect(slow.reader.title("What do we eat tonight?")).toBeVisible();
  expect(await marked()).toBe("0");
});
test("a link that they press before the script leads there by itself", async ({ page, slow }) => {
  await slow.open("/");
  await slow.reader.link("Us").click();
  await expect(page).toHaveURL(/\/about$/);
  await slow.isWhole();
  await expect(slow.reader.title("We are hungry")).toBeVisible();
  await slow.run();
  // The way back is there as well.
  await page.goBack();
  await expect(slow.reader.title("What do we eat tonight?")).toBeVisible();
  expect(slow.reader.mistakes).toEqual([]);
});

/** What can come first, when the page that they want takes a while. */
const COMES = { "the whole script": undefined, "its last part": /\/all-[^/]*\.js$/ } as const;
for (const [name, held] of Object.entries(COMES)) {
  test(`whoever has pressed a link gets there, also when ${name} of this page comes first`, async ({
    page,
    slow,
    site,
  }) => {
    let more = (): void => undefined;
    const gate = new Promise<void>((then) => {
      more = then;
    });
    const sends = site.pages;
    site.pages = (request, response) => {
      const comes = request.url === "/about" ? gate : Promise.resolve();
      void comes.then(() => sends(request, response));
    };
    const isAsked = (path: string): number => site.asked.filter((one) => one === path).length;
    await slow.open("/", held);
    const { x = 0, y = 0 } = (await slow.reader.link("Us").boundingBox()) ?? {};
    await page.mouse.click(x + 5, y + 5);
    await expect.poll(() => isAsked("/about")).toBe(1);
    slow.letGo();
    // Firefox stops the scripts of this page then. That's not as if they were missing, or the page would load itself again after two seconds.
    await nothingFor(page, 3500);
    expect(isAsked("/")).toBe(1);
    more();
    await expect(page).toHaveURL(/\/about$/);
    await expect(slow.reader.title("We are hungry")).toBeVisible();
    await slow.run();
    await page.goBack();
    await expect(slow.reader.title("What do we eat tonight?")).toBeVisible();
    expect(slow.reader.mistakes).toEqual([]);
  });
}

const dishes = (page: Page): Locator => page.getByRole("group", { name: "Dishes" });
const far = (page: Page): Promise<number> => dishes(page).evaluate((view) => view.scrollTop);
/** Waits until the browser keeps with the address that something is scrolled so far. */
async function isKept(page: Page, to: number): Promise<void> {
  await page.waitForFunction((by) => {
    const kept = (history.state as Record<string, { at?: { views?: { by: number }[] } }> | null)?.[
      "quickdraw-page"
    ];
    return kept?.at?.views?.[0]?.by === by;
  }, to);
}
async function scroll(page: Page, to: number): Promise<void> {
  await dishes(page).evaluate((view, by) => (view.scrollTop = by), to);
  await isKept(page, to);
}
/** Ways to load the page once more. In between, somebody has pressed something on it. */
const WAYS = {
  "with a reload": (page: Page) => page.reload({ waitUntil: "commit" }),
  // Chrome says then that somebody has pressed something on this page, although that was the one before.
  "because its script says so": (page: Page) => page.evaluate(() => location.reload()),
  "from another site": async (page: Page) => {
    await page.goto("about:blank");
    await page.goBack({ waitUntil: "commit" });
  },
} as const;
test.describe("whoever comes back is where they were", () => {
  for (const [name, load] of Object.entries(WAYS)) {
    test(`before the script is there, ${name}`, async ({ page, slow }) => {
      await slow.open("/");
      await slow.run();
      await slow.row("Soup 1").getByRole("button").first().click();
      await scroll(page, 500);
      slow.hold();
      await load(page);
      await expect(page.locator("#app.still")).toHaveCount(1);
      await slow.isWhole();
      expect(await far(page)).toBe(500);
      const top = async (): Promise<number> => (await slow.row("Soup 10").boundingBox())?.y ?? 0;
      const before = await top();
      await slow.run();
      expect(await far(page)).toBe(500);
      expect(await top()).toBe(before);
      expect(slow.reader.mistakes).toEqual([]);
    });
  }
  test("and further down than the HTML has rows as soon as the script is there", async ({
    page,
    slow,
  }) => {
    await slow.open("/");
    await slow.run();
    await slow.row("Soup 1").getByRole("button").click();
    await scroll(page, 2500);
    slow.hold();
    await WAYS["because its script says so"](page);
    await expect(page.locator("#app.still")).toHaveCount(1);
    await slow.isWhole();
    expect(await far(page)).toBeGreaterThan(500);
    await slow.run();
    await expect.poll(() => far(page)).toBe(2500);
  });
  test("and also to the side", async ({ page, slow }) => {
    await slow.open("/days");
    await slow.run();
    const hours = page.getByRole("group", { name: "Hours" });
    const across = (): Promise<number> => hours.evaluate((view) => view.scrollLeft);
    await hours.evaluate((view) => (view.scrollLeft = 300));
    await isKept(page, 300);
    slow.hold();
    await page.reload({ waitUntil: "commit" });
    await slow.isWhole();
    expect(await across()).toBe(300);
    await slow.run();
    expect(await across()).toBe(300);
  });
});
test.describe("whoever comes back and is elsewhere by then stays there", () => {
  test("after a press while the page was still coming in", async ({ page, slow, site, copy }) => {
    await slow.open("/");
    await slow.run();
    await scroll(page, 500);
    const html = copy.read("dist/index.html");
    const [sends, more] = inTwo(html, html.indexOf("<template"));
    site.pages = sends;
    slow.hold();
    await page.reload({ waitUntil: "commit" });
    await slow.row("Salad 2").getByRole("button").click();
    more();
    await slow.isWhole();
    expect(await far(page)).toBe(0);
    await slow.run();
    expect(await far(page)).toBe(0);
    expect(await slow.rows()).toEqual(["Soup 1 0 Vote", "Salad 2 1 Vote"]);
  });
  test("after a turn of the wheel", async ({ page, slow }) => {
    await slow.open("/");
    await slow.run();
    await scroll(page, 500);
    slow.hold();
    await page.reload({ waitUntil: "commit" });
    await slow.isWhole();
    expect(await far(page)).toBe(500);
    const place = await dishes(page).boundingBox();
    await page.mouse.move(200, (place?.y ?? 0) + 40);
    await wheel(page, 0, -200);
    await expect.poll(() => far(page)).toBeLessThan(500);
    await stops(dishes(page));
    const own = await far(page);
    await slow.run();
    expect(await far(page)).toBe(own);
  });
});
