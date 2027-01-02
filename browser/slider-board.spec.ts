// A slider on a board. It shows no words, so a label says what it's for. A drawing says no number either, so its knob stands in the
// middle, and it's there when somebody tries the page.
import { expect, test } from "playwright/test";
import { drawn, edit, field, layer, lineOf, named, option } from "./editor";
import { colorsAt } from "./pictures";
import { Trying } from "./trying";

const DESK = { width: 1280, height: 800 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

const FORM = `Sound: screen, 390 x 844
  "Tonight": title
  Loud: switch "Louder at night"
  Row: row
    "Bass": text
    Low: slider, rest
  Never: slider, disabled
`;

test("a switch can become a slider, and then a label says what it's for", async ({ page }) => {
  const board = await edit(page, "Sound.Loud", FORM);
  const { high } = await board.where("Sound.Loud");
  await expect(field(board, "What it says")).toBeVisible();
  await named(board, "What it is: Switch").click();
  await option(board, "Slider").click();
  await expect.poll(() => lineOf(board, "Loud")).toBe("Loud: slider");
  await expect(named(board, "What it is: Slider")).toBeVisible();
  await expect(field(board, "What it says")).toBeHidden();
  // It's as high as the switch was, and as wide as the page leaves room for.
  const [slider, whole] = [await board.where("Sound.Loud"), await board.where("Sound")];
  expect(slider.high).toBeCloseTo(high, 0);
  expect(slider.wide / whole.wide).toBeGreaterThan(0.9);

  await named(board, "Add a label").click();
  await expect(layer(board)).toHaveAccessibleName("Everything about Loud label");
  expect(await lineOf(board, "Loud label")).toBe('Loud label: text "Loud", for Loud');
  await board.press(await board.spot("Sound.Loud", 0.9, 0.5));
  await expect(layer(board)).toHaveAccessibleName("Everything about Loud");
  await named(board, "Add a mistake").click();
  expect(await lineOf(board, "Loud mistake")).toContain("for Loud, only in wrong");
  // Each of these is one step back.
  await page.keyboard.press("Escape");
  for (let k = 0; k < 3; k++) {
    await page.keyboard.press("ControlOrMeta+z");
  }
  await expect.poll(async () => (await board.kept()).text).toBe(FORM);
  expect(board.errors).toEqual([]);
});

test("one sees its knob in the middle, and a line up to both ends", async ({ page }) => {
  const board = await edit(page, "Sound.Tonight", FORM);
  await page.keyboard.press("Escape");
  await page.mouse.move(1, 1);
  const { x, y, wide, high } = await board.where("Sound.Row.Low");
  const zoom = high / 44;
  const at = (across: number, down: number): readonly [number, number] => [
    Math.floor(x + wide * across),
    Math.floor(y + high / 2 + down * zoom),
  ];
  const colors = await colorsAt(page, await drawn(page), [
    ...[at(0.5, 0), at(0.5, 7), at(0.25, 0), at(0.25, 7), at(0.75, 0)],
  ]);
  const isDark = colors.map((color) => Number.parseInt(color.slice(1, 3), 16) < 0x80);
  const [knob, belowKnob, bar, belowBar, rest] = isDark;
  // The knob reaches below its line, and nothing else does. Behind it, one sees through the line.
  expect({ knob, belowKnob, bar, belowBar, rest }).toEqual({
    ...{ knob: true, belowKnob: true, bar: true, belowBar: false, rest: false },
  });
  expect(board.errors).toEqual([]);
});

test("whoever tries the page pulls it, and the drawing stays as it is", async ({ page }) => {
  const trying = await Trying.board(page, { text: FORM, places: { Sound: [0, 0] } });
  const before = await trying.board.kept();
  await trying.start("Sound");
  const low = trying.main.getByRole("slider", { name: "Low" });
  await expect(low).toHaveValue("50");
  const { x = 0, y = 0, width = 0, height = 0 } = (await low.boundingBox()) ?? {};
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width - 1, y + height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(low).toHaveValue("100");
  await low.press("ArrowLeft");
  await expect(low).toHaveValue("99");
  // Nobody can use this one, and its knob is where the board has shown it.
  const never = trying.main.getByRole("slider", { name: "Never" });
  await expect(never).toBeDisabled();
  await expect(never).toHaveValue("50");
  await trying.back.click();
  await trying.isBack();
  expect(await trying.board.kept()).toEqual(before);
});
