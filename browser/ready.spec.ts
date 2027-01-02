// The parts to take do what docs/parts.md says, with a mouse and with keys alone. None of them has a line for a key or for the
// focus, so whatever is wrong here is wrong in the engine. (parts.spec.ts is about the parts of a board.)
import { expect, type Locator, type Page, test } from "playwright/test";
import { Chat } from "./chat";
import { placeOf } from "./menus";
import { both, type Somebody } from "./ready";
import { PATIENT } from "./waits";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const PEOPLE = ["Ada Moss", "Ben Hale", "Cleo Finn"];
/** Its name begins with what one sees first. */
const linkTo = ({ app }: Somebody, name: string): Locator =>
  app.getByRole("link", { name: new RegExp(`^${name}\\b`) });
/** In the darker part of the page, beside whatever lies in the middle. */
const besideIt = (page: Page): Promise<void> => page.mouse.click(660, 780);
/** All words in a list, row by row. */
const rows = ({ app }: Somebody, list: string): Locator =>
  app.getByRole("list", { name: list, exact: true }).getByRole("listitem");

both("a list says that it's on its way, that it's empty, and has its rows again", async (one) => {
  await one.opens("list", "desk");
  await expect(one.words("One moment, please.")).toBeVisible();
  await expect(rows(one, "People")).toHaveCount(0);
  await one.hears();
  await expect(rows(one, "People")).toHaveCount(3);
  await expect(one.words("One moment, please.")).toBeHidden();
  for (const name of PEOPLE) {
    await expect(linkTo(one, name)).toBeVisible();
  }
  for (const [k, name] of PEOPLE.entries()) {
    await one.presses(one.button(`Remove ${name}`));
    await expect(linkTo(one, name)).toHaveCount(0);
    // Whoever takes away one after another only presses the same key again.
    const next = PEOPLE[k + 1];
    await one.isAt(one.button(next === undefined ? "Invite somebody" : `Remove ${next}`));
  }
  await expect(one.words("Nobody is here yet.")).toBeVisible();
  await one.presses(one.button("Invite somebody"));
  await expect(one.words("One moment, please.")).toBeVisible();
  await one.hears();
  await expect(rows(one, "People")).toHaveCount(3);
});

both("a list that couldn't come says why, and one can try again", async (one) => {
  await one.opens("list", "desk", "&no");
  await one.hears();
  await expect(one.words("They couldn't come.")).toBeVisible();
  await expect(one.words("The server took too long.")).toBeVisible();
  await one.presses(one.button("Try again"));
  await expect(one.words("One moment, please.")).toBeVisible();
  await expect(one.words("They couldn't come.")).toBeHidden();
  await one.hears();
  await expect(rows(one, "People")).toHaveCount(3);
  await one.isAt(linkTo(one, "Ada Moss"));
});

both("a question can be closed in three ways, until the server has it", async (one) => {
  const { page } = one;
  await one.opens("question", "desk");
  const question = one.dialog("Delete “Groceries”?");
  const ask = async (): Promise<void> => {
    await one.presses(one.button("Delete Groceries"));
    await expect(question).toBeVisible();
    // Whoever presses Enter too soon loses nothing.
    await expect(one.button("Keep it")).toBeFocused();
  };
  const closes = {
    "Keep it": () => one.presses(one.button("Keep it")),
    Escape: () => one.key("Escape"),
    "beside it": () => besideIt(page),
  };
  for (const close of Object.values(closes)) {
    await ask();
    await close();
    await expect(question).toHaveCount(0);
    await one.isAt(one.button("Delete Groceries"));
  }
  await ask();
  await one.presses(one.button("Delete it"));
  await expect(one.button("One moment…")).toBeDisabled();
  await expect(one.button("Keep it")).toBeDisabled();
  await besideIt(page);
  await expect(question).toBeVisible();
  await one.hears();
  await expect(question).toHaveCount(0);
  await expect(rows(one, "My lists")).toHaveText([/^Books/]);
});

both("a question stays when the server says no, and one can press again", async (one) => {
  await one.opens("question", "desk", "&no");
  await one.presses(one.button("Delete Groceries"));
  await one.presses(one.button("Delete it"));
  await one.key("Escape");
  await expect(one.button("One moment…")).toBeDisabled();
  await one.hears();
  await expect(one.words("That didn't work. Try again.")).toBeVisible();
  await expect(one.button("Keep it")).toBeEnabled();
  await one.presses(one.button("Delete it"));
  await expect(one.words("That didn't work. Try again.")).toBeHidden();
  await one.hears();
  await expect(one.dialog("Delete “Groceries”?")).toHaveCount(0);
  await expect(rows(one, "My lists")).toHaveText([/^Books/]);
  // Its own button is gone, so it's at that of the next row.
  await one.isAt(one.button("Delete Books"));
});

both("a new list gets a name of its own, and says when there is one already", async (one) => {
  const { app, page } = one;
  await one.opens("dialog", "desk");
  const field = app.getByRole("textbox", { name: "What is it called?" });
  const make = one.button("Make it");
  const wrong = one.words("There is one with that name already.");
  await one.presses(one.button("New list"));
  await expect(one.dialog("A new list")).toBeVisible();
  await expect(field).toBeFocused();
  await expect(make).toBeDisabled();
  await page.keyboard.type("  ");
  await expect(make).toBeDisabled();
  await page.keyboard.type("Books");
  await expect(make).toBeEnabled();
  await one.key("Enter");
  await expect(wrong).toBeVisible();
  await expect(field).toBeFocused();
  await page.keyboard.type("!");
  await expect(wrong).toBeHidden();
  await one.presses(make);
  await expect(one.dialog("A new list")).toHaveCount(0);
  await expect(rows(one, "My lists")).toHaveText(["Books!", "Groceries", "Books"]);
  await one.isAt(one.button("New list"));
  for (const close of [() => one.key("Escape"), () => one.presses(one.button("Cancel"))]) {
    await one.presses(one.button("New list"));
    // Nothing is left of the last one.
    await expect(field).toHaveValue("");
    await close();
    await expect(field).toHaveCount(0);
    await one.isAt(one.button("New list"));
  }
});

both("a menu stands below its button, and knows whose it is", async (one) => {
  const { page } = one;
  await one.opens("menu", "desk");
  const [more, read, keep, remove] = [
    ...[one.button("More for Ada Moss"), one.link("Read")],
    ...[one.button("Keep it on top"), one.button("Delete")],
  ] as [Locator, Locator, Locator, Locator];
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await one.presses(more);
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(read).toHaveAttribute("href", "#ada");
  expect((await placeOf(read)).top).toBeGreaterThan((await placeOf(more)).bottom);
  // The first one is there already.
  await expect(keep).toBeDisabled();
  if (one.hasKeys) {
    await expect(read).toBeFocused();
    for (const [key, at] of [
      ...([
        ["ArrowDown", remove],
        ["ArrowUp", read],
      ] as const),
      ...([
        ["End", remove],
        ["Home", read],
      ] as const),
    ]) {
      await one.key(key);
      await expect(at).toBeFocused();
    }
  } else {
    await more.click();
    await expect(read).toHaveCount(0);
    await more.click();
    await expect(read).toBeVisible();
    await besideIt(page);
    await expect(read).toHaveCount(0);
    await more.click();
  }
  await one.key("Escape");
  await expect(read).toHaveCount(0);
  await one.isAt(more);

  await one.presses(one.button("More for Cleo Finn"));
  await expect(read).toHaveAttribute("href", "#cleo");
  await one.presses(keep);
  await expect(rows(one, "Letters")).toHaveText([/^Cleo/, /^Ada/, /^Ben/]);
  await one.isAt(one.button("More for Cleo Finn"));
  await one.presses(more);
  await one.presses(remove);
  await expect(rows(one, "Letters")).toHaveText([/^Cleo/, /^Ben/]);
  await expect(read).toHaveCount(0);
});

both("the frame says on a desk where one is, and has a menu above one's name", async (one) => {
  const { app } = one;
  await one.opens("frame", "desk");
  const [here, account] = [app.locator("[aria-current]"), one.button("Ada Moss, my account")];
  await expect(here).toHaveText("Ships");
  await one.presses(one.link("Cargo"));
  await expect(here).toHaveText("Cargo");
  await expect(app.getByRole("heading", { name: "Cargo" })).toBeVisible();
  await expect(one.words("Here is the page “Cargo”.")).toBeVisible();
  await one.presses(account);
  const [leave, own] = [one.button("Sign out"), one.link("Account")];
  await expect(leave).toBeVisible();
  expect((await placeOf(leave)).bottom).toBeLessThan((await placeOf(account)).top);
  await one.key("Escape");
  await expect(leave).toHaveCount(0);
  await one.isAt(account);
  if (!one.hasKeys) {
    await account.click();
    await account.click();
    await expect(leave).toHaveCount(0);
  }
  await one.presses(account);
  await one.presses(own);
  await expect(app.getByRole("heading", { name: "Account" })).toBeVisible();
  await expect(leave).toHaveCount(0);
  await one.presses(account);
  await one.presses(leave);
  await expect(leave).toHaveCount(0);
});

both("the frame has its side bar in a drawer on a phone", async (one) => {
  const { app } = one;
  await one.opens("frame", "phone");
  const [open, drawer, menu] = [
    one.button("Open menu"),
    one.dialog("Sidebar"),
    one.button("Sign out"),
  ];
  await expect(one.link("Cargo")).toHaveCount(0);
  await one.presses(open);
  await expect(drawer).toBeVisible();
  await one.presses(one.link("Cargo"));
  await expect(drawer).toHaveCount(0);
  await expect(app.getByRole("heading", { name: "Cargo" })).toBeVisible();
  await one.isAt(open);
  await one.presses(open);
  await expect(app.locator("[aria-current]")).toHaveText("Cargo");
  // This address is the one they're at. So nothing changes, and nobody hears of it.
  await one.presses(one.link("Cargo"));
  await expect(drawer).toBeVisible();
  await one.presses(one.button("Ada Moss, my account"));
  await expect(menu).toBeVisible();
  // Escape closes what lies on top, one after the other.
  await one.key("Escape");
  await expect(menu).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await one.key("Escape");
  await expect(drawer).toHaveCount(0);
  await one.isAt(open);
});

test("the frame changes with the window, and keeps the page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/parts/index.html?part=frame&after=0#People");
  const app = page.locator("#app");
  await expect(app.getByRole("heading", { name: "People" })).toBeVisible();
  await expect(app.getByRole("link", { name: "Cargo" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(app.getByRole("link", { name: "Cargo" })).toHaveCount(0);
  await expect(app.getByRole("heading", { name: "People" })).toBeVisible();
});

both("settings count at once, and one can't sign out where nobody is", async (one) => {
  const { app } = one;
  await one.opens("settings", "desk");
  const [sounds, night] = ["A sound for each one", "Quiet at night"].map((name) =>
    app.getByRole("switch", { name, exact: true }),
  ) as [Locator, Locator];
  await expect(sounds).toBeChecked();
  await expect(night).not.toBeChecked();
  await one.presses(sounds, "Space");
  await one.presses(night, "Space");
  await expect(sounds).not.toBeChecked();
  await expect(night).toBeChecked();
  await expect(one.words("Signed in on 2 other devices")).toBeVisible();
  await one.presses(one.button("Sign out there"));
  await expect(one.words("Signed in here only")).toBeVisible();
  await expect(one.button("Sign out there")).toBeDisabled();
});

both("buttons with a sign say what they're for, and one how much is new", async (one) => {
  const { app } = one;
  await one.opens("signs", "desk");
  await expect(one.button("Find")).toBeVisible();
  await expect(one.words("3")).toBeVisible();
  await one.presses(one.button("News, 3 new"));
  await expect(one.button("News")).toBeVisible();
  await expect(one.words("3")).toBeHidden();
  await one.isAt(one.button("News"));
  const photos = app.getByRole("img");
  await expect(photos).toHaveCount(2);
  await one.presses(one.button("Add a photo"));
  await expect(photos).toHaveCount(3);
});

both("the head of a page leads back, and has a message until one has seen it", async (one) => {
  const { app } = one;
  await one.opens("head", "desk");
  await expect(one.link("‹ All trips")).toHaveAttribute("href", "#trips");
  await expect(app.getByRole("heading", { level: 1 })).toHaveText("Weekend trip");
  await expect(one.words("Three days, 5 people")).toBeVisible();
  await expect(one.words("Ben has added two people.")).toBeVisible();
  await one.presses(one.button("Show it"));
  await expect(one.words("Three days, 7 people")).toBeVisible();
  await expect(one.words("Ben has added two people.")).toBeHidden();
  await expect(one.button("Show it")).toHaveCount(0);
});

both("where nothing is, one title says why, and there is one way on", async (one) => {
  const { app } = one;
  await one.opens("nothing", "desk");
  const ways = [
    ["There is no such page", one.link("Home")],
    ["Sign in to see this", one.button("Sign in")],
    ["This isn't open to you", one.button("Ask to come in")],
  ] as const;
  for (const [title, way] of ways) {
    await expect(app.getByRole("heading")).toHaveText([title]);
    await expect(app.getByRole("link").or(app.getByRole("button"))).toHaveCount(1);
    await one.presses(way);
  }
  await expect(app.getByRole("heading")).toHaveText(["There is no such page"]);
});

both("tabs switch panes at once and take one stop for Tab", async (one) => {
  const { app } = one;
  await one.opens("tabs", "desk");
  const [mine, team, plan] = [one.tab("Mine"), one.tab("Team"), one.tab("Plan")];
  await expect(mine).toHaveAttribute("aria-selected", "true");
  await expect(team).toHaveAttribute("aria-selected", "false");
  await expect(app.getByRole("textbox", { name: "Your name" })).toHaveValue("Ada Moss");
  if (one.hasKeys) {
    await one.presses(mine, "ArrowRight");
    await expect(team).toBeFocused();
    await expect(team).toHaveAttribute("aria-selected", "true");
    await expect(one.words("5 people share this place.")).toBeVisible();
    await one.presses(one.button("Invite somebody"));
    await expect(one.words("6 people share this place.")).toBeVisible();
    await one.presses(team, "End", "Shift+Tab");
    await expect(plan).toHaveAttribute("aria-selected", "true");
    await expect(one.words("Free for up to ten people.")).toBeVisible();
    await one.key("Home");
    await expect(mine).toHaveAttribute("aria-selected", "true");
  } else {
    await team.click();
    await expect(team).toHaveAttribute("aria-selected", "true");
    await expect(one.words("5 people share this place.")).toBeVisible();
    await one.button("Invite somebody").click();
    await expect(one.words("6 people share this place.")).toBeVisible();
    await plan.click();
    await expect(plan).toHaveAttribute("aria-selected", "true");
    await expect(one.words("Free for up to ten people.")).toBeVisible();
  }
});

both("a section unfolds in its place and folds shut again", async (one) => {
  await one.opens("fold", "desk");
  const more = one.button("How the price is made");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(one.words("Harbour fee")).toBeHidden();
  await one.presses(more);
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(one.words("Harbour fee")).toBeVisible();
  await one.presses(more);
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(one.words("Harbour fee")).toBeHidden();
});

both("each question unfolds and folds its own answer without moving the others", async (one) => {
  await one.opens("questions", "desk");
  const cost = one.button("What does it cost?");
  const leave = one.button("Can we take our lists with us?");
  await expect(cost).toHaveAttribute("aria-expanded", "false");
  await expect(leave).toHaveAttribute("aria-expanded", "false");
  await one.presses(cost);
  await expect(cost).toHaveAttribute("aria-expanded", "true");
  await expect(one.words("Nothing for up to ten people.")).toBeVisible();
  await one.presses(leave);
  await expect(cost).toHaveAttribute("aria-expanded", "true");
  await expect(leave).toHaveAttribute("aria-expanded", "true");
  await expect(one.words("Yes, as a file at any time.")).toBeVisible();
  await cost.click();
  await expect(cost).toHaveAttribute("aria-expanded", "false");
  await expect(leave).toHaveAttribute("aria-expanded", "true");
  await expect(one.words("Nothing for up to ten people.")).toBeHidden();
  await expect(one.words("Yes, as a file at any time.")).toBeVisible();
});

both(
  "notes stack above each other, undo restores a removed list, and Saved goes once read",
  async (one) => {
    await one.opens("note", "desk");
    await one.presses(one.button("Save"));
    await expect(one.words("Saved")).toBeVisible();
    await one.presses(one.button("Remove Groceries"));
    await expect(rows(one, "My lists")).toHaveText([/^Books/]);
    await expect(one.words("“Groceries” removed")).toBeVisible();
    await expect(one.words("Saved")).toBeVisible();
    await one.presses(one.button("Undo"));
    await expect(rows(one, "My lists")).toHaveText([/^Groceries/, /^Books/]);
    await expect(one.words("“Groceries” removed")).toHaveCount(0);
    await one.page.mouse.move(1, 1);
    await expect(one.words("Saved")).toHaveCount(0, PATIENT);
  },
);

both(
  "a copy button puts the link into the clipboard, says Copied, and returns on its own",
  async (one) => {
    if (one.page.context().browser()?.browserType().name() === "chromium") {
      await one.page.context().grantPermissions(["clipboard-write"]);
    }
    const chat = await Chat.open(one.page);
    await one.page.bringToFront();
    await one.opens("copy", "desk");
    const copy = one.button("Copy the link");
    await one.presses(copy);
    await expect(one.button("Copied")).toBeVisible();
    expect(await chat.pasted()).toBe("https://lists.example/groceries");
    await one.page.bringToFront();
    await expect(copy).toBeVisible(PATIENT);
  },
);
