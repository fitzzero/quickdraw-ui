// The messages of a chat that glide. What counts is where one sees them, and never how far they are from the beginning: a new
// one at the end lets all others go up, and older ones above move nobody. The clock stands still here, so each picture is
// there to be looked at.
import { expect, type Page, test } from "playwright/test";
import { bones } from "#skin/bones";
import type { Skin } from "#skin/skin";
import {
  draft,
  drawn,
  type How,
  inPictures,
  type Message,
  messages,
  openTalk,
  PULLED,
  rewrite,
  roomIs,
  SAYS,
  scrollUp,
  seenIn,
  type State,
  type Talk,
} from "./talk";
import { expectSame, photoOf } from "./pictures";

/** So long it takes, in milliseconds, and so long it is from one picture to the next. And the server takes that long. */
const [TAKES, FRAME, ANSWERS] = [240, 16, 700];
/** Slow at both ends. */
const ease = (part: number): number => part * part * (3 - 2 * part);
const WORDS =
  "It has three lines, because somebody has a lot to tell about lamps and tables and cake.";

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});
/** Opens the chat, so far up from its end. From then on, time only goes on when a test says so. */
async function open(page: Page, up = 0, how: How = {}): Promise<void> {
  await page.clock.install();
  await openTalk(page, how);
  await rewrite(page, SAYS);
  await scrollUp(page, up);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await page.clock.runFor(500);
}
/** Changes the messages, as a server would. The next picture shows that, and then the clock stands still again. */
async function change(
  page: Page,
  from: number,
  gone: number,
  ...fresh: readonly Message[]
): Promise<void> {
  await page.evaluate(
    ([at, count, news]) => {
      const { set } = window as unknown as Talk;
      set(({ messages: all }: State) => {
        const next = [...all];
        next.splice(at < 0 ? all.length + at + 1 : at, count, ...news);
        return { messages: next };
      });
    },
    [from, gone, fresh] as const,
  );
  await page.clock.runFor(FRAME);
}
const older = (page: Page): Promise<void> =>
  change(
    page,
    0,
    0,
    ...Array.from(
      { length: 20 },
      (_, k): Message => ({ id: k - 1000, who: "Ada", says: `Older ${k}` }),
    ),
  );

interface Place {
  /** Where one sees it, and where it goes, both from the upper edge of the list. */
  readonly y: number;
  readonly goal: number;
  readonly high: number;
}
/** The places of all messages that one sees, by how they begin. */
const placesIn = (page: Page): Promise<Readonly<Record<string, Place>>> =>
  messages(page).evaluate((view) => {
    const { top, bottom } = view.getBoundingClientRect();
    const all = [...view.querySelectorAll<HTMLElement>(".r")].flatMap((around) => {
      const room = around.getBoundingClientRect();
      // The gap after a row belongs to its room, and nobody sees anything of the row there.
      const row = around.firstElementChild?.getBoundingClientRect() ?? room;
      const isSeen = row.bottom > top + 1 && row.top < bottom - 1;
      const [y, goal, high] = [row.top - top, room.top - top, room.height];
      const words = [...around.querySelectorAll("p,span")].map(({ textContent }) => textContent);
      // The last line says whether the server has it.
      return isSeen ? [[(words.at(-2) ?? "").slice(0, 12), { y, goal, high }] as const] : [];
    });
    return Object.fromEntries(all);
  });
const ysOf = (places: Readonly<Record<string, Place>>): Readonly<Record<string, number>> =>
  Object.fromEntries(Object.entries(places).map(([says, { y }]) => [says, Math.round(y)]));
/** How far each of them is from where it goes. */
const leftOf = (places: Readonly<Record<string, Place>>): readonly number[] => [
  ...new Set(Object.values(places).map(({ y, goal }) => Math.round(y - goal))),
];

test("older messages come in above, and nothing glides", async ({ page }) => {
  await open(page);
  for (const up of [0, 1234, 100_000]) {
    await messages(page).evaluate((view, top) => {
      view.scrollTop = -top;
    }, up);
    await page.clock.runFor(500);
    const before = ysOf(await placesIn(page));
    expect(Object.keys(before).length).toBeGreaterThan(5);
    await older(page);
    for (const time of [0, FRAME, 100, 200]) {
      await page.clock.runFor(time);
      const now = await placesIn(page);
      expect(ysOf(now)).toMatchObject(before);
      expect(leftOf(now)).toEqual([0]);
    }
    await change(page, 0, 20);
    await page.clock.runFor(500);
  }
});

const without = (
  places: Readonly<Record<string, Place>>,
  says: string,
): Readonly<Record<string, Place>> =>
  Object.fromEntries(Object.entries(places).filter(([name]) => name !== says));

test("a new one comes in at the end, and all others glide up by its height", async ({
  page,
}, info) => {
  await open(page);
  const before = await placesIn(page);
  // All but its edge: around that, one sees the new one behind it.
  const top = (await messages(page).boundingBox())?.y ?? 0;
  const lookAt = ({ y, high }: Place): Promise<Buffer> =>
    photoOf(page, { clip: { x: 36, y: top + y + 10, width: 300, height: high - 32 } });
  const [, says = ""] = Object.keys(before).slice(-3);
  const looks = await lookAt(before[says] as Place);
  await change(page, -1, 0, { id: 2000, who: "Ada", says: `New one. ${WORDS}` });
  const start = await placesIn(page);
  const { goal = 0, y, high = 0 } = start["New one. It "] ?? {};
  // The first picture still shows everybody where one saw them. Only the new one is at its place, and one sees nothing of it.
  expect(ysOf(without(start, "New one. It "))).toEqual(ysOf(before));
  expect(y).toBe(goal);
  expect(high).toBeGreaterThan(80);
  for (let time = 0; time <= TAKES; time += FRAME) {
    const others = without(await placesIn(page), "New one. It ");
    const [left = Number.NaN, ...more] = leftOf(others);
    // All of them together, so none lies over another. And they go as far as the new one is high.
    expect(more).toEqual([]);
    expect(Math.abs(left - high * (1 - ease(time / TAKES))), `after ${time}`).toBeLessThan(1);
    if (time === 7 * FRAME) {
      // In the picture they look as they did.
      await expectSame(page, info, { html: looks, engine: await lookAt(others[says] as Place) });
    }
    await page.clock.runFor(FRAME);
  }
  await expectNone(page);
});
/** Nothing is on its way any more, and the page asks for no more pictures. */
async function expectNone(page: Page): Promise<void> {
  expect(leftOf(await placesIn(page))).toEqual([0]);
  await expect(page.locator('[style*="translate"]')).toHaveCount(0);
}
/** Writes something, and sends it. */
async function send(page: Page, says: string): Promise<void> {
  await draft(page).fill(says);
  await page.clock.runFor(500);
  await page.keyboard.press("Enter");
}

/** The page of a chat from its upper edge down to the line below this message. */
async function lookAbove(page: Page, says: string): Promise<() => Promise<Buffer>> {
  const { y: top = 0 } = (await messages(page).boundingBox()) ?? {};
  const words = await messages(page).getByText(says).boundingBox();
  const height = (words?.y ?? 0) + (words?.height ?? 0) - top;
  return () => photoOf(page, { clip: { x: 0, y: top, width: 390, height: Math.floor(height) } });
}
/** Whether it still waits for the server, by the line below it. */
const isComing = (page: Page): Promise<boolean> => messages(page).getByText("Sending…").isVisible();

test("the server has what somebody has sent, and one sees only its last line change", async ({
  page,
}) => {
  await open(page);
  await send(page, "I bring the lamps");
  await page.clock.runFor(ANSWERS - 5 * FRAME);
  await expectNone(page);
  const [before, look] = [await placesIn(page), await lookAbove(page, "I bring the lamps")];
  const looks = await look();
  const waits: boolean[] = [];
  for (let time = 0; time < TAKES + 10 * FRAME; time += FRAME) {
    waits.push(await isComing(page));
    expect(await placesIn(page), `after ${time}`).toEqual(before);
    expect((await look()).equals(looks), `the picture after ${time}`).toBe(true);
    await page.clock.runFor(FRAME);
  }
  expect([waits[0], waits.at(-1)]).toEqual([true, false]);
  await expectNone(page);
});

test("the answer comes while all others still glide, and each picture is the one without it", async ({
  page,
}) => {
  await open(page);
  /** What one sees in each picture after somebody has sent something, when the server has it after so many of them. */
  const film = async (answers: number): Promise<readonly (readonly [Buffer, object])[]> => {
    // Each time, everything is as it was the first time.
    await page.evaluate(() => {
      const talk = window as unknown as Talk & { start?: State };
      talk.set((now: State) => (talk.start ??= now));
    });
    await page.clock.runFor(1000);
    await send(page, "I bring the lamps");
    const look = await lookAbove(page, "I bring the lamps");
    const all: (readonly [Buffer, object])[] = [];
    for (let k = 0; k <= TAKES / FRAME; k++) {
      if (k === answers) {
        await page.evaluate(() =>
          (window as unknown as Talk).set(({ messages: now, coming }: State) => ({
            messages: [...now, ...coming],
            coming: [],
          })),
        );
      }
      await page.clock.runFor(FRAME);
      expect(await isComing(page)).toBe(k < answers);
      all.push([await look(), await placesIn(page)]);
    }
    return all;
  };
  const alone = await film(Number.POSITIVE_INFINITY);
  expect(new Set(alone.map(([look]) => look.toString("base64"))).size).toBeGreaterThan(10);
  for (const answers of [1, 6]) {
    for (const [k, [look, places]] of (await film(answers)).entries()) {
      const [lookAlone, placesAlone] = alone[k] ?? [];
      expect(places, `picture ${k}, with an answer after ${answers}`).toEqual(placesAlone);
      expect(look.equals(lookAlone as Buffer), `picture ${k}`).toBe(true);
    }
  }
});

test("somebody sends one from far up, and is at the end at once, where only that one comes in", async ({
  page,
}) => {
  await open(page, 2000);
  await send(page, "I bring the lamps");
  const start = await placesIn(page);
  expect(Object.keys(start).at(-1)).toBe("I bring the ");
  expect(Object.keys(start).length).toBeGreaterThan(5);
  // 2,000 pixels fly by for nobody.
  await expectNone(page);
  const { y = 0, high = 0 } = start["I bring the "] ?? {};
  const top = (await messages(page).boundingBox())?.y ?? 0;
  const look = (from: number, height: number): Promise<Buffer> =>
    photoOf(page, { clip: { x: 0, y: top + from, width: 390, height } });
  await page.clock.runFor(FRAME);
  const [others, fresh] = [await look(0, Math.floor(y)), await look(y, high)];
  await page.clock.runFor(TAKES + 50);
  expect(ysOf(await placesIn(page))).toEqual(ysOf(start));
  // The others have been there since the first picture, and one's own message has come in since then.
  expect((await look(0, Math.floor(y))).equals(others)).toBe(true);
  expect((await look(y, high)).equals(fresh)).toBe(false);
});

/** The field has so many pixels more with each line. */
const LINE = 22;
test("somebody types new lines while others glide, and those go on from where one sees them", async ({
  page,
}, info) => {
  await open(page);
  const others = async (): Promise<Readonly<Record<string, Place>>> =>
    without(await placesIn(page), "New one. It ");
  const [, says = ""] = Object.keys(await placesIn(page)).slice(-3);
  const top = (await messages(page).boundingBox())?.y ?? 0;
  const lookAt = ({ y, high }: Place): Promise<Buffer> =>
    photoOf(page, { clip: { x: 36, y: top + y + 10, width: 300, height: high - 32 } });
  const looks = await lookAt((await others())[says] as Place);
  await draft(page).focus();
  await change(page, -1, 0, { id: 2000, who: "Ada", says: `New one. ${WORDS}` });
  const { high = 0 } = (await placesIn(page))["New one. It "] ?? {};
  let time = 0;
  for (const [key, by] of [
    ["Shift+Enter", -LINE],
    ["Shift+Enter", -LINE],
    ["Backspace", LINE],
    ["Shift+Enter", -LINE],
  ] as const) {
    const before = (await others())[says]?.y ?? 0;
    await page.keyboard.press(key);
    // They go along with the edge of the field at once, and what is left of their way is as long as it was.
    expect((await others())[says]?.y).toBe(before + by);
    for (let step = 0; step < 3; step++) {
      time += FRAME;
      await page.clock.runFor(FRAME);
      const now = await others();
      const [left = Number.NaN, ...more] = leftOf(now);
      expect(more).toEqual([]);
      expect(Math.abs(left - high * (1 - ease(time / TAKES))), `after ${time}`).toBeLessThan(1);
      await expectSame(page, info, { html: looks, engine: await lookAt(now[says] as Place) });
    }
  }
  await page.clock.runFor(TAKES);
  await expectNone(page);
});

test("somebody sends three lines, and the others glide up from where one saw them", async ({
  page,
}) => {
  await open(page);
  await draft(page).fill("I bring\nthe lamps\nand cake");
  await page.clock.runFor(500);
  const before = ysOf(await placesIn(page));
  await page.keyboard.press("Enter");
  // The field has one line again, and by that alone all of them would be further down.
  expect((await draft(page).boundingBox())?.height).toBe(LINE * 2);
  const start = await placesIn(page);
  const { y, goal, high = 0 } = start["I bring\nthe "] ?? {};
  const others = without(start, "I bring\nthe ");
  expect(y).toBe(goal);
  expect(ysOf(others)).toMatchObject(before);
  const [far = 0, ...more] = leftOf(others);
  expect(more).toEqual([]);
  expect(far).toBe(high - LINE * 2);
  await page.clock.runFor(FRAME);
  for (let time = 0; time <= TAKES; time += FRAME * 3) {
    const [left = Number.NaN, ...rest] = leftOf(without(await placesIn(page), "I bring\nthe "));
    expect(rest).toEqual([]);
    expect(Math.abs(left - far * (1 - ease(time / TAKES))), `after ${time}`).toBeLessThan(1);
    await page.clock.runFor(FRAME * 3);
  }
  await expectNone(page);
});

test("from only a bit further up, all of them glide to the end together", async ({ page }) => {
  await open(page, 150);
  const before = ysOf(await placesIn(page));
  await send(page, "I bring the lamps");
  expect(ysOf(await placesIn(page))).toMatchObject(before);
  for (let time = 0; time < TAKES; time += 40) {
    await page.clock.runFor(40);
    const others = without(await placesIn(page), "I bring the ");
    // Also those that come from below the edge. Without that, they would stand below the ones that still go.
    expect(leftOf(others).length).toBe(1);
  }
  await page.clock.runFor(100);
  await expectNone(page);
});

test("whoever has scrolled up stays there, whatever else happens while some still glide", async ({
  page,
}) => {
  await open(page, 1000);
  const goalsOf = (places: Readonly<Record<string, Place>>): Readonly<Record<string, number>> =>
    Object.fromEntries(Object.entries(places).map(([says, { goal }]) => [says, Math.round(goal)]));
  /** One in the middle of what one sees goes, and others come into its place. Says where all of them go. */
  const oneGoes = async (): Promise<Readonly<Record<string, number>>> => {
    const seen = Object.keys(await placesIn(page));
    const says = seen[Math.floor(seen.length / 2)] ?? "";
    const number = await messages(page)
      .locator(".r")
      .evaluateAll((all, words) => all.findIndex((one) => one.textContent?.includes(words)), says);
    await change(page, number, 1);
    // By then, the page has looked at what one sees. And they're still on their way.
    await page.clock.runFor(150);
    const places = await placesIn(page);
    expect(leftOf(places).length).toBeGreaterThan(1);
    return goalsOf(places);
  };
  const goals = await oneGoes();
  await change(page, -1, 0, { id: 2000, who: "Ada", says: `New one. ${WORDS}` });
  expect(goalsOf(await placesIn(page))).toMatchObject(goals);
  /** A browser only says so with its next picture of the screen, and the clock that stands still here doesn't hold that up. */
  const getsDark = async (): Promise<void> => {
    const isDark = page.evaluate(
      () =>
        new Promise<void>((then) => {
          const night = matchMedia("(prefers-color-scheme: dark)");
          night.addEventListener("change", () => then(), { once: true });
        }),
    );
    await page.emulateMedia({ colorScheme: "dark" });
    await isDark;
  };
  // The same when it gets dark, or when the page puts on another look.
  for (const does of [
    getsDark,
    () => page.evaluate((skin) => (window as unknown as Talk).playing.wear(skin), bones),
  ]) {
    const before = await oneGoes();
    await does();
    await page.clock.runFor(FRAME);
    expect(goalsOf(await placesIn(page))).toMatchObject(before);
  }
  // And when the keyboard of a phone comes up.
  const later = await oneGoes();
  await page.setViewportSize({ width: 390, height: 700 });
  // A browser says so with its next picture, and draws that only after everybody has done what they do.
  await expect
    .poll(async () => {
      const now = Object.entries(goalsOf(await placesIn(page)));
      return now.length > 4 && now.every(([one, y]) => later[one] === y);
    })
    .toBe(true);
  expect((await messages(page).boundingBox())?.height).toBeLessThan(620);
  await page.clock.runFor(500);
  await expectNone(page);
});

/** Rows are so slow in this one that they're still on their way after 20 pictures, also where each of those takes a second. */
const SLOW: Skin = { ...bones, many: { ...bones.many, moves: 30_000 } };
for (const up of [0, 300, 1234]) {
  test(`somebody pulls the edge of the window while some still glide, ${up} pixels from the end`, async ({
    page,
  }) => {
    await openTalk(page);
    await rewrite(page, SAYS);
    await page.evaluate((skin) => (window as unknown as Talk).playing.wear(skin), SLOW);
    await scrollUp(page, up);
    const seen = (await seenIn(page)).map(({ at }) => at);
    const gone = seen[Math.floor(seen.length / 2)];
    const slots = seen
      .filter((at) => at !== gone)
      .map((at) => messages(page).locator(".r").nth(at));
    const all = [messages(page), ...slots.flatMap((slot) => [slot, slot.locator("> *")])];
    const pictures = await inPictures(page, all, async () => {
      // The first picture still shows where everybody was.
      await drawn(page);
      await page.evaluate(
        (at) =>
          (window as unknown as Talk).set(({ messages: now }) => ({
            messages: now.filter((_, k) => k !== at),
          })),
        gone,
      );
      // With each of the next pictures, there is another size.
      await roomIs(page, PULLED);
    });
    // Whoever is at the end stays there. From further up, one keeps what one sees.
    const places = pictures.map(([view, ...others]) =>
      others.map(({ top }) => top - ((up === 0 ? view?.bottom : view?.top) ?? 0)),
    );
    let onWay = 0;
    for (const k of slots.keys()) {
      const goals = places.map((one) => Math.round(one[k * 2] ?? 0));
      const [before = 0, after = 0] = [goals[0], goals.at(-1)];
      const changed = goals.indexOf(after);
      // Where it belongs has only changed with the messages, and never with the window.
      expect(goals, `${k}`).toEqual(goals.map((_, at) => (at < changed ? before : after)));
      const ways = places.map((one) => Math.abs((one[k * 2 + 1] ?? 0) - after));
      const long = Math.abs(before - after);
      const steps = ways.slice(1).map((left, at) => (ways[at] ?? 0) - left);
      // It goes there from where one saw it, and never back again or all at once.
      expect(Math.abs((ways[0] ?? 0) - long)).toBeLessThan(1);
      expect(Math.min(...steps)).toBeGreaterThan(-1);
      expect(Math.max(...steps)).toBeLessThan(Math.max(1, long / 2));
      onWay = Math.max(onWay, ways.slice(changed).filter((left) => left > 1).length);
    }
    expect(onWay).toBeGreaterThan(9);
  });
}
