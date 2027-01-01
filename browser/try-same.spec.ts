// A page that somebody tries is the one that an app would show. What stands around it there, such as the small button at the
// edge or the bars of a board, has a style of its own, and none of that may reach the page.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { TriedLab } from "../demo/tried/main";
import { Trying, WINDOWS } from "./trying";

test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: WINDOWS.desk });

/** One of each kind, with whatever a browser draws in a way of its own. */
const ALL = `All: screen, 390 x 700
  Head: row
    Title: title "All of it", rest
    Loud: button "Loud", on
    Off: button "Off", disabled
  Sound: switch "Sound"
  Line: row
    Quiet: switch "Quiet", rest, on
    Still: switch "Still", disabled
  Note: text "Longer than one line, so one sees where a browser goes on with the next one."
  Where: field "Where to?"
  More: link "More about it"
  Ask: button "Ask"
  You: same as You, as signed out
  Plan: picture, 30 high
  List: rest, scrolls
    Row: row, 60 high, many
      Name: text "Ada", rest
      Buy: button "Buy"
  Sure: over All, middle, 300 wide
    Really: title "Really?"
    Sign: field "Your name"
    Yes: button "Yes"

You: row, 36 high
  Name: text "Ben", only in signed in
  In: link "Sign in", only in signed out

Ask -> Sure: opens
Yes -> Sure: closes
Row -> Sure: opens
`;
/** What an element is, where it is on its page, and all that a browser says about its look. */
interface Look {
  readonly is: string;
  readonly at: readonly number[];
  readonly says: Readonly<Record<string, string>>;
}
const looksOf = (root: Locator): Promise<readonly Look[]> =>
  root.evaluate((page) => {
    const from = page.getBoundingClientRect();
    const saidOf = (element: Element, part: string): readonly (readonly [string, string])[] => {
      const style = getComputedStyle(element, part || null);
      const isThere = part === "" || !["none", "normal"].includes(style.content);
      // A variable does nothing by itself, and a page only asks for its own.
      const names = isThere ? [...style].filter((name) => !name.startsWith("--")) : ["content"];
      return names.map((name) => [`${part} ${name}`.trim(), style.getPropertyValue(name)]);
    };
    // The engine's picture is one of them, and only the page itself says how large that is.
    return [...page.querySelectorAll(":scope *:not(canvas)")].map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      // What isn't there, such as a closed dialog, is nowhere.
      const at = width > 0 || height > 0 ? [x - from.x, y - from.y, width, height] : [];
      return {
        is: `${element.tagName.toLowerCase()} "${element.textContent.slice(0, 20)}"`,
        at: at.map((size) => Math.round(size * 64) / 64),
        says: Object.fromEntries(
          ["", "::before", "::after"].flatMap((one) => saidOf(element, one)),
        ),
      };
    });
  });
/** Whatever is different, in words. */
function differences(here: readonly Look[], inApp: readonly Look[]): readonly string[] {
  if (here.length !== inApp.length) {
    return [`${here.length} elements and not ${inApp.length}`];
  }
  return inApp.flatMap(({ is, at, says }, k) => {
    const { is: isNow, at: atNow, says: saysNow } = here[k] as Look;
    const names = Object.keys({ ...says, ...saysNow }).filter((one) => says[one] !== saysNow[one]);
    return [
      ...(is === isNow ? [] : [`${isNow} and not ${is}`]),
      ...(String(at) === String(atNow) ? [] : [`${is} is at ${atNow} and not at ${at}`]),
      ...names.map((one) => `${is}: ${one} is ${saysNow[one]} and not ${says[one]}`),
    ];
  });
}
/** What one does on the page, one thing after the other. */
const STEPS: Readonly<Record<string, (page: Page, root: Locator) => Promise<void>>> = {
  "at rest": () => Promise.resolve(),
  "with the mouse on a button": (_, root) =>
    root.getByRole("button", { name: "Ask", exact: true }).hover(),
  "with the mouse on a switch": (_, root) => root.getByRole("switch", { name: "Sound" }).hover(),
  "with the focus in a field": (_, root) => root.getByRole("textbox", { name: "Where" }).focus(),
  "with the focus on a button": (page) => page.keyboard.press("Shift+Tab"),
  "with a dialog on top": async (_, root) => {
    await root.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(root.getByRole("dialog")).toBeVisible();
  },
};
type Looks = Readonly<Record<keyof typeof STEPS, readonly Look[]>>;
async function walk(page: Page): Promise<Looks> {
  const root = page.locator(".qd", { has: page.getByRole("main") });
  // Until the engine draws, a page has colors of its own.
  await expect(root.locator("> canvas")).toBeVisible();
  // One of its parts is always in the same state, and nobody has to say so here.
  await expect(root.getByText("Sign in")).toBeVisible();
  await expect(root.getByText("Ben")).toHaveCount(0);
  const looks: Record<string, readonly Look[]> = {};
  for (const [step, take] of Object.entries(STEPS)) {
    await take(page, root);
    looks[step] = await looksOf(root);
  }
  return looks;
}

test("a page is the same in an app, where somebody tries it, and where they try it on a board", async ({
  page,
}) => {
  await page.goto("/tried/index.html?empty");
  await page.evaluate((text) => {
    (window as unknown as { tried: TriedLab }).tried.play(text, "All", [390, 700]);
  }, ALL);
  const inApp = await walk(page);
  await page.goto("about:blank");
  await page.goto("/tried/index.html?empty");
  await page.evaluate((text) => {
    (window as unknown as { tried: TriedLab }).tried.open(text, "All");
  }, ALL);
  const alone = await walk(page);
  await Trying.open(page, { text: ALL, places: { All: [0, 0] }, at: "All" });
  const onBoard = await walk(page);
  for (const step of Object.keys(STEPS)) {
    expect.soft(differences(alone[step] ?? [], inApp[step] ?? []), `alone, ${step}`).toEqual([]);
    expect
      .soft(differences(onBoard[step] ?? [], inApp[step] ?? []), `on a board, ${step}`)
      .toEqual([]);
  }
});
