// What somebody hears who can't see a page: for each box what it is and what it's called, as the browser itself works that
// out. heard.txt has all of it for every page of the drawing that a new board begins with, so whoever changes a name sees that
// there. `bun run test:browser -- heard --update-snapshots` writes it anew.
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "playwright/test";
import { readText, writeText } from "#bones/text";
import EveryInput from "../drawings/every-input";
import Settings from "../drawings/settings";
import type { App, Sized } from "./any-app";
import type { Picked } from "#twin/sample";
import { type Axe, bringAxe, HOW } from "./axe";
import { runApp } from "./run-app";

type Shown = Window & { app: App };
const TEXT = readFileSync("src/board/app.txt", "utf8");
const SCREENS = readText(TEXT)
  .tree.boxes.filter(({ kind }) => kind === "screen")
  .map(({ name }) => name);
/** No page of that drawing has a slider, and this one of the lab has all kinds of them. */
const [SETTINGS, EVENING, EVERY_INPUT] = [
  writeText(Settings),
  "Evening",
  writeText(EveryInput),
] as const;

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== "chromium", "only Chrome says what it tells a screen reader");
});
async function open(page: Page, text: string): Promise<readonly Sized[]> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "any-app.ts", [1280, 800], true);
  return page.evaluate((all) => (window as unknown as Shown).app.take(all), text);
}
/** Shows a page in a window as large as its drawing. */
async function show(page: Page, { screen, wide, high }: Sized, picked: Picked = {}): Promise<void> {
  await page.setViewportSize({ width: wide, height: high });
  await page.evaluate(
    ([name, width, height, more]) => {
      const root = document.getElementById("app") as HTMLElement;
      Object.assign(root.style, { width: `${width}px`, height: `${height}px` });
      (window as unknown as Shown).app.show({ screen: name, picked: more });
    },
    [screen, wide, high, picked] as const,
  );
}

interface Said {
  readonly value?: unknown;
}
/** What Chrome tells a screen reader about a box, as far as this needs it. */
interface Node {
  readonly nodeId: string;
  readonly ignored: boolean;
  readonly role?: Said;
  readonly name?: Said;
  readonly description?: Said;
  readonly properties?: readonly { readonly name: string; readonly value: Said }[];
  readonly childIds?: readonly string[];
}
/**
 * What says nothing about a box: how a browser puts a page together. And there's a place on each page for what comes by itself,
 * which aloud.spec.ts looks at.
 */
const SILENT: ReadonlySet<string> = new Set([
  ...["RootWebArea", "generic", "none", "InlineTextBox", "LineBreak", "LabelText", "log"],
]);
/** Of all that a browser says about a box, whatever changes what somebody does with it. */
const SAID: ReadonlySet<string> = new Set([
  ...["level", "checked", "pressed", "expanded", "disabled", "hasPopup", "modal"],
]);
const WHOLE: ReadonlySet<string> = new Set(["button", "link", "switch"]);
const kindOf = ({ role }: Node): string => String(role?.value ?? "");
const isSilent = (node: Node): boolean => node.ignored || SILENT.has(kindOf(node));
const nameOf = ({ name }: Node): string => String(name?.value ?? "");
/** What it is, what it's called, and how it is right now. Words alone are only words. */
function said(node: Node): string {
  const { description, properties = [] } = node;
  const kind = kindOf(node);
  const now = properties.filter(({ name, value: { value } }) => {
    // Every row says that it's no list in another list.
    const isUsual = name === "level" && kind === "listitem";
    return SAID.has(name) && !isUsual && value !== false && value !== "false";
  });
  return [
    kind === "StaticText" ? "" : kind,
    nameOf(node) && JSON.stringify(nameOf(node)),
    ...now.map(({ name, value }) => `${name} ${String(value.value)}`),
    description?.value ? `(${String(description.value)})` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
/** The whole page in words, a line for each box, and what is in it stands further in. */
async function outline(page: Page): Promise<string> {
  const client = await page.context().newCDPSession(page);
  const { nodes } = await client.send("Accessibility.getFullAXTree");
  const known = new Map<string, Node>(nodes.map((node) => [node.nodeId, node]));
  /** `called` is what the box around it is called. Its words are in there already. */
  const write = (id: string, far = "", called = ""): readonly string[] => {
    const node = known.get(id);
    if (!node) {
      return [];
    }
    const name = nameOf(node);
    const isAgain = kindOf(node) === "StaticText" && (name.trim() === "" || name === called);
    const isLine = !isSilent(node) && !isAgain;
    // What stands in a button is its name, or somebody has given it another one.
    const inside = (WHOLE.has(kindOf(node)) ? [] : (node.childIds ?? [])).flatMap((kid) =>
      write(kid, isLine ? `${far}  ` : far, isLine ? name : called),
    );
    const [only = "", ...others] = inside;
    // A paragraph is nothing but its words.
    const isWords = isLine && name === "" && others.length === 0 && only.trim().startsWith('"');
    return isWords
      ? [`${far}${said(node)} ${only.trim()}`]
      : isLine
        ? [`${far}${said(node)}`, ...inside]
        : inside;
  };
  return write(nodes[0]?.nodeId ?? "").join("\n");
}

test("what one hears on every page is what heard.txt says", async ({ page }) => {
  let all = "";
  for (const one of await open(page, TEXT)) {
    await show(page, one);
    all += `# ${one.screen}\n${await outline(page)}\n\n`;
  }
  expect(all).toMatchSnapshot("heard.txt");
});

test("of a slider, one hears what it's for, its number, and what is wrong with it", async ({
  page,
}) => {
  const evening = (await open(page, SETTINGS)).find(({ screen }) => screen === EVENING);
  await show(page, evening as Sized, { "Loud/wrong": ["wrong"] });
  const client = await page.context().newCDPSession(page);
  const { nodes } = await client.send("Accessibility.getFullAXTree");
  const sliders = nodes.filter((node) => kindOf(node) === "slider");
  // What stands in a list comes last here.
  expect(sliders.map((node) => `${said(node)}: ${String(node.value?.value)}`)).toEqual([
    'slider "Loudness" (The neighbors are asleep.): 50',
    'slider "Warmth, once the stove is lit" disabled true: 50',
    'slider "Bright": 50',
    'slider "Bright": 0',
    // This one has no number yet. A screen reader gets a space in the place of that, but this protocol only says what the element has.
    'slider "Bright": 50',
  ]);
  const all = page.getByRole("slider");
  await expect(all.nth(0)).toHaveAttribute("aria-invalid", "true");
  await expect(all.nth(2)).not.toHaveAttribute("aria-valuetext");
  await expect(all.nth(3)).toHaveAttribute("aria-valuetext", " ");
});

for (const [text, screen] of [
  ...SCREENS.map((name) => [TEXT, name] as const),
  [SETTINGS, EVENING] as const,
  [SETTINGS, "Invite"] as const,
  [EVERY_INPUT, "Every input"] as const,
]) {
  test(`nothing is wrong with "${screen}" for whoever can't see it, in any of its states`, async ({
    page,
  }) => {
    const size = (await open(page, text)).find((one) => one.screen === screen);
    if (size) {
      await show(page, size);
    }
    await bringAxe(page);
    const wrong = await page.evaluate(
      async ([name, how]) => {
        const { app, axe } = window as unknown as Shown & { readonly axe: Axe };
        const found: string[] = [];
        for (const picked of app.picks(name)) {
          app.show({ screen: name, picked });
          const { violations } = await axe.run(document.body, how);
          for (const { id, nodes } of violations) {
            found.push(...nodes.map(({ html }) => `${id}: ${html} in ${JSON.stringify(picked)}`));
          }
        }
        return found;
      },
      [screen, HOW] as const,
    );
    expect(wrong).toEqual([]);
  });
}
