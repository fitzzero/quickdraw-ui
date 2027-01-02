// Playwright browser tests for 10,000-option searchable single and multi-chip (`several`) choices,
// virtualized marked-row retention, Escape & modal dialog layering, `stay()` DOM preservation,
// `many`-row search choices, out-of-order `onSearch` race safety (including synchronous `set()`),
// WebGL vs HTML parity on async arrival and phone `visualViewport`, look-dressed desktop closed
// choices (`Home`/`End`, scroll padding, dark-only `skin.options`), and `axe-core` accessibility.
import type { Option } from "@fitzzero/quickdraw-ui/draw";
import { expect, type Page, type TestInfo, test } from "playwright/test";
import { bringAxe, wrongOn } from "./axe";
import type { App, State } from "./choice-app";
import { drawnNow, expectSoon } from "./looks";
import { photoOf } from "./pictures";
import { runApp } from "./run-app";
import { focus, quiet } from "./waits";

type Shown = Window & { readonly app: App; __whoInput?: Element | null };
type Always = (name: string, run: (page: Page, browserName: string) => Promise<void>) => void;

const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);
const heard = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.heard());
const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.said);

async function expectEngineMatchesHtml(page: Page, info: TestInfo): Promise<void> {
  await page.evaluate(() => (window as unknown as Shown).app.setPlain(true));
  await expect(page.locator("canvas")).toBeHidden();
  await quiet(page);
  const drawn = await drawnNow(page, () => photoOf(page));
  await page.evaluate(() => (window as unknown as Shown).app.setPlain(false));
  await expect(page.locator("canvas")).toBeVisible();
  await quiet(page);
  await expectSoon(page, info, drawn, () => photoOf(page));
}

export function registerSearchChoiceTests(always: Always): void {
  registerTenThousandTests(always);
  registerSeveralAndDialogTests(always);
  registerManyRowsAndStayTests(always);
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

      const firstId = await who.getAttribute("aria-activedescendant");
      expect(firstId).toBeTruthy();
      await expect(page.locator(`#${firstId}`)).toHaveText("Ada Lovelace");
      await page.keyboard.press("ArrowDown");
      const secondId = await who.getAttribute("aria-activedescendant");
      expect(secondId).not.toBe(firstId);
      await expect(page.locator(`#${secondId}`)).toHaveText("Élodie Laurent");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowUp");
      await expect(who).toHaveAttribute("aria-activedescendant", secondId ?? "");
      await page.keyboard.press("ArrowDown");
      const activeId = await who.getAttribute("aria-activedescendant");
      expect(activeId).toBeTruthy();
      await expect(page.locator(`#${activeId}`)).toHaveText("Benjamin");
      await page.evaluate(() => {
        const scroller = document.querySelector("[role=listbox]")?.parentElement?.parentElement;
        if (scroller) {
          scroller.scrollTop = 5000 * 46;
          scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
          scroller.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
          window.dispatchEvent(new PointerEvent("pointerup"));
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
    "Escape inside a dialog closes only the open search list first, and opening a modal dialog shields and closes an open background search list",
    async (page) => {
      await set(page, { mode: "invite" });
      const who = page.getByRole("combobox", { name: "Who comes along?", exact: true });
      await who.click();
      await who.fill("Ada");
      await expect(who).toHaveAttribute("aria-expanded", "true");

      // Opening a dialog via state (keyboard shortcut / server event) closes and shields background Who.Options.
      await set(page, { dialogOpen: true });
      await expect(who).toHaveAttribute("aria-expanded", "false");
      await expect(who).toHaveValue("");
      expect(await who.evaluate((el) => el.closest("[inert]") !== null)).toBe(true);

      const inside = page.getByRole("combobox", { name: "Co-host", exact: true });
      await expect(inside).toBeVisible();
      await inside.click();
      await inside.fill("Ada");
      await expect(inside).toHaveAttribute("aria-expanded", "true");
      const dialogListbox = page.getByRole("listbox", { name: "Co-host" });
      await expect(dialogListbox).toBeVisible();
      expect(await dialogListbox.evaluate((el) => el.closest("[inert]") !== null)).toBe(false);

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

function registerManyRowsAndStayTests(always: Always): void {
  always(
    "search choices inside many rows open their list, pick per row, close on outside press, and stay() preserves DOM and typing across redraws",
    async (page) => {
      await set(page, { mode: "invite", inviteTasks: ["Boats", "Lanterns"] });
      await bringAxe(page);

      const boats = page.getByRole("combobox", { name: "Boats assignee", exact: true });
      const lanterns = page.getByRole("combobox", { name: "Lanterns assignee", exact: true });
      await lanterns.click();
      await expect(lanterns).toHaveAttribute("aria-expanded", "true");
      await lanterns.fill("Cleo");
      const listbox = page.getByRole("listbox", { name: "Lanterns assignee" });
      await expect(listbox).toBeVisible();
      expect(await wrongOn(page)).toEqual([]);
      await listbox.getByRole("option", { name: "Cleopatra" }).click();
      expect(await heard(page)).toEqual(['assignee ["Lanterns","cleo"]']);
      await expect(lanterns).toHaveValue("Cleopatra");
      await expect(boats).toHaveValue("");

      // Opening row 1 and clicking outside closes row 1's popup via pointerDown cleanup.
      await boats.click();
      await expect(boats).toHaveAttribute("aria-expanded", "true");
      await page.getByRole("heading", { name: "Invite" }).click();
      await expect(boats).toHaveAttribute("aria-expanded", "false");

      // Removing the active many row via follow() closes its popup immediately instead of re-anchoring to row 0.
      await lanterns.click();
      await lanterns.fill("Cleo");
      await expect(listbox).toBeVisible();
      await set(page, { inviteTasks: ["Boats"] });
      await expect(page.getByRole("listbox")).toBeHidden();
      await expect(boats).toHaveAttribute("aria-expanded", "false");
      await boats.click();
      const boatsListbox = page.getByRole("listbox", { name: "Boats assignee" });
      await expect(boatsListbox).toBeVisible();
      await boatsListbox.getByRole("option", { name: "Ada Lovelace" }).click();
      expect(await heard(page)).toEqual(['assignee ["Boats","ada"]']);
      await expect(boats).toHaveValue("Ada Lovelace");

      // Removing all many rows while row 0's popup is open also hides the popup cleanly.
      await boats.click();
      await expect(boatsListbox).toBeVisible();
      await set(page, { inviteTasks: [] });
      await expect(page.getByRole("listbox")).toBeHidden();

      // Redraw via drawing change on a screen with multiple search choices preserves DOM node, focus, open popup, and marked option.
      const who = page.getByRole("combobox", { name: "Who comes along?", exact: true });
      await who.click();
      await who.fill("Elod");
      await page.keyboard.press("ArrowDown");
      const whoListbox = page.getByRole("listbox", { name: "Who comes along?" });
      await expect(whoListbox).toBeVisible();
      await page.evaluate(() => {
        (window as unknown as Shown).__whoInput = document.activeElement;
      });
      await set(page, { isInviteChanged: true });
      await quiet(page);
      const keptSameNode = await page.evaluate(
        () => document.activeElement === (window as unknown as Shown).__whoInput,
      );
      expect(keptSameNode).toBe(true);
      await expect(who).toBeFocused();
      await expect(who).toHaveValue("Elod");
      await expect(who).toHaveAttribute("aria-expanded", "true");
      await expect(whoListbox).toBeVisible();
      const activeId = await who.getAttribute("aria-activedescendant");
      expect(activeId).toBeTruthy();
      await expect(page.locator(`#${activeId}`)).toHaveText("Élodie Laurent");
      expect(await wrongOn(page)).toEqual([]);

      // Multi-match non-zero markedIndex also survives a live drawing change.
      await who.fill("la");
      await page.keyboard.press("ArrowDown");
      const beforeSecondId = await who.getAttribute("aria-activedescendant");
      expect(beforeSecondId).toBeTruthy();
      await expect(page.locator(`#${beforeSecondId}`)).toHaveText("Élodie Laurent");
      await set(page, { isInviteChanged: false });
      await quiet(page);
      await expect(who).toHaveAttribute("aria-expanded", "true");
      await expect(whoListbox).toBeVisible();
      const afterSecondId = await who.getAttribute("aria-activedescendant");
      expect(afterSecondId).toBeTruthy();
      await expect(page.locator(`#${afterSecondId}`)).toHaveText("Élodie Laurent");
      expect(await said(page)).toEqual([]);
    },
  );
}

function registerAsyncSearchTests(always: Always): void {
  always(
    "slow out-of-order onSearch aborts older queries, hides stale results even when onSearch calls set() synchronously, shows custom empty copy, and keeps several chip labels",
    async (page) => {
      await set(page, {
        mode: "invite",
        whoServer: true,
        whoSyncSetOnSearch: true,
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

      // Typing "zz" calls set({ lastWhoQuery: "zz" }) synchronously inside onSearch without clearing whoOptions;
      // stale "Benjamin" must still hide immediately and Enter must not pick it.
      await who.fill("zz");
      await expect(options).toHaveCount(0);
      await expect(page.getByText("One moment…")).toBeVisible();
      await page.keyboard.press("Enter");
      expect((await heard(page)).filter((e) => e.startsWith("who "))).toEqual([]);
      expect(await respondWho("zz", [])).toBe(true);
      await expect(page.getByText("Nobody by that name")).toBeVisible();

      // Closing after a non-empty search query resets onSearch("", signal) so reopening restores unfiltered options.
      await page.keyboard.press("Escape");
      expect(await heard(page)).toContain('search-who ""');
      expect(
        await respondWho("", [
          { id: "ada", says: "Ada Lovelace" },
          { id: "ben", says: "Benjamin" },
        ]),
      ).toBe(true);
      await who.click();
      await expect(options).toHaveText(["Ada Lovelace", "Benjamin"]);
      await page.keyboard.press("Escape");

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
  registerPhoneAndWebglParityTests();
  registerDesktopOptionsTests();
}

function registerPhoneAndWebglParityTests(): void {
  test("on a phone with its keyboard open, the search list stays between the field and visualViewport in both WebGL and HTML and axe reports zero violations", async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await runApp(page, "choice-app.ts", [390, 844], false);
    await set(page, { mode: "invite" });
    await bringAxe(page);
    await page.mouse.move(389, 843);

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
    const scrollerTab = await page.evaluate(() =>
      document
        .querySelector("[role=listbox]")
        ?.parentElement?.parentElement?.getAttribute("tabindex"),
    );
    expect(scrollerTab).toBe("-1");
    expect(await wrongOn(page)).toEqual([]);
    await expectEngineMatchesHtml(page, info);
    expect(await said(page)).toEqual([]);
  });

  test("WebGL redraws async onSearch arrivals from waiting state and ArrowDown highlight movement", async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 400, height: 600 });
    await runApp(page, "choice-app.ts", [400, 600], false);
    await set(page, { mode: "invite", whoServer: true, whoOptions: undefined });
    await page.mouse.move(399, 599);

    const who = page.getByRole("combobox", { name: "Who comes along?", exact: true });
    await who.click();
    await who.fill("cl");
    await expect(page.getByText("One moment…")).toBeVisible();
    await page.evaluate(() =>
      (window as unknown as Shown).app.respondWho("cl", [
        { id: "cleo", says: "Cleopatra" },
        { id: "clara", says: "Clara" },
      ]),
    );
    await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(2);
    await expectEngineMatchesHtml(page, info);

    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("listbox").getByRole("option").nth(1)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expectEngineMatchesHtml(page, info);
    expect(await said(page)).toEqual([]);
  });
}

function registerDesktopOptionsTests(): void {
  test("a look with options upgrades a closed choice on a computer (supporting Home/End, scroll padding, and dark-only changeSkin) and leaves the native select on a phone", async ({
    browser,
  }) => {
    const deskContext = await browser.newContext({ viewport: { width: 800, height: 600 } });
    const deskPage = await deskContext.newPage();
    deskPage.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await runApp(deskPage, "choice-app.ts", [800, 600], false);
    await set(deskPage, { mode: "invite" });
    await deskPage.evaluate(() => (window as unknown as Shown).app.wearDressed(true));
    const deskVenue = deskPage.getByRole("combobox", { name: "Venue", exact: true });
    expect(await deskVenue.evaluate((el) => el.tagName)).toBe("BUTTON");

    // End and Home on a closed desktop look-dressed choice open the list at the last / first option.
    await focus(deskVenue);
    await deskPage.keyboard.press("End");
    await expect(deskVenue).toHaveAttribute("aria-expanded", "true");
    const venueOptions = deskPage.getByRole("listbox", { name: "Venue" }).getByRole("option");
    await expect(venueOptions.nth(2)).toHaveAttribute("aria-selected", "true");
    await deskPage.keyboard.press("Home");
    await expect(venueOptions.nth(0)).toHaveAttribute("aria-selected", "true");
    await deskPage.keyboard.press("Enter");
    await expect(deskVenue).toHaveText("North Pier");

    // Arrowing down to the bottom of a padded options list scrolls far enough to leave bottom padY unclipped.
    await set(deskPage, { venueMany: true });
    await deskVenue.click();
    for (let k = 0; k < 6; k++) {
      await deskPage.keyboard.press("ArrowDown");
    }
    const bottomGap = await deskPage.getByRole("listbox", { name: "Venue" }).evaluate((listbox) => {
      const view = listbox.closest<HTMLElement>(".v");
      const last = listbox.querySelector<HTMLElement>("[role=option]:last-child");
      if (!view || !last) {
        return 0;
      }
      return view.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom;
    });
    expect(bottomGap).toBeGreaterThanOrEqual(10);
    await deskPage.keyboard.press("Escape");

    // Switching OS color scheme on a skin that only enables `options` in dark rebuilds cleanly in both directions.
    await deskPage.emulateMedia({ colorScheme: "light" });
    await deskPage.evaluate(() => (window as unknown as Shown).app.wearSkin("night-only"));
    expect(
      await deskPage
        .getByRole("combobox", { name: "Venue", exact: true })
        .evaluate((el) => el.tagName),
    ).toBe("SELECT");
    await deskPage.emulateMedia({ colorScheme: "dark" });
    await expect
      .poll(() =>
        deskPage.getByRole("combobox", { name: "Venue", exact: true }).evaluate((el) => el.tagName),
      )
      .toBe("BUTTON");
    await deskPage.emulateMedia({ colorScheme: "light" });
    await expect
      .poll(() =>
        deskPage.getByRole("combobox", { name: "Venue", exact: true }).evaluate((el) => el.tagName),
      )
      .toBe("SELECT");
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
