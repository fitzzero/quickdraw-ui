// The page of a chat: it opens at its newest message, and nobody who reads there gets pushed.
import { expect, type Page, test } from "playwright/test";
import { bones } from "#skin/bones";
import { write as writePage } from "#twin/write";
import { talkWith } from "../demo/talk/screen";
import { expectSame, photoOf } from "./pictures";
import {
  always,
  button,
  draft,
  drawn,
  expectEnd,
  fromEnd,
  inPictures,
  keeps,
  messages,
  type Message,
  openTalk,
  PULLED,
  rewrite,
  roomIs,
  SAYS,
  scrollUp,
  seenIn,
  type Talk,
  write,
} from "./talk";
import { quiet } from "./waits";

/** So many messages go at the end, these come there, and these wait for the server. */
type Setting = readonly [gone: number, fresh: readonly Message[], coming: readonly Message[]];
const LONG =
  "Somebody has so much to tell that it takes four lines on a phone, or even five of them when the letters are large, and it goes on and on until here.";

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  page.on("console", (message) => expect.soft(message.text()).not.toMatch(/^Talk/));
});

always("it opens at its newest message, and what comes in there stays in sight", async (page) => {
  await expectEnd(page);
  for (const says of ["One more", LONG, "And another one"]) {
    await write(page, says);
    await expectEnd(page, says);
  }
});

always(
  "a few messages begin at the top",
  async (page) => {
    const [first] = await seenIn(page);
    const { y = 0 } = (await messages(page).boundingBox()) ?? {};
    expect(first?.at).toBe(0);
    // Above it, there is only the button for older ones.
    expect((first?.clip.y ?? 0) - y).toBeLessThan(80);
    await write(page, "One more");
    expect((await seenIn(page))[0]?.clip.y).toBe(first?.clip.y);
  },
  { count: 2 },
);

always("whoever has scrolled up stays there, to the pixel", async (page) => {
  await scrollUp(page, 1234);
  await keeps(page, () => write(page, "One more"));
  await keeps(page, () => write(page, LONG));
  await scrollUp(page, 30);
  await keeps(page, () => write(page, "Hello"));
  expect(await fromEnd(page)).toBeGreaterThan(30);
});

always("almost at the end is at the end, unless a hand scrolls right then", async (page) => {
  for (const by of [6, 24]) {
    await scrollUp(page, by);
    await write(page, `From ${by}`);
    await expectEnd(page, `From ${by}`);
  }
  // Nothing has come in below, so nobody moves.
  await scrollUp(page, 6);
  await draft(page).fill("Hello");
  await drawn(page);
  expect(await fromEnd(page)).toBeCloseTo(6, 0);
  await page.evaluate(async () => {
    const { set } = window as unknown as Talk;
    const view = document.querySelector('[aria-label="Messages"]') as HTMLElement;
    // A hand has just begun to go up.
    for (const top of [-8, -12, -16]) {
      view.scrollTop = top;
      await new Promise((then) => {
        requestAnimationFrame(() => setTimeout(then));
      });
    }
    // However long a busy machine takes until its next picture, it's still this moment.
    const now = performance.now();
    performance.now = () => now;
    set(({ messages: all }) => ({ messages: [...all, { id: 999, who: "Ben", says: "Hi" }] }));
  });
  await drawn(page);
  expect(await fromEnd(page)).toBeGreaterThan(30);
});

always("almost at the end, one sees all of an answer that is still being written", async (page) => {
  for (const says of [LONG.slice(0, 70), LONG]) {
    await scrollUp(page, 16);
    await rewrite(page, { 60: says });
    await expectEnd(page, says);
  }
});

always("almost at the end, only what is new there moves anybody", async (page) => {
  const change = async (to: Setting): Promise<void> => {
    await page.evaluate(
      ([gone, fresh, coming]) =>
        (window as unknown as Talk).set(({ messages: all }) => ({
          messages: [...all.slice(0, all.length - gone), ...fresh],
          coming,
        })),
      to,
    );
    await drawn(page);
  };
  // Ben is typing, and then there is his message in the place of that, as high as the dots were.
  await change([0, [{ id: 900, who: "Ben", says: "…" }], []]);
  await scrollUp(page, 16);
  await change([1, [{ id: 901, who: "Ben", says: "Hello" }], []]);
  await expectEnd(page, "Hello");
  // The server has one's own message now. So it stands in another list, and it's still the same one.
  const own = { id: 902, says: "Hi Ben" };
  await change([0, [], [own]]);
  await scrollUp(page, 16);
  await change([0, [own], []]);
  expect(await fromEnd(page)).toBeCloseTo(16, 0);
});

always("almost at the end, the last message stays in sight with less room", async (page) => {
  const stays = async (when: string): Promise<void> => {
    await drawn(page);
    expect(await fromEnd(page), when).toBeCloseTo(6, 0);
  };
  await scrollUp(page, 6);
  // The keyboard of a phone comes up, and goes again.
  for (const high of [500, 844]) {
    await page.setViewportSize({ width: 390, height: high });
    await stays(`with a height of ${high}`);
  }
  // The field below the list gets higher with each line.
  await draft(page).click();
  for (const line of ["One", "Two", "Three"]) {
    await page.keyboard.type(line);
    await page.keyboard.press("Shift+Enter");
    await stays(`after "${line}"`);
  }
});

always("older ones come in above, and nothing moves, also at the very top", async (page) => {
  await scrollUp(page, 1234);
  const older = (): Promise<void> =>
    page.evaluate(() =>
      (window as unknown as Talk).set(({ messages: all }) => ({
        messages: [
          ...[1, 2, 3].map((k) => ({
            id: (all[0]?.id ?? 0) - 4 + k,
            who: "Ella",
            says: `Older ${k}`,
          })),
          ...all,
        ],
      })),
    );
  await keeps(page, older);
  await scrollUp(page, 100_000);
  await keeps(page, older, 0);
  // Somebody presses the button for that, and there it's the same.
  await scrollUp(page, 100_000);
  await keeps(page, () => button(page, "Older messages").click(), 0);
  await scrollUp(page, 0);
  await older();
  await expectEnd(page);
});

always("a message that gets higher or lower pushes nobody", async (page) => {
  await rewrite(page, { 60: LONG });
  await expectEnd(page, LONG);
  await rewrite(page, { 60: "Short", 59: LONG });
  await expectEnd(page, "Short");
  await scrollUp(page, 1500);
  const [first] = await seenIn(page);
  const at = (first?.at ?? 0) + 1;
  // Below what one sees, above it, and what one sees itself. All that stands below that one stays.
  await keeps(page, () => rewrite(page, { 60: LONG }));
  await keeps(page, () => rewrite(page, { 1: LONG, 2: LONG }));
  await keeps(page, () => rewrite(page, { [at]: LONG }), 2);
});

always("what one sends comes into sight, wherever one was", async (page) => {
  await scrollUp(page, 2000);
  // Whoever writes an answer to an old message still sees that one.
  await keeps(page, () => draft(page).fill("I bring the lamps"));
  await page.keyboard.press("Enter");
  await expectEnd(page, "I bring the lamps");
  await scrollUp(page, 2000);
  await draft(page).fill("And some cake");
  await button(page, "Send").click();
  await expectEnd(page, "And some cake");
  // From then on, one is at the end. As long as it waits for the server, it even stands below what others write.
  await expect(messages(page).getByText("Sending…")).toHaveCount(0);
  await expectEnd(page, "And some cake");
  await write(page, "Thank you!");
  await expectEnd(page, "Thank you!");
});

test("when Safari can't scroll the last pixel, one is at the end all the same", async ({
  page,
}) => {
  await openTalk(page, { isPlain: true });
  // Neither the list nor what is in it is as high as a whole number of pixels.
  await page.addStyleTag({
    content: "#app{height:843.75px!important}.v .r:last-child{padding-bottom:.44px}",
  });
  for (const says of ["One more", LONG, "And another one"]) {
    await write(page, says);
    expect((await seenIn(page)).at(-1)?.says).toContain(says);
    expect(Math.abs(await fromEnd(page))).toBeLessThan(1.01);
  }
});

const resize = (page: Page, width: number, height: number): Promise<void> =>
  page.setViewportSize({ width, height });
always("the room gets another size, as when the keyboard of a phone comes up", async (page) => {
  await resize(page, 390, 500);
  await expectEnd(page);
  await resize(page, 390, 900);
  await expectEnd(page);
  await resize(page, 700, 500);
  await expectEnd(page);
  await resize(page, 390, 844);
  await expectEnd(page);
  await scrollUp(page, 1234);
  await keeps(page, () => resize(page, 390, 500), 0);
  await keeps(page, () => resize(page, 390, 844), 0);
  await drawn(page);
});

/** How high above the end one has scrolled: a bit, far, and up to the very first messages. */
const HIGH = [300, 1234, 100_000];
always("somebody pulls the edge of the window, with another size in each picture", async (page) => {
  for (const high of HIGH) {
    await scrollUp(page, high);
    await keeps(page, () => roomIs(page, PULLED), 0);
  }
  await scrollUp(page, 0);
  // Whoever is at the end stays there, in each of them.
  const both = [messages(page).locator(".r").last(), messages(page)];
  const pictures = await inPictures(page, both, () => roomIs(page, PULLED));
  const below = pictures.map(([last, view]) =>
    Math.round((view?.bottom ?? 0) - (last?.bottom ?? 0)),
  );
  expect(new Set(below).size, below.join()).toBe(1);
  expect(new Set(pictures.map(([, view]) => view?.bottom)).size).toBeGreaterThan(8);
});
test("the same on a machine that is six times as slow", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test do that");
  await openTalk(page);
  await scrollUp(page, 1234);
  const slow = await page.context().newCDPSession(page);
  await slow.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await keeps(page, () => roomIs(page, PULLED), 0);
  await keeps(page, () => roomIs(page, [500, 844], 100), 0);
  // Now the window itself, as quickly as a test can do that.
  const pull = async (): Promise<void> => {
    for (const high of PULLED) {
      await resize(page, 390, high);
    }
  };
  await keeps(page, pull, 0);
});
always("in a lower window, one holds on to a message that is still in sight", async (page) => {
  await rewrite(page, Object.fromEntries(Array.from({ length: 60 }, (_, k) => [k + 1, LONG])));
  await scrollUp(page, 1234);
  await page.evaluate(async () => {
    const room = document.getElementById("app");
    room?.style.setProperty("height", "444px", "important");
    await new Promise(requestAnimationFrame);
  });
  await drawn(page, 1);
  // The last one that begins above the lower edge. Narrower lines need more room, and all others move for that.
  const at = await messages(page).evaluate((view) => {
    const { bottom } = view.getBoundingClientRect();
    const rows = [...view.querySelectorAll(".r")];
    return rows.filter((row) => row.getBoundingClientRect().top < bottom).length - 1;
  });
  const pictures = await inPictures(page, [messages(page).locator(".r").nth(at)], () =>
    page.evaluate(async () => {
      const room = document.getElementById("app");
      for (let k = 1; k <= 20; k++) {
        await new Promise(requestAnimationFrame);
        room?.style.setProperty("width", `${390 - k * 7}px`, "important");
      }
    }),
  );
  const tops = pictures.map(([one]) => Math.round(one?.top ?? 0));
  expect(new Set(tops).size, tops.join()).toBe(1);
});
always("another size comes right when everything is at rest again", async (page) => {
  await scrollUp(page, 1234);
  for (let after = 80; after <= 130; after += 5) {
    await keeps(page, () => roomIs(page, [500, 844], after), 0);
  }
});

/**
 * Presses the button for older messages. The code of the app adds something more after that: at once, after a promise or
 * two, or once a server has said something, however soon that is.
 */
const afterPress = (
  page: Page,
  says: string,
  when: "at once" | "soon" | "next" | "later",
): Promise<void> =>
  page.evaluate(
    ([words, then]) => {
      const wait = (go: () => void): void => {
        if (then === "soon") {
          Promise.resolve().then(go, go);
        } else if (then === "later") {
          setTimeout(go, 60);
        } else {
          // No timer is as quick as this one.
          const { port1, port2 } = new MessageChannel();
          port1.addEventListener("message", go);
          port1.start();
          port2.postMessage("");
        }
      };
      const heard = async (): Promise<void> => {
        if (then !== "at once") {
          await new Promise<void>(wait);
        }
        (window as unknown as Talk).set(({ messages: all }) => ({
          messages: [...all, { id: (all.at(-1)?.id ?? 0) + 1, says: words }],
        }));
      };
      window.addEventListener("click", () => void heard(), { once: true });
      const all = [...document.querySelectorAll("button")];
      all.find((one) => one.textContent === "Older messages")?.click();
    },
    [says, when] as const,
  );
always("what comes with one's own press is one's own, and nothing else is", async (page) => {
  for (const when of ["at once", "soon"] as const) {
    await scrollUp(page, 100_000);
    await afterPress(page, `It comes ${when}`, when);
    await expectEnd(page, `It comes ${when}`);
  }
  for (const when of ["next", "later"] as const) {
    await scrollUp(page, 1000);
    await keeps(page, async () => {
      await afterPress(page, `It comes ${when}`, when);
      await expect(messages(page).locator(".r").last()).toContainText(`It comes ${when}`);
    });
  }
  // Somebody else was quicker, and the page didn't show that yet.
  await keeps(page, () =>
    page.evaluate(() => {
      (window as unknown as Talk).set(({ messages: all }) => ({
        messages: [...all, { id: (all.at(-1)?.id ?? 0) + 1, who: "Ben", says: "Me first" }],
      }));
      document.querySelector("button")?.click();
    }),
  );
});

test("it's at the end before any script runs", async ({ page }) => {
  const talk = talkWith(60);
  const { messages: all, ...others } = talk.start();
  const said = all.map((one): Message => ({ ...one, says: SAYS[one.id] ?? "" }));
  const { head, body } = writePage(
    talk.show({ ...others, messages: said }, () => undefined),
    bones,
  );
  await page.route("**/talk/index.html*", async (route) => {
    const response = await route.fetch();
    const html = (await response.text())
      .replace("</head>", `${head}</head>`)
      .replace('<div id="app"></div>', `<div id="app" class="qd">${body}</div>`);
    await route.fulfill({ response, body: html });
  });
  await page.route("**/main.js", (route) => route.abort());
  await page.goto("/talk/index.html?every=0&count=60&plain");
  await expect(messages(page).locator(".r")).toHaveCount(24);
  await expectEnd(page);
  const html = await photoOf(page);
  // Then the page takes it over, and nothing moves.
  await page.unroute("**/main.js");
  await page.goto("/talk/index.html?every=0&count=60");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(messages(page).locator(".r")).toHaveCount(60);
  await rewrite(page, SAYS);
  // The script begins with other words than the build has written. So now all rows get another height, and glide there.
  await quiet(page);
  await expectEnd(page);
  await expectSame(page, test.info(), { html, engine: await photoOf(page) });
});
