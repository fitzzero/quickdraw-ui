// The page of a chat: it opens at its newest message, and nobody who reads there gets pushed.
import { expect, type Page, test } from "playwright/test";
import { bones } from "#skin/bones";
import { write as writePage } from "#twin/write";
import { talkWith } from "../demo/talk/screen";
import { expectSame } from "./pictures";
import {
  always,
  button,
  draft,
  drawn,
  expectEnd,
  fromEnd,
  keeps,
  messages,
  type Message,
  openTalk,
  rewrite,
  SAYS,
  scrollUp,
  seenIn,
  type Talk,
  write,
} from "./talk";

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
  await scrollUp(page, 7);
  await keeps(page, () => write(page, "Hello"));
  expect(await fromEnd(page)).toBeGreaterThan(7);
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
  // From then on, one is at the end.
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
      await page.waitForTimeout(150);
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
  const html = await page.screenshot();
  // Then the page takes it over, and nothing moves.
  await page.unroute("**/main.js");
  await page.goto("/talk/index.html?every=0&count=60");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(messages(page).locator(".r")).toHaveCount(60);
  await rewrite(page, SAYS);
  await expectEnd(page);
  await expectSame(page, test.info(), { html, engine: await page.screenshot() });
});
