// Whoever listens finds exactly one main title on every page, also after going there and back.
import { expect, type Page, test } from "playwright/test";
import { runApp } from "./run-app";
import type { App, State } from "./titles-app";

const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as App).set(to), change);
/**
 * All titles that are there, each with its rank. For `getByRole`, an `<h1>` always has the first one, whatever `aria-level`
 * says, and for a browser it hasn't.
 */
const titles = (page: Page): Promise<readonly string[]> =>
  page
    .getByRole("heading")
    .evaluateAll((all) =>
      all.map(
        (one) =>
          `${one.getAttribute("aria-level") ?? one.localName.slice(1)} ${one.textContent ?? ""}`,
      ),
    );
/** The same, as Chrome tells it to a screen reader. */
async function heard(page: Page): Promise<readonly string[]> {
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send("Accessibility.getFullAXTree");
  await session.detach();
  return nodes
    .filter(({ ignored, role }) => !ignored && role?.value === "heading")
    .map(({ name, properties = [] }) => {
      const level = properties.find((one) => one.name === "level")?.value.value;
      return `${String(level)} ${String(name?.value)}`;
    });
}

for (const isPlain of [false, true]) {
  test(`each page has one main title (drawn by the ${isPlain ? "browser" : "engine"})`, async ({
    page,
    browserName,
  }) => {
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await runApp(page, "titles-app.ts", [400, 600], isPlain);
    const expectTitles = async (wanted: readonly string[]): Promise<void> => {
      await expect.poll(() => titles(page)).toEqual(wanted);
      if (browserName === "chromium") {
        await expect.poll(() => heard(page)).toEqual(wanted);
      }
    };
    const said = page.locator("[aria-level]");
    await expectTitles(["1 Your chats"]);
    await expect(said).toHaveCount(0);
    for (let k = 0; k < 2; k++) {
      await page.getByRole("button", { name: "Open" }).click();
      await expectTitles(["1 Night walk", "2 Your chats"]);
      await page.getByRole("button", { name: "Back" }).click();
      await expectTitles(["1 Your chats"]);
      // Its tag says that already.
      await expect(page.locator("h1")).not.toHaveAttribute("aria-level");
    }
    // One in a dialog never gets it.
    await set(page, { isAsking: true });
    await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("Sure?");
    await expect.poll(() => titles(page)).toContain("2 Sure?");
  });
}
