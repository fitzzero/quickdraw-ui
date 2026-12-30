// What whoever can't see a table hears of it, as the browser itself works that out.
import { expect, type Locator, type Page, test } from "playwright/test";
import { bringAxe, wrongOn } from "./axe";
import { quiet } from "./waits";

const DESK = [1180, 760] as const;
const PHONE = [390, 844] as const;
const boats = (page: Page): Locator => page.getByRole("table", { name: "Boats" });

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== "chromium", "only Chrome says what it tells a screen reader");
});
async function open(page: Page, [width, height]: readonly [number, number]): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.setViewportSize({ width, height });
  await page.goto("/moorings/index.html");
  await expect(page.locator("canvas")).toBeVisible();
  await quiet(page);
}

test("whoever listens hears a table with its name, how many rows there are, its heads and its cells", async ({
  page,
}) => {
  await open(page, DESK);
  await expect(boats(page)).toHaveAttribute("aria-rowcount", "1001");
  await expect(boats(page).getByRole("columnheader")).toHaveCount(6);
  const client = await page.context().newCDPSession(page);
  const { nodes } = await client.send("Accessibility.getFullAXTree");
  const known = new Map(nodes.map((node) => [node.nodeId, node]));
  /** From the outside in, and only what says something about itself. */
  const heardIn = (id: string): readonly string[] => {
    const { role, name, ignored = true, childIds = [] } = known.get(id) ?? {};
    const own = `${String(role?.value)} ${String(name?.value ?? "")}`.trim();
    const isSilent = ignored || /^(generic|StaticText|InlineTextBox|none)\b/.test(own);
    return [...(isSilent ? [] : [own]), ...childIds.flatMap(heardIn)];
  };
  const table = nodes.find(({ name, role }) => role?.value === "table" && name?.value === "Boats");
  const said = (...cells: readonly string[]) => ["row", ...cells.map((one) => `cell ${one}`)];
  expect(heardIn(table?.nodeId ?? "").slice(0, 28)).toEqual([
    ...["table Boats", "row"],
    ...["Boat", "Home port", "Berth", "Length", "Here since"].flatMap((one) => [
      `columnheader ${one}`,
      `button ${one}`,
    ]),
    "columnheader Paid",
    // What scrolls below the head.
    "rowgroup",
    ...said("Blue Anchor", "Aarhus", "B 110", "5.1 m", "18 April", "Ask"),
    "button Ask",
    ...said("Blue Anchor 2", "Galway", "B 126", "18.5 m", "22 April", "Yes").slice(0, 6),
  ]);
});

for (const [name, size] of [
  ["a desk", DESK],
  ["a phone", PHONE],
] as const) {
  test(`nothing is wrong with a table on ${name} for whoever can't see it, whatever it shows`, async ({
    page,
  }) => {
    await open(page, size);
    await bringAxe(page);
    expect(await wrongOn(page)).toEqual([]);
    // Somebody has sorted its rows, and chosen one of them. On a phone, it's wider than its place.
    await page.getByRole("button", { name: "Home port", exact: true }).click();
    await boats(page).getByRole("row").nth(2).press("Enter");
    await expect(boats(page).locator("[aria-current=true]")).toHaveCount(1);
    expect(await wrongOn(page)).toEqual([]);
    // Here, nobody can use anything in the table. So it's a stop for the keys itself, once it's too wide.
    await page.getByRole("button", { name: "Night watch" }).click();
    for (let more = 0; more < 5; more++) {
      await page.getByRole("button", { name: "One more night" }).click();
    }
    await expect(page.getByRole("columnheader")).toHaveCount(10);
    await quiet(page);
    expect(await wrongOn(page)).toEqual([]);
  });
}
