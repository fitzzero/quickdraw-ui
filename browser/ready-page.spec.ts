// The page of the parts to take: the way to each of them, its code to copy, and an address for all of that.
import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "playwright/test";
import { PARTS } from "../demo/parts/parts";
import { bringAxe, wrongOn } from "./axe";
import { Chat } from "./chat";
import { SIZES } from "./looks";
import { expectNothingWrong } from "./ready";
import { focus, PATIENT } from "./waits";

test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: SIZES.desk });
test.beforeEach(({ page }) => expectNothingWrong(page));

const read = (file: string): string => readFileSync(`demo/parts/${file}`, "utf8");
/** What somebody chooses from stands in here, and the code in there. Each is in a shadow root of its own. */
const list = (page: Page): Locator => page.locator("#list");
const code = (page: Page): Locator => page.locator("#code");
const app = (page: Page): Locator => page.locator("#app");
const choice = (page: Page, name: string): Locator =>
  list(page).getByRole("button", { name, exact: true });
const open = async (page: Page, asked: string): Promise<void> => {
  await page.goto(`/parts/index.html?after=0${asked}`);
  await expect(list(page).locator("[aria-current]")).toBeVisible();
};
/** One is at this part: the list says so, the tab, and what one sees. */
async function isAt(page: Page, name: string): Promise<void> {
  const { title = "", moments: [first] = [] } = PARTS.find((part) => part.name === name) ?? {};
  await expect(page).toHaveTitle(`${title} · Parts to take`);
  await expect(list(page).locator("[aria-current]")).toHaveText(title);
  await expect(app(page).getByText(first?.sees ?? "", { exact: true })).toBeVisible();
}
/** What the letters of a part look like, as its look says. */
const letters = (page: Page): Promise<string> =>
  app(page)
    .getByRole("heading")
    .first()
    .evaluate((title) => {
      const { color, font } = getComputedStyle(title);
      return `${color} ${font}`;
    });

test("the list leads to every part", async ({ page }) => {
  await open(page, "");
  await expect(list(page).getByRole("link")).toHaveText([
    ...PARTS.map(({ title }) => title),
    "A chat",
  ]);
  await expect(list(page).getByRole("link", { name: "A chat", exact: true })).toHaveAttribute(
    "href",
    "../talk/",
  );
  for (const { name, title } of PARTS) {
    await list(page).getByRole("link", { name: title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`\\?after=0&part=${name}&look=bones$`));
    await isAt(page, name);
  }
});

test("what doesn't exist is the first part, in the bones", async ({ page }) => {
  await open(page, "&part=question");
  const before = await letters(page);
  await open(page, "&part=nobody&look=nowhere");
  await isAt(page, "list");
  await expect(choice(page, "Bones")).toHaveAttribute("aria-pressed", "true");
  expect(await letters(page)).toBe(before);
});

test("a look and the code stand in the address, and the next part has the same look", async ({
  page,
}) => {
  await open(page, "&part=menu");
  await isAt(page, "menu");
  const bones = await letters(page);
  await choice(page, "Night").click();
  await expect(page).toHaveURL(/&look=night$/);
  await expect.poll(() => letters(page)).not.toBe(bones);
  const night = await letters(page);
  await page.reload();
  await isAt(page, "menu");
  await expect.poll(() => letters(page)).toBe(night);
  await choice(page, "Its code").click();
  await expect(page).toHaveURL(/&look=night&code$/);
  await expect(app(page).getByText("Ada Moss")).toBeHidden();
  await list(page).getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\?after=0&part=settings&look=night&code$/);
  await expect(code(page).getByRole("heading", { name: "Settings" })).toBeVisible();
  // Whoever wants another look wants to see it.
  await choice(page, "Office").click();
  await expect(page).toHaveURL(/&look=office$/);
  await isAt(page, "settings");
  await page.goBack();
  await expect(page).toHaveURL(/part=menu&look=night&code$/);
  await expect(code(page).getByRole("heading", { name: "A menu" })).toBeVisible();
});

test("a server that is down belongs to one part only", async ({ page }) => {
  await open(page, "&no");
  await expect(app(page).getByText("They couldn't come.")).toBeVisible();
  await choice(page, "Office").click();
  await expect(page).toHaveURL(/\bno\b/);
  await list(page).getByRole("link", { name: "A question" }).click();
  await isAt(page, "question");
  await expect(page).not.toHaveURL(/\bno\b/);
});

test("the code of each part is what stands in its files", async ({ page }) => {
  for (const { name } of PARTS) {
    const files = [read(`${name}/drawing.ts`), read(`${name}/app.ts`)];
    const asks = files.some((file) => file.includes('"../server"'));
    await open(page, `&part=${name}&code`);
    const shown = code(page).getByRole("group", { name: "Lines" });
    await expect(shown).toHaveCount(asks ? 3 : 2);
    expect(await shown.evaluateAll((all) => all.map((one) => one.textContent))).toEqual([
      ...files,
      ...(asks ? [read("server.ts")] : []),
    ]);
  }
});

test("“Copy” puts a file into the clipboard, to the letter", async ({ page, browserName }) => {
  if (browserName === "chromium") {
    // After a press, Chrome lets a page write there. Without a window, it asks first, and nobody can answer.
    await page.context().grantPermissions(["clipboard-write"]);
  }
  const chat = await Chat.open(page);
  await page.bringToFront();
  await open(page, "&part=question&code");
  const files = { "drawing.ts": "question/drawing.ts", "app.ts": "question/app.ts" };
  for (const [name, file] of Object.entries({ ...files, "../server.ts": "server.ts" })) {
    const copy = code(page).getByRole("button", { name: `Copy ${name}`, exact: true });
    await copy.click();
    await expect(code(page).getByRole("button", { name: "Copied" })).toHaveCount(1);
    expect(await chat.pasted()).toBe(read(file));
    await page.bringToFront();
    // After a while, one can see again what it's for.
    await expect(copy).toHaveText("Copy", PATIENT);
  }
});

test("without a clipboard nothing is copied, and one can mark the lines by hand", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await open(page, "&part=menu&code");
  const copy = code(page).getByRole("button", { name: "Copy app.ts" });
  await copy.click();
  await expect(copy).toHaveText("Copy");
  const line = code(page).getByText("export default drawing({", { exact: true });
  // Three clicks mark a line.
  await line.click({ clickCount: 3 });
  const marked = page.evaluate(() => {
    const { shadowRoot } = document.getElementById("code") as HTMLElement;
    const root = shadowRoot as ShadowRoot & { readonly getSelection?: () => Selection | null };
    return String(root.getSelection?.() ?? getSelection()).trim();
  });
  expect(await marked).toBe("export default drawing({");
});

test("with keys alone, one gets to a part, a look and its code", async ({ page }) => {
  await open(page, "");
  await focus(list(page).getByRole("link", { name: "A menu" }));
  await page.keyboard.press("Enter");
  await isAt(page, "menu");
  await focus(choice(page, "Night"));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/&look=night$/);
  await expect(choice(page, "Night")).toBeFocused();
  await focus(choice(page, "Its code"));
  await page.keyboard.press("Space");
  await expect(code(page).getByRole("heading", { name: "A menu" })).toBeVisible();
  await expect(choice(page, "Its code")).toBeFocused();
});

test.describe("on a phone", () => {
  test.use({ viewport: SIZES.phone });
  test("what one has chosen is in sight, and nothing is wider than the window", async ({
    page,
  }) => {
    for (const asked of ["&part=nothing&look=night", "&part=nothing&look=night&code"]) {
      await open(page, asked);
      for (const chosen of [list(page).locator("[aria-current]"), choice(page, "Night")]) {
        // It can end between two pixels.
        await expect(chosen).toBeInViewport({ ratio: 0.98 });
      }
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(wide).toBeLessThanOrEqual(SIZES.phone.width);
    }
  });
});

test("whoever can't see the code finds nothing in the way", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "The HTML is the same everywhere");
  for (const size of Object.values(SIZES)) {
    await page.setViewportSize(size);
    await open(page, "&part=question&code");
    await expect(code(page).getByRole("heading", { name: "app.ts" })).toBeVisible();
    await bringAxe(page);
    const wrong = await wrongOn(page);
    expect(wrong.filter((one) => !one.startsWith("aria-allowed-role: <main"))).toEqual([]);
  }
});
