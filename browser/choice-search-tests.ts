// Playwright browser tests for 10,000-option searchable single and multi-chip (`several`) choices,
// virtualized marked-row retention, Escape dialog layering, out-of-order `onSearch` race safety,
// phone `visualViewport` keyboard bounds, look-dressed desktop closed choices vs phone `<select>`,
// and `axe-core` accessibility across Chromium, Firefox, and WebKit.
import type { Option } from "@fitzzero/quickdraw-ui/draw";
import { expect, type Page, test } from "playwright/test";
import { bringAxe, wrongOn } from "./axe";
import type { App, State } from "./choice-app";
import { runApp } from "./run-app";
import { focus, quiet } from "./waits";

type Shown = Window & { readonly app: App };
type Always = (name: string, run: (page: Page, browserName: string) => Promise<void>) => void;

const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);
const heard = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.heard());
const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.said);

export function registerSearchChoiceTests(always: Always): void {
  registerTenThousandTests(always);
  registerSeveralAndDialogTests(always);
  registerAsyncSearchTests(always);
  registerDeviceTests();
}

function registerTenThousandTests(always: Always): void {
  always(
    "10,000 options filter by prefix and diacritics, virtualize to <= 200 DOM rows while keeping the marked row, and restore on blur",
    async (page) => {
      await set(page, { mode: "invite" });
      const who = page.getByRole("combobox", { name: "Who comes along?", exact: true });
      await expect(who).toHaveAttribute("aria-expanded", "false");
      await who.click();
      await expect(who).toBeFocused();
      await expect(who).toHaveAttribute("aria-expanded", "true");

      const options = page.getByRole("listbox").getByRole("option");
      const mountedCount = await options.count();
      expect(mountedCount).toBeGreaterThan(0);
      expect(mountedCount).toBeLessThanOrEqual(200);

      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      const activeId = await who.getAttribute("aria-activedescendant");
      expect(activeId).toBeTruthy();
      await page.evaluate(() => {
        const scroller = document.querySelector("[role=listbox]")?.parentElement;
        if (scroller) {
          scroller.scrollTop = 5000 * 46;
          scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
        }
      });
      await quiet(page);
      await expect(page.locator(`#${activeId}`)).toHaveAttribute("aria-selected", "true");
      expect(await options.count()).toBeLessThanOrEqual(201);

      await who.fill("elod");
      await expect(options).toHaveCount(1);
      await expect(options.first()).toHaveText("Élodie Laurent");
      await page.keyboard.press("Enter");
      expect(await heard(page)).toEqual(['who "elodie"']);
      await expect(who).toHaveValue("Élodie Laurent");
      await expect(who).toHaveAttribute("aria-expanded", "false");
      await expect(who).toBeFocused();

      await who.fill("zzzz-no-match");
      await expect(page.getByText("Nothing fits")).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(who).toHaveValue("Élodie Laurent");
      await expect(who).toHaveAttribute("aria-expanded", "false");
      await expect(page.getByRole("combobox", { name: "Guests", exact: true })).toBeFocused();
      expect(await said(page)).toEqual([]);
    },
  );
}

function registerSeveralAndDialogTests(always: Always): void {
  always(
    "several search choices show wrapping chips, remove middle chip on ✕ without losing focus, remove last chip on Backspace, and create dynamic Add rows",
    async (page) => {
      await set(page, { mode: "invite", allowCreate: true });
      const who = page.getByRole("combobox", { name: "Who comes along?", exact: true });
      await who.click();
      await who.fill("Robin");
      const listboxOptions = page.getByRole("listbox").getByRole("option");
      const addOption = listboxOptions.filter({ hasText: 'Add "Robin"' });
      await expect(addOption).toBeVisible();
      await addOption.click();
      expect(await heard(page)).toEqual(['who "add:Robin"']);
      await expect(who).toHaveValue("Robin");
      await expect(who).toBeFocused();

      const guests = page.getByRole("combobox", { name: "Guests", exact: true });
      const guestsBox = guests.locator("../..");
      const initialHeight = await guestsBox.evaluate((el) => el.getBoundingClientRect().height);
      for (const [query, id] of [
        ["Ada", "ada"],
        ["Katherine", "katherine"],
        ["Cleopatra", "cleo"],
        ["Grace", "grace"],
      ] as const) {
        await guests.fill(query);
        await listboxOptions.first().click();
        await expect(guests).toBeFocused();
        await expect(guests).toHaveValue("");
        expect((await heard(page)).at(-1)).toContain(id);
      }
      await expect
        .poll(() => guestsBox.evaluate((el) => el.getBoundingClientRect().height))
        .toBeGreaterThan(initialHeight + 16);

      await page.getByRole("button", { name: "Remove Katherine Johnson" }).click();
      await expect(guests).toBeFocused();
      expect(await heard(page)).toEqual(['guests ["ada","cleo","grace"]']);

      await page.keyboard.press("Backspace");
      await expect(guests).toBeFocused();
      expect(await heard(page)).toEqual(['guests ["ada","cleo"]']);
    },
  );

  always(
    "Escape inside a dialog closes only the open search list first and closes the dialog on the second press",
    async (page) => {
      await set(page, { mode: "invite" });
      await page.getByRole("button", { name: "Open dialog" }).click();
      const inside = page.getByRole("combobox", { name: "Co-host", exact: true });
      await expect(inside).toBeVisible();
      await inside.click();
      await inside.fill("Ada");
      await expect(inside).toHaveAttribute("aria-expanded", "true");

      await page.keyboard.press("Escape");
      await expect(inside).toHaveAttribute("aria-expanded", "false");
      await expect(inside).toHaveValue("");
      await expect(inside).toBeVisible();
      expect(await heard(page)).toEqual([]);

      await page.keyboard.press("Escape");
      await expect(inside).toBeHidden();
      expect(await heard(page)).toEqual(["dialog-closed"]);
    },
  );
}

function registerAsyncSearchTests(always: Always): void {
  always(
    "slow out-of-order onSearch aborts older queries, hides stale results while waiting, shows custom empty copy, and keeps several chip labels",
    async (page) => {
      await set(page, {
        mode: "invite",
        whoServer: true,
        whoOptions: undefined,
        emptyWords: "Nobody by that name",
        guestsServer: true,
        guestsOptions: [{ id: "ada", says: "Ada Lovelace" }],
      });
      const who = page.getByRole("combobox", { name: "Who comes along?", exact: true });
      await who.click();
      await expect(page.getByText("One moment…")).toBeVisible();

      await who.fill("al");
      await who.fill("be");
      const aborted = await page.evaluate(() => (window as unknown as Shown).app.aborted());
      expect(aborted).toContain("al");

      const respondWho = (q: string, items: readonly Option[] | undefined): Promise<boolean> =>
        page.evaluate(([query, list]) => (window as unknown as Shown).app.respondWho(query, list), [
          q,
          items,
        ] as const);
      const options = page.getByRole("listbox").getByRole("option");
      expect(await respondWho("be", [{ id: "ben", says: "Benjamin" }])).toBe(true);
      await expect(options.filter({ hasText: "Benjamin" })).toBeVisible();
      expect(await respondWho("al", [{ id: "albert", says: "Albert" }])).toBe(false);
      await expect(options).toHaveText(["Benjamin"]);

      await who.fill("zz");
      await expect(options).toHaveCount(0);
      await expect(page.getByText("One moment…")).toBeVisible();
      expect(await respondWho("zz", [])).toBe(true);
      await expect(page.getByText("Nobody by that name")).toBeVisible();

      const guests = page.getByRole("combobox", { name: "Guests", exact: true });
      await guests.click();
      await options.filter({ hasText: "Ada Lovelace" }).click();
      await guests.fill("Ben");
      await page.evaluate(() =>
        (window as unknown as Shown).app.respondGuests("Ben", [{ id: "ben", says: "Benjamin" }]),
      );
      await options.filter({ hasText: "Benjamin" }).click();
      await expect(page.getByRole("button", { name: "Remove Ada Lovelace" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Remove Benjamin" })).toBeVisible();
      const events = await heard(page);
      expect(events).toContain('guests ["ada","ben"]');
      expect(events.at(-1)).toBe('search-guests ""');
    },
  );
}

function registerDeviceTests(): void {
  test("on a phone with its keyboard open, the search list stays between the field and visualViewport and axe reports zero violations", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await runApp(page, "choice-app.ts", [390, 844], false);
    await set(page, { mode: "invite" });
    await bringAxe(page);

    const who = page.getByRole("combobox", { name: "Who comes along?", exact: true });
    await focus(who);
    await page.keyboard.press("ArrowDown");
    await expect(who).toHaveAttribute("aria-expanded", "true");

    const bounds = await page.evaluate(async () => {
      const vv = window.visualViewport;
      if (vv) {
        Object.defineProperty(vv, "height", { configurable: true, get: () => 340 });
        Object.defineProperty(vv, "offsetTop", { configurable: true, get: () => 0 });
        vv.dispatchEvent(new Event("resize"));
      }
      await new Promise(requestAnimationFrame);
      const fieldRect = document
        .querySelector('[role=combobox][aria-expanded="true"]')
        ?.parentElement?.getBoundingClientRect();
      const popupRect = document
        .querySelector("[role=listbox]")
        ?.parentElement?.parentElement?.getBoundingClientRect();
      return {
        fieldBottom: fieldRect?.bottom ?? 0,
        popupTop: popupRect?.top ?? 0,
        popupBottom: popupRect?.bottom ?? 0,
      };
    });
    expect(bounds.popupTop).toBeGreaterThanOrEqual(bounds.fieldBottom - 1);
    expect(bounds.popupBottom).toBeLessThanOrEqual(334);
    expect(await wrongOn(page)).toEqual([]);
  });

  test("a look with options upgrades a closed choice on a computer and leaves the native select on a phone", async ({
    browser,
  }) => {
    const deskContext = await browser.newContext({ viewport: { width: 800, height: 600 } });
    const deskPage = await deskContext.newPage();
    await runApp(deskPage, "choice-app.ts", [800, 600], false);
    await set(deskPage, { mode: "invite" });
    await deskPage.evaluate(() => (window as unknown as Shown).app.wearDressed(true));
    const deskVenue = deskPage.getByRole("combobox", { name: "Venue", exact: true });
    expect(await deskVenue.evaluate((el) => el.tagName)).toBe("BUTTON");
    await deskVenue.click();
    await deskPage.getByRole("listbox").getByRole("option", { name: "Boat Hall" }).click();
    await expect(deskVenue).toHaveText("Boat Hall");
    await deskContext.close();

    const phoneContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    const phonePage = await phoneContext.newPage();
    await phonePage.addInitScript(() => {
      const orig = window.matchMedia.bind(window);
      window.matchMedia = (q: string) =>
        q.includes("pointer: fine") ? ({ ...orig(q), matches: false } as MediaQueryList) : orig(q);
    });
    await runApp(phonePage, "choice-app.ts", [390, 844], false);
    await set(phonePage, { mode: "invite" });
    await phonePage.evaluate(() => (window as unknown as Shown).app.wearDressed(true));
    const phoneVenue = phonePage.getByRole("combobox", { name: "Venue", exact: true });
    expect(await phoneVenue.evaluate((el) => el.tagName)).toBe("SELECT");
    await phoneContext.close();
  });
}
