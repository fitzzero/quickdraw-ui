// Playwright browser tests for open `many`-row search choices across `stay()`, virtualized long-list
// row eviction after closing a row choice, and ahead-of-time `write()` chip `.cx` border-radius at 1x/2x/3x.
import { choice, drawing, screen } from "@fitzzero/quickdraw-ui/draw";
import { bones, larger, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { expect, type Page, test } from "playwright/test";
import { prepare } from "#engine/page";
import { chipRoundOf } from "#twin/choice";
import { write } from "#twin/write";
import { bringAxe, wrongOn } from "./axe";
import type { App, State } from "./choice-app";
import { setLetters } from "./letter-size";
import { quiet } from "./waits";

type Shown = Window & { readonly app: App; __rowInput?: Element | null };
type Always = (name: string, run: (page: Page, browserName: string) => Promise<void>) => void;

const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);
const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.said);

export function registerChoiceFollowUpTests(always: Always): void {
  registerManyRowStayAndEviction(always);
  registerAheadChipRadius();
}

function registerManyRowStayAndEviction(always: Always): void {
  always(
    "stay() reconciles aria-controls and aria-activedescendant on an open many-row choice, and closing clears row.open for long-list eviction",
    async (page) => {
      await set(page, { mode: "invite", inviteTasks: ["Boats", "Lanterns"] });
      await bringAxe(page);

      const lanterns = page.getByRole("combobox", { name: "Lanterns assignee", exact: true });
      await lanterns.click();
      await lanterns.fill("la");
      await page.keyboard.press("ArrowDown");
      const listbox = page.getByRole("listbox", { name: "Lanterns assignee" });
      await expect(listbox).toBeVisible();
      const beforeControls = await lanterns.getAttribute("aria-controls");
      const beforeActive = await lanterns.getAttribute("aria-activedescendant");
      expect(beforeControls).toBeTruthy();
      expect(beforeActive).toBeTruthy();
      await page.evaluate(() => {
        (window as unknown as Shown).__rowInput = document.activeElement;
      });

      await set(page, { isInviteChanged: true });
      await quiet(page);
      expect(
        await page.evaluate(
          () => document.activeElement === (window as unknown as Shown).__rowInput,
        ),
      ).toBe(true);
      await expect(lanterns).toBeFocused();
      await expect(lanterns).toHaveValue("la");
      await expect(lanterns).toHaveAttribute("aria-expanded", "true");
      await expect(listbox).toBeVisible();
      const afterControls = await lanterns.getAttribute("aria-controls");
      const afterActive = await lanterns.getAttribute("aria-activedescendant");
      expect(afterControls).toBeTruthy();
      expect(afterControls).not.toBe(beforeControls);
      await expect(listbox).toHaveAttribute("id", afterControls ?? "");
      expect(afterActive).toBeTruthy();
      expect(afterActive).not.toBe(beforeActive);
      await expect(page.locator(`#${afterActive}`)).toHaveText("Élodie Laurent");
      expect(await wrongOn(page)).toEqual([]);

      // Closing a many-row choice clears row.open so virtualized long lists can evict the row on scroll.
      await set(page, {
        isInviteChanged: false,
        inviteTasks: Array.from({ length: 250 }, (_, k) => `Task ${k}`),
      });
      const firstRow = page.locator('[aria-posinset="1"]');
      await expect(firstRow).toBeVisible();
      const task0 = page.getByRole("combobox", { name: "Task 0 assignee", exact: true });
      await task0.click();
      await expect(task0).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.press("Escape");
      await expect(task0).toHaveAttribute("aria-expanded", "false");
      // Move focus out of row 0 so only a leaked `row.open` could still pin it in `Twin.isHeld`.
      await page.getByRole("button", { name: "Save", exact: true }).focus();
      await expect(task0).not.toBeFocused();

      await page.evaluate(() => {
        const scroller = document.querySelector<HTMLElement>(".v");
        if (scroller) {
          scroller.scrollTop = 250 * 48;
          scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
        }
      });
      await quiet(page);
      await expect(firstRow).toHaveCount(0);
      expect(await said(page)).toEqual([]);
    },
  );
}

function registerAheadChipRadius(): void {
  test("ahead-of-time write() computes .cx border-radius matching hydrated chipRoundOf at 1x, 2x, and 3x", async ({
    page,
  }) => {
    const pillSkin: Skin = {
      ...withoutNames(bones),
      kinds: { ...bones.kinds, field: { ...bones.kinds.field, round: 20 } },
    };
    const Multi = drawing({
      Home: screen.wide(520).high(400)({
        Crew: choice("Add people").takes("search").several,
      }),
    });
    const written = write(
      {
        drawing: Multi,
        screen: "Home",
        values: {
          Crew: {
            value: ["ada"],
            options: [{ id: "ada", says: "Ada Lovelace" }],
            onChoose: () => undefined,
          },
        },
      },
      pillSkin,
    );
    await page.setContent(
      `<!doctype html><html><head>${written.head}</head><body><div class="qd" style="width:520px;height:400px">${written.body}</div></body></html>`,
    );
    for (const size of [16, 32, 48]) {
      await setLetters(page, size);
      const scaled = prepare(Multi, "Home", size === 16 ? pillSkin : larger(pillSkin, size / 16));
      const crewCell = scaled.cells.find(({ box: item }) => item.name === "Crew");
      if (!crewCell) {
        throw new Error("missing Crew cell");
      }
      const expectedChip = chipRoundOf(crewCell.look);
      const expectedCx = Math.max(3, expectedChip - 2);
      const actual = await page.evaluate(() => {
        const chip = document.querySelector<HTMLElement>("span.c");
        const cx = document.querySelector<HTMLElement>(".cx");
        return {
          chip: Number.parseFloat(getComputedStyle(chip as Element).borderRadius),
          cx: Number.parseFloat(getComputedStyle(cx as Element).borderRadius),
        };
      });
      expect(actual, `at ${size}px`).toEqual({ chip: expectedChip, cx: expectedCx });
    }
  });
}
