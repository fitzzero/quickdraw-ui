// One watches an agent draw: its new boxes open one after another, and its star goes along. Time only passes here when
// a test says so. So it's all the same how quick a machine is.
import { expect, test } from "playwright/test";
import { MEANS } from "#board/fixture";
import { layPage, pathOf } from "#board/lay";
import { Dice } from "#board/robot";
import { readText } from "#bones/text";
import { Watched } from "./watched";

test.use({ viewport: { width: 1600, height: 760 } });

type Text = readonly [name: string, ...inside: (Text | string)[]];
/** A page with a head, a list, and a foot. */
const TRIPS: Text = [
  "Trips",
  ["Head", "Title", "New"],
  ["List", ["First", "Photo", "Name"], ["Second", "Photo", "Name"]],
  ["Foot", "Pack", "Done"],
];
const boxOf = ([name, ...inside]: Text, isPage = true): object => ({
  name,
  ...(isPage ? { kind: "screen", wide: 390, high: 844 } : name === "List" && { rest: true }),
  inside: inside.map((one) =>
    typeof one === "string"
      ? { name: one, kind: one === "Photo" ? "picture" : "button", words: one }
      : boxOf(one, false),
  ),
});
const pathsOf = ([name, ...inside]: Text, around = ""): readonly string[] => [
  `${around}${name}`,
  ...inside.flatMap((one) =>
    typeof one === "string" ? [`${around}${name}.${one}`] : pathsOf(one, `${around}${name}.`),
  ),
];
const ALL = pathsOf(TRIPS);

const add = (box: object, into = ""): object => ({ do: "add", into, box });

test("an agent's page opens box by box, and then nothing runs any more", async ({ page }) => {
  const watched = await Watched.open(page);
  await watched.draw([add(boxOf(TRIPS))]);
  await expect(watched.star).toHaveCount(1);
  const seen: (readonly string[])[] = [];
  for (let k = 0; k < 18; k++) {
    seen.push(await watched.seen(ALL));
    await watched.pass(100);
  }
  expect(seen[0]).toEqual(["Trips"]);
  // Whatever is there stays, and more comes until all of it is there: first what holds others, and then the rest.
  const holders = ALL.filter((path) => ALL.some((one) => one.startsWith(`${path}.`)));
  for (const [k, now] of seen.entries()) {
    expect(now).toEqual(expect.arrayContaining([...(seen[k - 1] ?? [])]));
    const isFramed = holders.every((path) => now.includes(path));
    expect(isFramed || now.every((path) => holders.includes(path)), now.join(" ")).toBe(true);
  }
  expect(new Set(seen.map((now) => now.length)).size).toBeGreaterThan(6);
  expect(seen.at(-1)).toEqual(ALL);
  await expect(watched.star).toHaveCount(0);
  expect(await watched.pictures(1000)).toBe(0);
  expect(watched.ben.errors).toEqual([]);
});

test("whoever presses anywhere, or Escape, has all of it there in the next picture", async ({
  page,
}) => {
  const watched = await Watched.open(page);
  const { ben } = watched;
  const draws = async (name: string): Promise<readonly string[]> => {
    await watched.draw([add({ ...boxOf(TRIPS), name })]);
    await watched.pass(250);
    const paths = ALL.map((path) => path.replace("Trips", name));
    expect((await watched.seen(paths)).length).toBeLessThan(paths.length / 2);
    return paths;
  };
  const isThere = async (paths: readonly string[]): Promise<void> => {
    await watched.pass(20);
    expect(await watched.seen(paths)).toEqual(paths);
    await expect(watched.star).toHaveCount(0);
  };
  const first = await draws("Trips");
  const { x = 0, y = 0, width = 0, height = 0 } = (await ben.part("board").boundingBox()) ?? {};
  // The press does what it always does: here it selects the button that wasn't there yet.
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await isThere(first);
  await page.mouse.up();
  await watched.pass(100);
  await expect(ben.button("Delete")).toBeVisible();
  // And Escape still ends that he follows somebody.
  const [sign, followed] = ["Follow Ada's agent", "You follow Ada's agent"];
  await ben.button(sign).click();
  await expect(ben.button(followed)).toBeVisible();
  const second = await draws("More");
  await page.keyboard.press("Escape");
  await isThere(second);
  await expect(ben.button(sign)).toBeVisible();
  expect(ben.errors).toEqual([]);
});

test("a page is all there once somebody changes it, and what people draw is there at once", async ({
  page,
}) => {
  const watched = await Watched.open(page);
  await watched.draw([add(boxOf(TRIPS))]);
  await watched.pass(200);
  expect(await watched.seen(ALL)).not.toContain("Trips.Foot.Done");
  await watched.draw([add({ name: "Hers", kind: "button" }, "Trips.Head")], {}, "Ada");
  expect(await watched.seen([...ALL, "Trips.Head.Hers"])).toHaveLength(ALL.length + 1);
  await watched.pass(800);
  await expect(watched.star).toHaveCount(0);
  await watched.draw([add({ ...boxOf(TRIPS), name: "Hers" })], {}, "Ada");
  expect(await watched.seen(["Hers", "Hers.Foot.Done"])).toHaveLength(2);
  // Of what the agent does with it now, only the new box opens. It moves, renames and takes away as ever.
  await watched.draw([
    { do: "move", box: "Hers.Head.New", into: "Hers.Foot" },
    { do: "rename", box: "Hers.List.First", name: "One" },
    { do: "remove", box: "Hers.List.Second" },
    add({ name: "Note", kind: "text", words: "Two days" }, "Hers.List"),
    add({ name: "Close", kind: "button" }, "Hers.Foot"),
  ]);
  const [moved, fresh] = [
    ["Hers.Foot.New", "Hers.List.One.Name", "Hers.Foot.Done"],
    ["Hers.List.Note", "Hers.Foot.Close"],
  ];
  expect(await watched.seen([...moved, ...fresh])).toEqual([...moved, fresh[0]]);
  await watched.pass(600);
  expect(await watched.seen([...moved, ...fresh])).toEqual([...moved, ...fresh]);
});

test("whoever follows the agent sees its page open, once the view is there", async ({ page }) => {
  const watched = await Watched.open(page, "Home: screen, 390 x 844");
  await watched.ben.button("Follow Ada's agent").click();
  await watched.pass(100);
  await watched.draw([add(boxOf(TRIPS))], { places: { Home: [0, 0], Trips: [4000, 3000] } });
  // It's on its way there, and the star waits where the page is going to be.
  await watched.pass(500);
  expect(await watched.seen(ALL)).toEqual([]);
  await expect(watched.star).toHaveCount(1);
  await watched.pass(900);
  const some = await watched.seen(ALL);
  expect(some).toContain("Trips.Head");
  expect(some).not.toContain("Trips.Foot.Done");
  await watched.pass(1500);
  expect(await watched.seen(ALL)).toEqual(ALL);
  await expect(watched.star).toHaveCount(0);
  expect(await watched.pictures(1000)).toBe(0);
});

test("whoever follows a quick agent sees each of its pages open", async ({ page }) => {
  const watched = await Watched.open(page, "Home: screen, 390 x 844");
  await watched.ben.button("Follow Ada's agent").click();
  await watched.pass(100);
  const names = ["One", "Two", "Three"];
  for (const [k, name] of names.entries()) {
    await watched.draw([add({ ...boxOf(TRIPS), name })], {
      places: { [name]: [4000 * (k + 1), 0] },
    });
    // The next one comes before all of this one is there.
    const counts: number[] = [];
    for (let time = 0; time < 1900; time += 100) {
      counts.push((await watched.seen(ALL.map((path) => path.replace("Trips", name)))).length);
      await watched.pass(100);
    }
    expect(counts[0], name).toBe(0);
    expect(new Set(counts).size, `${name}: ${counts.join(" ")}`).toBeGreaterThan(4);
    expect(counts.at(-1), name).toBeLessThan(ALL.length);
  }
  await watched.pass(1500);
  const lasts = names.map((name) => `${name}.Foot.Done`);
  expect(await watched.seen(lasts)).toEqual(lasts);
  await expect(watched.star).toHaveCount(0);
});

test("a page out of sight is simply there, and from afar all of it comes at once", async ({
  page,
}) => {
  const watched = await Watched.open(page, "Home: screen, 390 x 844");
  await watched.draw([add({ ...boxOf(TRIPS), name: "Away" })], {
    places: { Home: [0, 0], Away: [9000, 0] },
  });
  const away = ALL.map((path) => path.replace("Trips", "Away"));
  expect(await watched.seen(away)).toEqual(away);
  await expect(watched.star).toHaveCount(0);
  await watched.ben.button("Whole board").click();
  await watched.pass(1500);
  await watched.draw([add(boxOf(TRIPS))], { places: { Trips: [4000, 0] } });
  expect(await watched.seen(ALL)).toEqual(ALL);
  await expect(watched.star).toHaveCount(1);
  await watched.pass(700);
  await expect(watched.star).toHaveCount(0);
});

test("the rest comes quickly once the agent has drawn something else", async ({ page }) => {
  const watched = await Watched.open(page);
  // The first page is in the middle of the window, and the others stand beside it. So one sees all of them.
  const names = ["One", "Two", "Three", "Four"];
  const lefts = [0, 150, 300, -150];
  const lasts = names.map((name) => `${name}.Foot.Done`);
  const draws = async (from: number, to: number): Promise<void> => {
    for (const [k, name] of names.slice(from, to).entries()) {
      const box = { ...boxOf(TRIPS), name, wide: 120, high: 560 };
      await watched.draw([add(box)], { places: { [name]: [lefts[from + k] ?? 0, 0] } });
    }
  };
  await draws(0, 2);
  // The first page waits for nobody, and the second one for the first.
  expect(await watched.seen(names)).toEqual(["One"]);
  await watched.pass(350);
  expect(await watched.seen(lasts)).toEqual(["One.Foot.Done"]);
  // Both of these are one more film, one page after the other.
  await draws(2, 4);
  await watched.pass(1500);
  expect(await watched.seen(lasts)).toEqual(lasts.slice(0, 3));
  await watched.pass(3000);
  expect(await watched.seen(lasts)).toEqual(lasts);
  await expect(watched.star).toHaveCount(0);
});

/** A box with any others in it, each with a name of its own. */
function anyBox(dice: Dice, deep: number): object {
  const name = `Box ${dice.below(1e9)}`;
  const count = deep === 0 ? 0 : dice.below(5);
  const inside = Array.from({ length: count }, () => anyBox(dice, deep - 1));
  return count > 0 ? { name, inside } : { name, kind: "button", words: name };
}
/** Any change at all, whether it can be done or not. */
function anyChange(dice: Dice, paths: readonly string[]): object {
  const any = (): string => dice.pick(paths);
  const page = { ...anyBox(dice, 3), kind: "screen", wide: 390, high: 844 };
  return dice.pick([
    ...[add(page), add(page), add(anyBox(dice, 2), any()), add(anyBox(dice, 0), any())],
    ...[
      { do: "remove", box: any() },
      { do: "move", box: any(), into: any() },
    ],
    ...[
      { do: "rename", box: any(), name: `Name ${dice.below(1e9)}` },
      { do: "set", box: any(), facts: { row: true } },
    ],
    // One that repeats another one is laid out anew with every stroke.
    ...[
      add({ name: `Same ${dice.below(1e9)}`, same: any() }, any()),
      { do: "connect", arrow: { from: any(), to: any(), does: "opens" } },
    ],
  ]);
}
/** Two agents and Ada draw, and Ben does anything with his board. */
async function anything(watched: Watched, dice: Dice): Promise<void> {
  const { page, ben } = watched;
  if (dice.next() < 0.35) {
    await page.mouse.move(dice.from(820, 1580), dice.from(60, 680));
    const sign = ben.button("Follow Ada's agent");
    const hands: readonly (() => Promise<unknown>)[] = [
      () => page.mouse.wheel(dice.from(-900, 900), dice.from(-600, 600)),
      ...["Escape", "Home", "Control+z"].map((key) => () => page.keyboard.press(key)),
      ...[() => page.mouse.down(), () => page.mouse.up()],
      // A click waits for real pictures, and with much to do a machine has none to spare.
      ...[1, 2].map(
        () => async () => (await sign.isVisible()) && sign.dispatchEvent("click", { detail: 1 }),
      ),
    ];
    await dice.pick(hands)();
  } else {
    const paths = allIn(await watched.text());
    const count = dice.next() < 0.3 ? 2 : 1;
    const changes = Array.from({ length: count }, () => anyChange(dice, paths));
    const name = (changes[0] as { readonly box?: { readonly name?: string } }).box?.name;
    const place = [dice.from(-2000, 2000), dice.from(-2000, 2000)] as const;
    const isPlaced = name !== undefined && dice.next() < 0.5;
    const by = dice.pick(["agent", "agent", "other", "Ada"] as const);
    await watched.send(changes, isPlaced ? { places: { [name]: place } } : {}, by);
  }
  // Often the next one comes at once. And sometimes a machine is slow, and paints only one picture meanwhile.
  await (dice.next() < 0.6 ? watched.pass(16 + dice.below(200)) : watched.leap(dice.below(1500)));
}
/** The addresses of all that one has to see in a drawing. */
const allIn = (text: string): readonly string[] => {
  const { tree } = readText(text);
  const paths = tree.boxes.flatMap(({ name }) => {
    const { page, part } = layPage(tree, name, MEANS);
    const seen = page.cells.filter(({ at, isBare }) => part.isThere[at] && !isBare);
    return seen.map(({ at }) => pathOf(page, at));
  });
  return [...new Set(paths)];
};
for (let run = 1; run <= (process.env["CI"] ? 1 : 6); run++) {
  test(`nothing stays away, whatever happens meanwhile: ${run}`, async ({ page }) => {
    test.setTimeout(120_000);
    const watched = await Watched.open(page, "Home: screen, 390 x 844\n  Main: rest");
    await watched.addAgent();
    const dice = new Dice(run);
    for (let k = 0; k < 12; k++) {
      for (let some = 1 + dice.below(6); some > 0; some--) {
        await anything(watched, dice);
      }
      // After a while, all of it is there, and nobody draws any more.
      await page.mouse.up();
      for (let some = 0; some < 20; some++) {
        await watched.leap(400);
      }
      const paths = allIn(await watched.text());
      expect(await watched.seen(paths), `round ${k}`).toEqual(paths);
      await expect(watched.star).toHaveCount(0);
      expect(watched.ben.errors).toEqual([]);
    }
  });
}

test.describe("with less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("all of it is there at once", async ({ page }) => {
    const watched = await Watched.open(page);
    await watched.draw([add(boxOf(TRIPS))]);
    expect(await watched.seen(ALL)).toEqual(ALL);
    await expect(watched.star).toHaveCount(0);
  });
});
