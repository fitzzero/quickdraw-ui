// The other half of the parts to take: cards, steps, breadcrumbs, pages, show-more, folders, phone bar, timeline, code, photos,
// small words, faces, a number with its change, and find, each with a mouse and with keys alone.
import { expect, type Locator, test } from "playwright/test";
import { Chat } from "./chat";
import { SIZES } from "./looks";
import { both, type Somebody } from "./ready";
import { PATIENT } from "./waits";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const rows = ({ app }: Somebody, list: string): Locator =>
  app.getByRole("list", { name: list, exact: true }).getByRole("listitem");

both("cards wrap beside each other and each Keep button knows its dish", async (one) => {
  await one.opens("cards", "desk");
  await expect(one.link("Potato soup")).toHaveAttribute("href", "#soup");
  await expect(one.button("Keep Potato soup")).not.toHaveAttribute("aria-pressed");
  await expect(one.button("Kept Rye bread")).toHaveAttribute("aria-pressed", "true");
  await one.presses(one.button("Keep Potato soup"));
  await expect(one.button("Kept Potato soup")).toHaveAttribute("aria-pressed", "true");
  await one.presses(one.button("Kept Rye bread"));
  await expect(one.button("Keep Rye bread")).not.toHaveAttribute("aria-pressed");
});

both(
  "steps move focus forward, keep typed words across Back, and finish the booking",
  async (one) => {
    const { app } = one;
    await one.opens("steps", "phone");
    await expect(one.words("Step 1 of 4")).toBeVisible();
    const boat = app.getByLabel("Boat name");
    await boat.fill("");
    await expect(one.button("Next")).toBeDisabled();
    await boat.fill("Tern");
    await expect(one.button("Next")).toBeEnabled();
    await one.presses(one.button("Next"));
    await expect(one.words("Step 2 of 4")).toBeVisible();
    const nights = app.getByLabel("Nights");
    await one.isAt(nights);
    await nights.fill("3");
    await one.presses(one.button("Back"));
    await expect(app.getByLabel("Boat name")).toHaveValue("Tern");
    await one.presses(one.button("Next"));
    await expect(app.getByLabel("Nights")).toHaveValue("3");
    await one.presses(one.button("Next"));
    await expect(one.words("Step 3 of 4")).toBeVisible();
    await app.getByLabel("Email").fill("ben@example.com");
    await one.presses(one.button("Next"));
    await expect(one.words("Step 4 of 4")).toBeVisible();
    await expect(one.words("Tern, 3 nights, ben@example.com")).toBeVisible();
    await one.presses(one.button("Book it"));
    await expect(one.words("Done")).toBeVisible();
    await expect(one.words("We sent a note to ben@example.com.")).toBeVisible();
  },
);

both("breadcrumbs speak each place without its sign and jump up or down the trail", async (one) => {
  const { app } = one;
  await one.opens("where", "phone");
  const crumbs = app.getByRole("navigation").getByRole("link");
  await expect(crumbs).toHaveText(["Harbour", "North pier"]);
  await one.presses(one.link("Cabin"));
  await expect(crumbs).toHaveText(["Harbour", "North pier", "Nordlys"]);
  await expect(app.getByRole("heading", { name: "Cabin" })).toBeVisible();
  await one.presses(one.link("Harbour"));
  await expect(crumbs).toHaveCount(0);
  await expect(app.getByRole("heading", { name: "Harbour" })).toBeVisible();
  await expect(one.link("North pier")).toBeVisible();
});

both(
  "the pages of a list show gaps on a desk, a compact count on a phone, and follow Back",
  async (one) => {
    const { page } = one;
    await one.opens("pages", "desk");
    await expect(one.link("Previous page")).toHaveAttribute("aria-disabled", "true");
    await expect(one.link("1")).toHaveAttribute("aria-current", "page");
    for (const expected of ["Boat 4", "Boat 7", "Boat 10"]) {
      await one.presses(one.link("Next page"));
      await expect(one.words(expected)).toBeVisible();
    }
    await expect(one.link("4")).toHaveAttribute("aria-current", "page");
    await expect(rows(one, "Pages").getByRole("link")).toHaveText(["1", "3", "4", "5", "20"]);
    await expect(one.words("…").filter({ visible: true })).toHaveCount(2);
    await page.setViewportSize(SIZES.phone);
    await expect(one.words("4 of 20")).toBeVisible();
    await page.goBack();
    await expect(one.words("3 of 20")).toBeVisible();
    await expect(one.words("Boat 7")).toBeVisible();
  },
);

both(
  "show more retries after a failure, appends slices in place, and hides at the end",
  async (one) => {
    await one.opens("more", "phone", "&no");
    await expect(rows(one, "Harbour log")).toHaveCount(2);
    await one.presses(one.button("Show more"));
    await expect(one.button("One moment…")).toBeDisabled();
    await one.hears();
    await expect(one.words("More couldn't come. Try again.")).toBeVisible();
    await expect(rows(one, "Harbour log")).toHaveCount(2);
    await one.presses(one.button("Show more"));
    await one.hears();
    await expect(one.words("More couldn't come. Try again.")).toBeHidden();
    await expect(rows(one, "Harbour log")).toHaveCount(4);
    await one.presses(one.button("Show more"));
    await one.hears();
    await expect(rows(one, "Harbour log")).toHaveCount(5);
    await expect(one.button("Show more")).toHaveCount(0);
  },
);

both(
  "folders unfold three levels deep and remember inner open folders when folded shut",
  async (one) => {
    await one.opens("folders", "phone");
    const harbour = one.button("Harbour");
    await expect(harbour).toHaveAttribute("aria-expanded", "false");
    await one.presses(harbour);
    await expect(harbour).toHaveAttribute("aria-expanded", "true");
    await one.presses(one.button("North pier"));
    await one.presses(one.button("Nordlys"));
    await expect(one.link("Deck plan")).toHaveAttribute("href", "#deck");
    await one.presses(harbour, "Enter", "Shift+Tab");
    await expect(harbour).toHaveAttribute("aria-expanded", "false");
    await expect(one.link("Deck plan")).toBeHidden();
    await one.presses(harbour);
    await expect(one.link("Deck plan")).toBeVisible();
  },
);

both("the lower bar of a phone switches places and marks the current link", async (one) => {
  const { app } = one;
  await one.opens("bar", "phone");
  const current = app.locator("[aria-current=page]");
  await expect(current).toHaveText("Pier");
  await one.presses(one.link("Log"));
  await expect(current).toHaveText("Log");
  await expect(one.words("North gate opened at eight.")).toBeVisible();
  await one.presses(one.link("Map"));
  await expect(current).toHaveText("Map");
  await expect(one.words("Two free berths by the sea wall.")).toBeVisible();
});

both("a timeline keeps the newest event first when another arrives", async (one) => {
  await one.opens("timeline", "phone");
  await expect(rows(one, "What happened")).toHaveCount(2);
  await one.presses(one.button("Gate closed"));
  await expect(rows(one, "What happened")).toHaveCount(3);
  await expect(rows(one, "What happened").first()).toContainText("18:00");
  await expect(one.button("Gate closed")).toBeDisabled();
});

both(
  "lines of code scroll horizontally inside their box on a phone and copy cleanly",
  async (one) => {
    if (one.page.context().browser()?.browserType().name() === "chromium") {
      await one.page.context().grantPermissions(["clipboard-write"]);
    }
    const chat = await Chat.open(one.page);
    await one.page.bringToFront();
    await one.opens("code", "phone");
    const overflows = await one.app
      .getByRole("group", { name: "Lines", exact: true })
      .evaluate(
        (el) => el.scrollWidth > el.clientWidth && document.documentElement.scrollWidth <= 390,
      );
    expect(overflows).toBe(true);
    await one.presses(one.button("Copy"));
    await expect(one.button("Copied")).toBeVisible();
    expect(await chat.pasted()).toContain("npx --no-install quickdraw-ui dev --open");
    await one.page.bringToFront();
    await expect(one.button("Copy")).toBeVisible(PATIENT);
  },
);

both(
  "photos hide arrows at the ends, mark the last-viewed photo, and close cleanly",
  async (one) => {
    await one.opens("photos", "desk");
    await one.presses(one.button("North pier"));
    await expect(one.dialog("North pier")).toBeVisible();
    await expect(one.words("1 of 4")).toBeVisible();
    await expect(one.button("Previous photo")).toHaveCount(0);
    for (const place of ["2 of 4", "3 of 4", "4 of 4"]) {
      await one.presses(one.button("Next photo"));
      await expect(one.words(place)).toBeVisible();
    }
    await expect(one.dialog("Dry shed")).toBeVisible();
    await expect(one.button("Next photo")).toHaveCount(0);
    await one.presses(one.button("Close"));
    await expect(one.dialog("Dry shed")).toHaveCount(0);
    await expect(one.button("Dry shed")).toHaveAttribute("aria-current", "true");
    await one.isAt(one.button("North pier"));
  },
);

both("small words filter the list, remove chosen chips, and clear with All", async (one) => {
  const boats = one.app.getByRole("list", { name: "Boats", exact: true }).getByRole("heading");
  await one.opens("words", "phone");
  await expect(boats).toHaveText(["Nordlys", "Tern"]);
  await one.presses(one.button("Wood"));
  await expect(boats).toHaveText(["Nordlys"]);
  await one.presses(one.button("Take away Boats ✕"));
  await expect(boats).toHaveText(["Nordlys", "Dory"]);
  await one.presses(one.button("All"));
  await expect(one.button("All")).toHaveAttribute("aria-pressed", "true");
  await expect(one.button("Take away Wood ✕")).toHaveCount(0);
  await expect(boats).toHaveText(["Nordlys", "Tern", "Dory"]);
});

both(
  "faces in a row speak each person's name and count how many more are on watch",
  async (one) => {
    const { app } = one;
    await one.opens("faces", "phone");
    await expect(app.getByRole("img")).toHaveCount(4);
    await expect(app.getByRole("img").first()).toHaveAccessibleName("Ada Moss");
    await expect(one.words("and 2 more")).toBeVisible();
    await one.presses(one.button("Join watch"));
    await expect(one.button("Leave watch")).toHaveAttribute("aria-pressed", "true");
    await expect(app.getByRole("img").first()).toHaveAccessibleName("Mia Bell");
    await expect(one.words("and 3 more")).toBeVisible();
  },
);

both(
  "numbers with their change spell out the difference across comparison periods",
  async (one) => {
    await one.opens("change", "phone");
    await expect(one.words("6 more than yesterday")).toBeVisible();
    await expect(one.words("Same as yesterday")).toBeVisible();
    await expect(one.words("3 less than yesterday")).toBeVisible();
    await one.presses(one.button("A week ago"));
    await expect(one.button("A week ago")).toHaveAttribute("aria-pressed", "true");
    await expect(one.words("3 less than a week ago")).toBeVisible();
    await expect(one.words("3 more than a week ago")).toBeVisible();
    await expect(one.words("Same as a week ago")).toBeVisible();
  },
);

both(
  "find anything closes its match list on first Escape, closes Jump on second, and jumps on Enter",
  async (one) => {
    const { app, page } = one;
    await one.opens("find", "phone");
    await one.presses(one.button("Find"));
    const jump = one.dialog("Go to");
    await expect(jump).toBeVisible();
    await expect(app.getByRole("combobox", { name: "Type a place" })).toBeFocused();
    await page.keyboard.type("Harbour");
    const option = app.getByRole("option", { name: "Harbour office" });
    await expect(option).toBeVisible();
    await one.key("Escape");
    await expect(option).toBeHidden();
    await expect(jump).toBeVisible();
    await one.key("Escape");
    await expect(jump).toHaveCount(0);
    await one.isAt(one.button("Find"));
    await one.presses(one.button("Find"));
    await page.keyboard.type("Fuel");
    await one.key("Enter");
    await expect(jump).toHaveCount(0);
    await expect(app.getByRole("heading", { name: "Fuel dock" })).toBeVisible();
    await expect(one.words("Open until six this evening.")).toBeVisible();
  },
);
