// One page, three looks. Each of them has to be the same page: with the same boxes at the same places to each other,
// and everything on it does what it did before. And nobody should notice who draws it.
import { expect, type Locator, type Page, test } from "playwright/test";
import {
  arrive,
  expectBoth,
  goAside,
  type Hatched,
  LOOKS,
  MOMENTS,
  openLook,
  QUICK,
  SIZES,
} from "./looks";
import { expectFaces } from "./pictures";

test.use(QUICK);
test.beforeEach(({ page }) => {
  // While somebody develops, the page says in the console what is wrong with it. Here, that counts.
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  page.on("console", (message) => expect.soft(message.text()).not.toMatch(/^Your chats/));
});

const app = (page: Page): Locator => page.locator("#app");
const button = (page: Page, name: string): Locator =>
  app(page).getByRole("button", { name, exact: true });
const link = (page: Page, name: string): Locator =>
  app(page).getByRole("link", { name, exact: true });
/** A row of the list. The recent chats at the side are links. */
const chat = (page: Page, name: string): Locator =>
  app(page).getByRole("button", { name: new RegExp(`^${name.replace("?", "\\?")} \\d+ member`) });
const chosen = (page: Page, name: string): Locator =>
  page.locator("#looks").getByRole("button", { name, exact: true });

async function openGarden(
  page: Page,
  look: string,
  {
    size = "desk",
    isPlain = false,
    more = "",
  }: { size?: keyof typeof SIZES; isPlain?: boolean; more?: string } = {},
): Promise<void> {
  await page.setViewportSize(SIZES[size]);
  await goAside(page);
  await page.goto(`/garden/index.html?look=${look}${isPlain ? "&plain" : ""}${more}`);
  if (isPlain) {
    await expect(app(page).getByRole("heading").first()).toBeVisible();
  } else {
    await expect(app(page).locator("canvas")).toBeVisible();
  }
  await expectFaces(page);
}
// --- the bones

test("every look has the same page below it, box for box", async ({ page }) => {
  // These have all boxes that there are.
  const moments = MOMENTS.filter(({ name }) => /menu|a name|no chats/.test(name));
  for (const moment of moments.filter(({ name, on }) => on === "desk" || name.includes("menu"))) {
    const pages: unknown[] = [];
    for (const look of LOOKS) {
      await openLook(page, { look, light: "light", moment }, true);
      const places = await page.evaluate(() => {
        const names = (window as unknown as Hatched).names();
        const nameOf = (one: Element | null | undefined): string =>
          names[one?.closest("[class^=b]")?.className ?? ""] ?? "";
        const all = [...document.querySelectorAll("#app [class^=b]")];
        /** What it says, and whether it stands beside the one before it, or below. */
        return all
          .filter((one) => one.checkVisibility())
          .map((one) => {
            const before = one.previousElementSibling;
            const [a, b] = [before, one].map((each) => each?.getBoundingClientRect());
            const isBeside = a !== undefined && b !== undefined && b.left >= a.right - 1;
            const place = before?.checkVisibility() ? (isBeside ? "beside" : "below") : "first";
            const words = [...one.childNodes].filter((node) => node instanceof Text);
            const says = words.map((node) => node.data).join("");
            return `${nameOf(one)} in ${nameOf(one.parentElement)}, ${place}: ${says}`;
          });
      });
      pages.push({ places, tree: await app(page).ariaSnapshot() });
    }
    const [bones, ...others] = pages;
    expect(others, moment.name).toEqual(others.map(() => bones));
  }
});

// --- what one can do

/** Everything that somebody can do on a desk. */
async function tryDesk(page: Page): Promise<void> {
  await expect(link(page, "Chats")).toHaveAttribute("aria-current", "page");
  await expect(link(page, "GitHub")).toHaveAttribute("href", /^https:/);
  await makeChat(page);
  // The list goes on below what one sees, also for a wheel.
  await chat(page, "Harbour picnic").hover();
  await page.mouse.wheel(0, 5000);
  await chat(page, "Who has my drill? 2").click();
  await expect(app(page).getByText("“Who has my drill? 2” would open here.")).toBeVisible();
  await button(page, "✕").click();
  await expect(button(page, "✕")).toBeHidden();
  // One stop for the Tab key, and the arrows go on from there.
  await chat(page, "Garden 2").focus();
  await page.keyboard.press("ArrowDown");
  await expect(chat(page, "Who has my drill? 2")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(app(page).getByText("“Garden 2” would open here.")).toBeVisible();
  await openMenu(page);
}
async function makeChat(page: Page): Promise<void> {
  const [ask, field] = [app(page).getByRole("dialog"), app(page).getByRole("textbox")];
  await button(page, "New Chat").click();
  await expect(field).toBeFocused();
  await expect(button(page, "Create")).toBeDisabled();
  // Numbers are words here, and no keys for the switch.
  await page.keyboard.type("Room 213");
  await expect(field).toHaveValue("Room 213");
  await page.keyboard.press("Enter");
  await expect(ask).toBeHidden();
  await expect(chat(page, "Room 213")).toHaveText(/1 member · just now/);
  for (const close of ["Escape", "Cancel", "beside"]) {
    await button(page, "New Chat").click();
    await page.keyboard.type("Never mind");
    if (close === "Escape") {
      await page.keyboard.press("Escape");
    } else if (close === "Cancel") {
      await button(page, "Cancel").click();
    } else {
      await page.mouse.click(5, 5);
    }
    await expect(ask).toBeHidden();
    await expect(button(page, "New Chat")).toBeFocused();
  }
  await expect(chat(page, "Never mind")).toHaveCount(0);
}
async function openMenu(page: Page): Promise<void> {
  await button(page, "Your account").click();
  await expect(link(page, "Profile")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(link(page, "Profile")).toBeHidden();
  await button(page, "Your account").click();
  await button(page, "Sign Out").click();
  await expect(link(page, "Profile")).toBeHidden();
  await expect(app(page).getByText("Ben would be signed out now.")).toBeVisible();
  await button(page, "✕").click();
}
/** And on a phone, where the sidebar is a drawer. */
async function tryPhone(page: Page): Promise<void> {
  await expect(link(page, "Chats")).toBeHidden();
  await makeChat(page);
  await button(page, "☰").click();
  await expect(link(page, "Chats")).toBeVisible();
  await page.mouse.click(380, 400);
  await expect(link(page, "Chats")).toBeHidden();
  await button(page, "☰").click();
  await button(page, "Your account").click();
  await button(page, "Sign Out").click();
  await expect(app(page).getByText("Ben would be signed out now.")).toBeVisible();
  await button(page, "✕").click();
  await expect(link(page, "Chats")).toBeHidden();
}
async function startAnew(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as Hatched).put({ chats: [] }));
  await expect(app(page).getByText("You don't have any chats yet.")).toBeVisible();
  await button(page, "Create Your First Chat").click();
  await page.keyboard.type("First");
  await button(page, "Create").click();
  await expect(chat(page, "First")).toBeVisible();
}
// Below the picture, the HTML is the same for all of them. So one of them shows what it does alone.
const DRAWN = [
  ...LOOKS.map((look) => [look, "engine"] as const),
  ["quickdraw", "browser"] as const,
];
for (const [look, who] of DRAWN) {
  const isPlain = who === "browser";
  test(`one can do everything in ${look} on a desk (drawn by the ${who})`, async ({ page }) => {
    await openGarden(page, look, { isPlain });
    await tryDesk(page);
    await startAnew(page);
  });
  test(`one can do everything in ${look} on a phone (drawn by the ${who})`, async ({ page }) => {
    await openGarden(page, look, { isPlain, size: "phone" });
    await tryPhone(page);
  });
}

// --- from one look to the next

test("the switch, or a key, puts another look on the page, and its address says which", async ({
  page,
}) => {
  await openGarden(page, "bones");
  await expect(chosen(page, "Bones")).toHaveAttribute("aria-pressed", "true");
  await chosen(page, "Office").click();
  await expect(chosen(page, "Office")).toHaveAttribute("aria-pressed", "true");
  await expect(chosen(page, "Bones")).not.toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/look=office/);
  await page.keyboard.press("3");
  await expect(page).toHaveURL(/look=quickdraw/);
  await page.keyboard.press("7");
  await expect(page).toHaveURL(/look=quickdraw/);
  await page.reload();
  await expect(chosen(page, "Quickdraw")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("1");
  await expect(chosen(page, "Bones")).toHaveAttribute("aria-pressed", "true");
});

test("whatever somebody has done stays as it is in another look", async ({ page }) => {
  await openGarden(page, "bones");
  const [view, row] = [app(page).locator(".v").last(), chat(page, "Snake league")];
  await view.evaluate((one) => one.scrollTo(0, 700));
  /** How far its words are from the upper edge of the list. Above that, and around the words, each look has room of its own. */
  const placeOf = async (): Promise<number> => {
    const { y = Number.NaN } = (await row.getByText("Snake league").boundingBox()) ?? {};
    return y - ((await view.boundingBox())?.y ?? Number.NaN);
  };
  const before = await placeOf();
  expect(before).toBeGreaterThan(0);
  await button(page, "New Chat").evaluate((one: HTMLElement) => one.click());
  await page.keyboard.type("Snake");
  for (const name of ["Office", "Quickdraw", "Bones"]) {
    await chosen(page, name).click();
    await expect(page).toHaveURL(new RegExp(`look=${name.toLowerCase()}`));
    await expect(app(page).getByRole("textbox")).toHaveValue("Snake");
    // One still reads the same chats there. Those above this one can only be a bit higher or lower now.
    expect(Math.abs((await placeOf()) - before), name).toBeLessThan(10);
  }
  await app(page).getByRole("textbox").press("End");
  await page.keyboard.type("s and ladders");
  await button(page, "Create").click();
  await expect(chat(page, "Snakes and ladders")).toHaveCount(1);
});

test("a look can come later, on a page that began with nothing but the bones", async ({
  page,
}, info) => {
  await openGarden(page, "board", { more: "&flat" });
  for (const look of ["quickdraw", "board", "office"]) {
    await openLook(page, { look, light: "dark", moment: { name: "the page", on: "desk" } }, false);
    await expectBoth(page, info);
  }
});

test("a thousand chats are as right as 24", async ({ page }, info) => {
  await openGarden(page, "quickdraw", { more: "&count=1000&flat" });
  for (const [to, key] of [
    [0.5, "2"],
    [0.93, "3"],
  ] as const) {
    await app(page)
      .locator(".v")
      .last()
      .evaluate((view, part) => view.scrollTo(0, view.scrollHeight * part), to);
    await page.keyboard.press(key);
    await arrive(page, 300);
    await expectBoth(page, info);
    expect(await app(page).locator(".r").count()).toBeLessThanOrEqual(210);
  }
});
