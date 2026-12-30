// A form on a board: what somebody types into a field, a label above it and a mistake below it, each with one press. And a mistake can
// be looked at like any other state, by a word at the corner of its field.
import { expect, test } from "playwright/test";
import { edit, field, layer, lineOf, named, option } from "./editor";
import { nothingFor } from "./waits";

const DESK = { width: 1280, height: 800 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

const FORM = `Hoard: screen, 390 x 844
  "Who guards it": title
  Mail: field "you@example.com"
  Row: row
    Name: field "Smaug", rest
    "Look": button
  Rules: switch "I've read the rules"
  "Send": button
`;

test("one says what somebody types into a field, sees a choice before it's made, and takes it back", async ({
  page,
}) => {
  const board = await edit(page, "Hoard.Mail", FORM);
  const takes = named(board, /^What somebody types there: /);
  await expect(takes).toHaveAccessibleName("What somebody types there: anything");
  await takes.click();
  // All that there is, with "anything" first.
  await expect(board.part("popup").getByRole("option")).toHaveCount(20);
  await option(board, "postcode").hover();
  // Nobody has chosen it yet.
  expect(await lineOf(board, "Mail")).toBe('Mail: field "you@example.com"');
  await option(board, "email").click();
  expect(await lineOf(board, "Mail")).toBe('Mail: field "you@example.com", takes email');
  await expect(takes).toHaveAccessibleName("What somebody types there: email");
  await takes.click();
  await option(board, "anything").click();
  expect(await lineOf(board, "Mail")).toBe('Mail: field "you@example.com"');
  // Each choice is one step.
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => lineOf(board, "Mail")).toContain("takes email");
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => lineOf(board, "Mail")).not.toContain("takes");
  // A switch takes nothing.
  await board.press(await board.spot("Hoard.Rules", 0.95, 0.5));
  await expect(layer(board)).toHaveAccessibleName("Everything about Rules");
  await expect(takes).toBeHidden();
  await expect(named(board, "Add a label")).toBeVisible();
  expect(board.errors).toEqual([]);
});

test("a label and a mistake come with one press each, in the right place and for that field", async ({
  page,
}) => {
  const board = await edit(page, "Hoard.Row.Name", FORM);
  await named(board, "Add a label").click();
  // It stands above the row, because in there it would have no room. And whoever has added it writes it next.
  await expect(layer(board)).toHaveAccessibleName("Everything about Name label");
  expect(await lineOf(board, "Name label")).toBe('Name label: text "Name", for Name');
  await field(board, "What it says").fill("Who sleeps on it");
  await page.keyboard.press("Enter");
  expect(await lineOf(board, "Name label")).toBe('Name label: text "Who sleeps on it", for Name');
  const [label, row] = [await board.where("Hoard.Name label"), await board.where("Hoard.Row")];
  expect(label.y + label.high).toBeLessThanOrEqual(row.y + 1);

  // Now it has one, so nobody asks for that again.
  await board.press(await board.spot("Hoard.Row.Name", 0.9, 0.5));
  await expect(layer(board)).toHaveAccessibleName("Everything about Name");
  await expect(named(board, "Add a label")).toBeHidden();
  await named(board, "Add a mistake").click();
  await expect(layer(board)).toHaveAccessibleName("Everything about Name mistake");
  expect(await lineOf(board, "Name mistake")).toBe(
    'Name mistake: text "That\'s not right", for Name, only in wrong',
  );
  // One sees it, although nothing is wrong as a rule.
  const below = await board.where("Hoard.Row");
  expect((await board.where("Hoard.Name mistake")).y).toBeGreaterThanOrEqual(below.y + below.high);
  expect(board.errors).toEqual([]);
});

test("a mistake is a state of its field, and one looks at it with a press on its word", async ({
  page,
}) => {
  const text = FORM.replace(
    "  Row: row\n",
    `  Mail mistake: text "That's no address", for Mail, only in wrong\n  Row: row\n`,
  );
  const board = await edit(page, "Hoard.Mail", text);
  const wrong = named(board, "wrong");
  await expect(wrong).toHaveAttribute("aria-pressed", "false");
  // Nobody can draw anything into a field. So it has no other states.
  await expect(field(board, "New state")).toBeHidden();
  const before = (await board.where("Hoard.Row")).y;
  await wrong.click();
  await expect(wrong).toHaveAttribute("aria-pressed", "true");
  const { y: at, high } = await board.where("Hoard.Mail mistake");
  expect(high).toBeGreaterThan(10);
  expect((await board.where("Hoard.Row")).y).toBeGreaterThan(before);
  // That's only one's own view, and changes nothing.
  expect((await board.kept()).text).toBe(text);
  await wrong.click();
  await expect(wrong).toHaveAttribute("aria-pressed", "false");
  expect((await board.where("Hoard.Row")).y).toBeCloseTo(before, 0);
  // The same with the word at its corner on the board.
  const word = await board.where("Hoard.Mail: wrong");
  await board.press([word.x + word.wide / 2, word.y + word.high / 2]);
  await expect.poll(async () => (await board.where("Hoard.Mail mistake")).y).toBeCloseTo(at, 0);
  // Without its field, nothing can be wrong. So the text goes along.
  await board.press(await board.spot("Hoard.Mail", 0.9, 0.5));
  await page.keyboard.press("Delete");
  await expect.poll(async () => (await board.kept()).text).not.toContain("Mail");
  await nothingFor(page, 100);
  expect(board.errors).toEqual([]);
});
