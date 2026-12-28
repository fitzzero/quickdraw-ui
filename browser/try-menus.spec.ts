// Menus on a page that somebody tries. No code is behind it, so the drawing alone says which button opens them. And somebody
// else can pull that button elsewhere while its menu is open.
import { expect, type Page, test } from "playwright/test";
import { APART, expectAt, menu, placeOf } from "./menus";
import { Trying, WINDOWS } from "./trying";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const MAIL = `Mail: screen, 390 x 844
  Head: row, 60 high
    Title: title "Mail", rest
    More: button "More"
  Boxes: rest, scrolls
    Letter: row, 90 high, many
      From: text "Ada", rest
      Dots: button "Dots"
  Foot: row, 60 high
    New: button "Write"
  Menu: 160 wide, over Mail, below More, right
    Sorted: button "Sort by day"
    Name: field "A name"
  Letter menu: over Mail, below Dots, right
    Away: button "Throw it away"

Away -> Letter menu: closes
`;
const PLACES = { Mail: [0, 0] } as const;
const open = (page: Page): Promise<Trying> =>
  Trying.open(page, { text: MAIL, places: PLACES, at: "Mail" });

for (const [where, viewport] of Object.entries(WINDOWS)) {
  test.describe(`on a ${where}`, () => {
    test.use({ viewport });

    test("a press on the button opens what stands at it, without an arrow", async ({ page }) => {
      const trying = await open(page);
      const more = trying.button("More");
      await expect(more).toHaveAttribute("aria-expanded", "false");
      await more.click();
      await expectAt(page, more, "below");
      await expect(more).toHaveAttribute("aria-expanded", "true");
      // One menu goes and the next one comes, at the button of the row that somebody has pressed.
      const dots = trying.button("Dots").nth(2);
      await dots.click();
      await expect(trying.button("Throw it away")).toBeVisible();
      await expect(trying.button("Sort by day")).toBeHidden();
      await expectAt(page, dots, "below");
      const before = await placeOf(menu(page));
      await page.getByRole("group", { name: "Boxes" }).evaluate((view) => {
        view.scrollTop = 50;
      });
      await expect
        .poll(async () => before.top - (await placeOf(menu(page))).top)
        .toBeCloseTo(50, 1);
      await expectAt(page, dots, "below");
      await trying.button("Throw it away").click();
      await expect(menu(page)).toHaveCount(0);
      await more.click();
      await page.keyboard.press("Escape");
      await expect(menu(page)).toHaveCount(0);
      expect(trying.board.errors).toEqual([]);
    });

    test("it stays open when somebody else changes the drawing, and goes along with its button", async ({
      page,
    }) => {
      const trying = await open(page);
      const name = page.getByRole("textbox", { name: "A name" });
      await trying.button("More").click();
      await name.click();
      await page.keyboard.type("Ada");
      await trying.draw(
        { do: "add", into: "Mail.Menu", box: { name: "New one", kind: "button" } },
        { do: "rename", box: "Mail.Head", name: "Bar" },
      );
      await expect(trying.button("New one")).toBeVisible();
      await expectAt(page, trying.button("More"), "below");
      // The page is as high as the window here. So at its lower end, there's only room above the button.
      await trying.draw({ do: "move", box: "Mail.Bar.More", into: "Mail.Foot", place: "last" });
      await expect
        .poll(async () => (await placeOf(trying.button("More"))).top)
        .toBeGreaterThan(viewport.height / 2);
      await expect(menu(page)).toHaveCount(1);
      const [box, own] = [await placeOf(trying.button("More")), await placeOf(menu(page))];
      expect(box.top - own.bottom).toBeCloseTo(APART, 1);
      // Whoever types in it doesn't notice any of that.
      await expect(name).toBeFocused();
      await page.keyboard.type(" and Ben");
      await expect(name).toHaveValue("Ada and Ben");
      // Once it's gone itself, its button doesn't speak of it any more.
      await trying.draw({ do: "remove", box: "Mail.Menu" });
      await expect(menu(page)).toHaveCount(0);
      await expect(trying.button("More")).not.toHaveAttribute("aria-expanded");
      expect(trying.board.errors).toEqual([]);
    });
  });
}
