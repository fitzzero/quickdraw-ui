// The lab, used like a person uses it: every part and page in all its looks, side by side or one of them alone.
import { expect, type Locator, type Page, test } from "playwright/test";
import { expectSame } from "./pictures";
import { runApp } from "./run-app";
import { enter } from "./waits";

const [DESK, PHONE] = [
  { width: 1500, height: 900 },
  { width: 390, height: 844 },
];
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

const CHATS = "#your-chats/Your+chats";
const open = async (page: Page, address = ""): Promise<void> => {
  await page.goto(`/${address}`);
  await expect(title(page)).toBeVisible();
};
/** What the lab itself says at the top. The looks have titles of their own. */
const title = (page: Page): Locator => page.getByRole("heading", { level: 1 }).first();
/** What stands above each look, in order. */
const looks = (page: Page): Locator => page.locator("figcaption");
const look = (page: Page, says: string): Locator =>
  page.getByRole("figure", { name: says, exact: true });
const link = (page: Page, name: string): Locator => page.getByRole("link", { name, exact: true });
/** What the engine draws. Whatever the browser draws needs none. */
const canvas = (page: Page): Locator => page.locator("canvas:visible");
/** One of the switches: "Words", "Long". */
const choose = (page: Page, says: string): Promise<void> =>
  page.locator(".qd a").getByText(says, { exact: true }).or(link(page, says)).first().click();
const isAt = (page: Page, address: string): Promise<void> =>
  expect.poll(() => new URL(page.url()).hash).toBe(address);

test("all parts and pages stand at the left, and all looks of one of them side by side", async ({
  page,
}) => {
  await open(page);
  // Whoever comes without an address gets the first one, and an address for it.
  await isAt(page, "#chats/Chats");
  await expect(looks(page)).toHaveText(["as usual", "empty", "Ask"]);
  const here = page.getByRole("navigation").getByRole("link", { name: "Chats, 3 states" });
  await expect(here).toHaveAttribute("aria-current", "page");
  await expect(look(page, "empty").getByText("No chats yet.")).toBeVisible();
  await expect(look(page, "as usual").getByText("No chats yet.")).toBeHidden();
  await expect(look(page, "Ask").getByRole("dialog")).toBeVisible();
  await link(page, "Your chats, 5 states").click();
  await isAt(page, CHATS);
  await expect(title(page)).toHaveText("Your chats");
  await expect(looks(page)).toHaveCount(5);
  await expect(canvas(page)).toHaveCount(0);
  await page.goBack();
  await expect(looks(page)).toHaveText(["as usual", "empty", "Ask"]);
});

test("a press on a look opens it alone, and it works there", async ({ page }) => {
  await open(page);
  await link(page, "Ask").click();
  await isAt(page, "#chats/Chats?state=Ask");
  await expect(canvas(page)).toHaveCount(1);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("Team lunch");
  await expect(dialog.getByRole("textbox")).toHaveValue("Team lunch");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(dialog).toBeVisible();
  // The first Escape is for the dialog, and the next one leads back.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await isAt(page, "#chats/Chats?state=Ask");
  await page.keyboard.press("Escape");
  await isAt(page, "#chats/Chats");
  await expect(looks(page)).toHaveCount(3);
  await expect(canvas(page)).toHaveCount(0);
  await expect(link(page, "Ask")).toBeFocused();
  await page.goBack();
  await expect(dialog).toBeVisible();
  await link(page, "All 3 states").click();
  await expect(looks(page)).toHaveCount(3);
});

test("each switch changes what one sees, and the same address is always the same picture", async ({
  page,
}, info) => {
  // Each switch shows in this one.
  const start = "#one-chat/Chat+page";
  await open(page, start);
  const picture = (): Promise<Buffer> => page.locator(".shelf").screenshot();
  const seen = [await picture()];
  const ways: readonly (readonly [says: string, address: string])[] = [
    ["On a phone", "on=phone"],
    ["Night", "on=phone&light=dark"],
    ["Violet", "on=phone&light=dark&skin=Violet"],
    ["Long", "on=phone&light=dark&words=long&skin=Violet"],
    ["Filled", "on=phone&light=dark&words=long&fields=filled&skin=Violet"],
    ["Disabled", "on=phone&light=dark&words=long&buttons=disabled&fields=filled&skin=Violet"],
  ];
  for (const [says, address] of ways) {
    await choose(page, says);
    await isAt(page, `${start}?${address}`);
    const now = await picture();
    expect(
      seen.some((before) => before.equals(now)),
      says,
    ).toBe(false);
    seen.push(now);
  }
  await page.reload();
  await expect(looks(page).first()).toBeVisible();
  await expectSame(page, info, { html: seen.at(-1) as Buffer, engine: await picture() });
  // Back to as usual, one after another.
  for (const [k] of ways.entries()) {
    await page.goBack();
    const [, address] = ways[ways.length - 2 - k] ?? [];
    await isAt(page, address === undefined ? start : `${start}?${address}`);
  }
  await expectSame(page, info, { html: seen[0] as Buffer, engine: await picture() });
});

/** Without its round corners, because behind those one sees whatever is around it. */
async function insideOf(frame: Locator): Promise<Buffer> {
  const { x, y, width, height } = (await frame.boundingBox()) ?? {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  };
  const clip = { x: x + 8, y: y + 8, width: width - 16, height: height - 16 };
  return frame.page().screenshot({ clip });
}
test("one look alone is the same picture as beside the others, whoever draws it", async ({
  page,
}, info) => {
  // Large enough for a phone in its own size.
  await page.setViewportSize({ width: 1500, height: 1100 });
  for (const address of [
    "#chats/Chats?on=phone",
    "#chats/Chats?on=phone&light=dark&skin=Violet",
    "#chats/Chats?on=phone&skin=Without+names&words=long",
    "#one-chat/Messages?on=phone",
  ]) {
    await open(page, address);
    const html = await insideOf(look(page, "empty").locator(".frame"));
    await link(page, "empty").click();
    await expect(canvas(page)).toBeVisible();
    const engine = await insideOf(page.locator(".alone .frame"));
    await expectSame(page, info, { html, engine });
  }
});

test("one finds a part by its name, and Enter leads there", async ({ page }) => {
  await open(page);
  const find = page.getByRole("textbox", { name: "Find a part or a page" });
  await find.fill("plan");
  await expect(page.getByRole("link", { name: /states?$/ })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await isAt(page, "#menus/Plans");
  await expect(looks(page)).toHaveText(["as usual", "Order", "Plan menu", "New plan"]);
  await find.fill("dragons");
  await expect(page.getByText("Nothing here is called that.")).toBeVisible();
  // By the drawing that it comes from, too.
  await find.fill("one-chat");
  await expect(link(page, "Messages, 3 states")).toBeVisible();
});

test("a part says on how many pages it is, and leads there", async ({ page }) => {
  await open(page, "#one-chat/Chat+page.Main.Messages");
  await expect(title(page)).toHaveText("Messages");
  await page.getByRole("button", { name: "On 2 pages" }).click();
  await link(page, "Chat phone").click();
  await isAt(page, "#one-chat/Chat+phone");
});

test("nobody gets lost behind an old address, or behind one that somebody has typed", async ({
  page,
}) => {
  await open(page, "#chats/Gone?state=long+ago&on=watch");
  await expect(title(page)).toHaveText("Nothing here is called that");
  await link(page, "Chats, 3 states").click();
  await expect(looks(page)).toHaveCount(3);
  // A look that isn't there any more: one sees all the others, and nothing says that it's alone.
  await open(page, "#chats/Chats?state=long+ago");
  await expect(looks(page)).toHaveCount(3);
  await expect(page.getByText("All 3 states")).toBeHidden();
  // The name alone says enough.
  await open(page, "#Messages");
  await expect(link(page, "Messages, 3 states")).toHaveAttribute("aria-current", "page");
  await expect(looks(page)).toHaveCount(3);
  // What is only there for a phone has no entry of its own. Its name leads to the same page, on a phone.
  await open(page, "#your-chats/Your+chats+phone?light=dark");
  await isAt(page, "#your-chats/Your+chats?on=phone&light=dark");
  await expect(title(page)).toHaveText("Your chats");
});

test.describe("a part of each shape", () => {
  const go = (page: Page, address: string): Promise<string> =>
    page.evaluate((to) => {
      location.hash = to;
      return to;
    }, address);
  /** The place of a look, in the pixels of the part itself, once it's laid out. */
  const sizeOf = async (
    page: Page,
    says: string,
  ): Promise<Record<"x" | "y" | "w" | "h", number>> => {
    const size = await look(page, says)
      .locator(".page")
      .evaluate(async (one) => {
        const isEmpty = (): boolean => {
          const { width, height } = one.getBoundingClientRect();
          return width === 0 || height === 0;
        };
        while (one.isConnected && isEmpty()) await new Promise(requestAnimationFrame);
        const { x, y, width, height } = one.getBoundingClientRect();
        const scale = width / (one as HTMLElement).offsetWidth;
        const [w, h] = [Math.round(width / scale), Math.round(height / scale)];
        return one.isConnected ? { x, y, w, h } : undefined;
      });
    // Another one has taken its place meanwhile
    return size ?? sizeOf(page, says);
  };

  test("is as large as on its pages, on a desk and on a phone", async ({ page }) => {
    await runApp(page, "lab-parts.ts", [1500, 900], true);
    await expect(looks(page)).toHaveText(["as usual", "Menu"]);
    // The page itself is 800 high, and has an edge of 12 in the bones. That of the drawer is 18.
    expect(await sizeOf(page, "as usual")).toMatchObject({ w: 240, h: 776 });
    await go(page, "#app/Side?on=phone");
    await expect.poll(() => sizeOf(page, "as usual")).toMatchObject({ w: 240, h: 808 });
    // A bar is as wide as the page leaves it, so each of its looks has a line of its own.
    await go(page, "#app/Bar");
    await expect(looks(page)).toHaveText(["as usual", "busy"]);
    const [one, two] = [await sizeOf(page, "as usual"), await sizeOf(page, "busy")];
    expect(one).toMatchObject({ w: 982, h: 60 });
    expect([two.x, two.y > one.y]).toEqual([one.x, true]);
    // And a card is only as high as its words.
    await go(page, "#app/Card");
    await expect(looks(page)).toHaveText(["as usual"]);
    const card = await sizeOf(page, "as usual");
    expect(card.w).toBe(300);
    expect(card.h).toBeLessThan(60);
  });

  test("stands alone without its page, also with its menu open", async ({ page }) => {
    await runApp(page, "lab-parts.ts", [1500, 900], true);
    await expect(look(page, "Menu").getByRole("button", { name: "Sign out" })).toBeVisible();
    await expect(look(page, "as usual").getByText("Sign out")).toBeHidden();
    for (const device of ["", "&on=phone"]) {
      await go(page, `#app/Side?state=Menu${device}`);
      await expect(canvas(page)).toBeVisible();
      await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
      await expect(page.getByText("Nothing is new here")).toHaveCount(0);
      await expect(page.getByText("Ada Moss")).toHaveCount(0);
    }
    // On its page for a phone, both of them open: the drawer, and the menu in there.
    await go(page, "#app/Home?on=phone&state=Drawer");
    await expect(link(page, "Start")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
    await page.getByRole("button", { name: "Ada" }).click();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  });
});

test("a field that is a part shows by itself what is wrong with it", async ({ page }) => {
  await runApp(page, "lab-fields.ts", [1500, 900], true);
  await expect(looks(page)).toHaveText(["as usual", "wrong"]);
  const [post, reply] = ["No post gets there", "Nobody can answer that"] as const;
  const usual = look(page, "as usual");
  const wrong = look(page, "wrong");
  for (const says of [post, reply]) {
    await expect(wrong.getByText(says)).toBeVisible();
    await expect(usual.getByText(says)).toBeHidden();
  }
  await expect(wrong.locator("[aria-invalid=true]")).toHaveCount(2);
  await expect(usual.locator("[aria-invalid=true]")).toHaveCount(0);
  // Alone, both of them begin like that, and one lets go of each by itself.
  await link(page, "wrong").click();
  await isAt(page, "#app/Join?state=wrong");
  const alone = page.locator(".alone");
  await expect(alone.locator("[aria-invalid=true]")).toHaveCount(2);
  await alone.getByRole("button", { name: "What else there is to see" }).click();
  const choice = alone.getByRole("group", { name: "Post" }).getByRole("button", { name: "wrong" });
  await expect(choice).toHaveAttribute("aria-pressed", "true");
  await choice.click();
  await expect(alone.getByText(post)).toBeHidden();
  await expect(alone.getByText(reply)).toBeVisible();
  await expect(alone.locator("[aria-invalid=true]")).toHaveCount(1);
});

test("with keys alone, one gets to a look, works with it, and is back where one was", async ({
  page,
}) => {
  await open(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox", { name: "Find a part or a page" })).toBeFocused();
  await page.keyboard.type("plans");
  await page.keyboard.press("Enter");
  await isAt(page, "#menus/Plans");
  const wanted = link(page, "Order");
  for (let k = 0; k < 40 && !(await wanted.evaluate((one) => one.matches(":focus"))); k++) {
    await page.keyboard.press("Tab");
  }
  await expect(wanted).toBeFocused();
  await page.keyboard.press("Enter");
  await isAt(page, "#menus/Plans?state=Order");
  await expect(canvas(page)).toBeVisible();
  // A switch keeps the keys, although the page below it is another one then.
  const night = link(page, "Night");
  await enter(night);
  await isAt(page, "#menus/Plans?state=Order&light=dark");
  await expect(canvas(page)).toBeVisible();
  await expect(night).toBeFocused();
  await page.goBack();
  await expect(canvas(page)).toBeVisible();
  await page.locator(".alone").getByRole("button").first().focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await isAt(page, "#menus/Plans");
  await expect(wanted).toBeFocused();
});

test.describe("on a phone", () => {
  test.use({ viewport: PHONE, hasTouch: true });
  test("the list and the switches open over the looks, and those stand below each other", async ({
    page,
  }) => {
    await open(page);
    await isAt(page, "#chats/Chats?on=phone");
    const [first, second] = [look(page, "as usual"), look(page, "empty")];
    const [one, two] = [await first.boundingBox(), await second.boundingBox()];
    expect(two?.x).toBe(one?.x);
    expect((one?.x ?? 0) + (one?.width ?? 0)).toBeLessThanOrEqual(PHONE.width);
    await page.getByRole("button", { name: "How one looks at it" }).tap();
    for (const says of ["Night", "Long"]) {
      const choice = link(page, says);
      expect((await choice.boundingBox())?.height).toBeGreaterThanOrEqual(40);
      await choice.tap();
      // It stays open, because one may want to press more of them.
      await expect(choice).toHaveAttribute("aria-current", "page");
    }
    await isAt(page, "#chats/Chats?on=phone&light=dark&words=long");
    await page.keyboard.press("Escape");
    await expect(link(page, "Night")).toBeHidden();
    await page.getByRole("button", { name: "All parts and pages" }).tap();
    const plans = page.getByRole("link", { name: /^Plans/ });
    expect((await plans.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await plans.tap();
    await isAt(page, "#menus/Plans?on=phone&light=dark&words=long");
    await expect(plans).toBeHidden();
    await link(page, "New plan").tap();
    await expect(page.getByRole("button", { name: /^Create/ })).toBeVisible();
    await link(page, "All 4 states").tap();
    await expect(looks(page)).toHaveCount(4);
  });

  test("a finger reaches the last of more skins than fit beside each other", async ({ page }) => {
    await open(page);
    const more = page.getByRole("button", { name: "How one looks at it" });
    const [first, last] = [link(page, "Bones"), link(page, "Green")];
    await more.tap();
    await expect(first).toBeInViewport({ ratio: 1 });
    await expect(last).not.toBeInViewport();
    // Its row scrolls, and isn't only cut off.
    const sideways = (one: Element): string => getComputedStyle(one.closest(".v") ?? one).overflowX;
    expect(await last.evaluate(sideways)).toBe("auto");
    await last.tap();
    await isAt(page, "#chats/Chats?on=phone&skin=Green");
    await page.keyboard.press("Escape");
    await expect(last).toBeHidden();
    // Whoever comes back sees at once which one it is.
    await more.tap();
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(first).not.toBeInViewport();
  });
});

test("an app with a look for each drawing gives a function, and gets its page back when the lab closes", async ({
  page,
}) => {
  await runApp(page, "lab-app.ts", [1200, 800], true);
  await expect(looks(page)).toHaveText(["as usual", "asleep"]);
  const ground = (name: string): Promise<string> =>
    page.evaluate((which) => (window as unknown as { asked: string[] }).asked.join(which), name);
  expect(await ground(" ")).toContain("zoo");
  await expect(link(page, "Back to the app")).toHaveAttribute("href", "/home");
  await link(page, "back, 2 states").click();
  await expect(looks(page)).toHaveText(["as usual", "signed out"]);
  await expect(look(page, "as usual").getByText("Signed in").first()).toBeVisible();
  await expect(look(page, "signed out").getByText("Signed out").first()).toBeVisible();
  await link(page, "signed out").click();
  await expect(canvas(page)).toBeVisible();
  await expect(page.locator(".alone").getByText("Signed out").first()).toBeVisible();
  await page.evaluate(() => (window as unknown as { lab: { close(): void } }).lab.close());
  await expect(page.locator("#app > *")).toHaveCount(0);
});

test("an app of 30 pages with 90 parts is there at once, because it only makes the looks that one sees", async ({
  page,
}) => {
  await runApp(page, "lab-many.ts", [1300, 900], true);
  // It's quick for as long as it lays out nothing else but itself and those: all other work is next to nothing.
  const { laid, seen } = await page.evaluate(
    () => (window as unknown as { opened: { laid: number; seen: number } }).opened,
  );
  expect(seen).toBeGreaterThan(0);
  expect(laid).toBe(1 + seen);
  await expect(page.getByRole("link", { name: /states?$/ })).toHaveCount(120);
  const made = (): Promise<number> => page.locator("figure main").count();
  await expect(looks(page)).toHaveCount(24);
  expect(await made()).toBeLessThan(18);
  await page.locator(".shelf").evaluate((shelf) => shelf.scrollTo(0, shelf.scrollHeight));
  await expect(page.locator("figure").last().locator("main, [role=group]").first()).toBeVisible();
  // As many pages as this don't fit into the window, so they scroll.
  await link(page, "Part 0, 2 states").click();
  await page.getByRole("button", { name: "On 30 pages" }).click();
  const last = link(page, "Page 29");
  await expect(last).not.toBeInViewport();
  await last.click();
  await expect(title(page)).toHaveText("Page 29");
});

test("in a subfolder, the chats and the garden still load their faces and logo", async ({
  page,
}) => {
  await page.route("**/experimental/lab/**", async (route) => {
    const url = new URL(route.request().url());
    url.pathname = url.pathname.replace(/^\/experimental\/lab/, "") || "/";
    const response = await route.fetch({ url: url.toString() });
    await route.fulfill({ response });
  });
  await page.goto("/experimental/lab/chats/index.html?every=0&faces");
  await expect.poll(() => page.locator('[data-picture="there"]').count()).toBeGreaterThan(0);

  await page.goto("/experimental/lab/garden/index.html");
  await expect(page.locator('[data-picture="there"]')).toHaveCount(1);
});

test("Every input shows its summary above the shelf and runs its recipes in Try", async ({
  page,
}) => {
  await open(page, "#every-input/Every+input");
  await expect(title(page)).toHaveText("Every input");
  // Summary of active inputs stands above the shelf.
  await expect(page.getByText(/E-mail address: email, can be wrong/)).toBeVisible();
  await expect(page.getByText(/Shirt size: one out of a list, can be wrong/)).toBeVisible();
  await expect(looks(page)).toContainText(["as usual", "wrong"]);

  // Open Try and exercise the interactive recipes.
  await link(page, "as usual").click();
  await isAt(page, "#every-input/Every+input?state=usual");
  await expect(canvas(page)).toBeVisible();
  const alone = page.locator(".alone");

  // Stars: accessible names ("1 star".."5 stars") and live selection.
  const threeStars = alone.getByRole("radio", { name: "3 stars" });
  await threeStars.click();
  await expect(threeStars).toBeChecked();

  // Number with − and +: steps the sibling takes("number") field.
  const guests = alone.getByRole("textbox", { name: "Guests" });
  await alone.getByRole("button", { name: "One more" }).click();
  await expect(guests).toHaveValue("3");
  await alone.getByRole("button", { name: "One less" }).click();
  await expect(guests).toHaveValue("2");

  // "Other: …": reveals the sibling "Where?" field when "Other" is chosen and hides it again otherwise.
  const otherField = alone.getByRole("textbox", { name: "Where?" });
  await expect(otherField).toBeHidden();
  await alone.getByRole("radio", { name: "Other" }).click();
  await expect(otherField).toBeVisible();
  await alone.getByRole("radio", { name: "A friend" }).click();
  await expect(otherField).toBeHidden();

  // Cards to choose from: first card starts pressed, pressing another moves selection there.
  const berthCards = alone.getByRole("button", { name: /Inner harbour/ });
  expect(await berthCards.count()).toBeGreaterThanOrEqual(3);
  await expect(berthCards.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(berthCards.nth(1)).not.toHaveAttribute("aria-pressed", "true");
  await berthCards.nth(1).click();
  await expect(berthCards.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(berthCards.nth(0)).not.toHaveAttribute("aria-pressed", "true");
});
