// A form says what each field is for, and what is wrong with it. Whoever can't see it hears the same, a press on a label is one on
// its field, and nobody ever sees a password. An app only says what is wrong.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import type { State } from "../demo/join/screen";
import { openTrees, place } from "./aloud";
import { costs, countIn, NOTHING, PICTURE, rests } from "./counts";
import { colorsAt, photoOf } from "./pictures";
import { runApp } from "./run-app";
import { focus, PATIENT, quiet } from "./waits";

type Hatch = Window & { readonly set: Setter<State> };
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Hatch).set(() => to), change);

test.use({ viewport: { width: 390, height: 1100 } });

/** The form of the lab. `said` gets all that the page writes into the console, where `watch` says what is wrong with it. */
async function open(page: Page, asked = ""): Promise<readonly string[]> {
  const said: string[] = [];
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  page.on("console", (message) => said.push(message.text()));
  await page.goto(`/join/index.html${asked}`);
  await expect(page.locator("#app h1")).toBeVisible();
  if (!asked.includes("plain")) {
    await expect(page.locator("#app canvas")).toBeVisible();
  }
  return said;
}
const textbox = (page: Page, name: string): Locator =>
  page.getByRole("textbox", { name, exact: true });
/** A password is no text box for a browser. */
const password = (page: Page): Locator => page.getByLabel("Password", { exact: true });
const join = (page: Page): Locator => page.getByRole("button", { name: "Join", exact: true });
/** Everything that is wrong right now: each field by its label, and all that one reads and hears about it. */
const wrongNow = (page: Page): Promise<readonly string[]> =>
  page.locator("#app [aria-invalid=true]").evaluateAll((all) =>
    (all as HTMLInputElement[]).map((one) => {
      const ids = one.getAttribute("aria-describedby")?.split(" ") ?? [];
      const texts = ids.map((id) => document.getElementById(id));
      const says = texts.map((text) => (text?.checkVisibility() ? text.textContent : "nothing"));
      return `${one.labels?.[0]?.textContent}: ${says.join(" ")}`;
    }),
  );

for (const asked of ["", "?plain"]) {
  const who = asked === "" ? "the engine draws" : "the browser draws";
  test(`each field is called like its label, and one hears its hint after that: ${who}`, async ({
    page,
  }) => {
    const said = await open(page, asked);
    for (const name of ["Your name", "E-mail address", "Street and number", "Postcode", "City"]) {
      await expect(textbox(page, name)).toBeVisible();
      await expect(textbox(page, name)).toHaveAccessibleDescription("");
    }
    await expect(password(page)).toHaveAccessibleName("Password");
    await expect(password(page)).toHaveAccessibleDescription("At least 8 letters or signs.");
    await expect(page.getByRole("switch")).toHaveAccessibleName("Tell me when a storm comes");
    // In a list, each row has labels of its own.
    await page.getByRole("button", { name: "One more" }).click();
    await expect(textbox(page, "Phone of Ben")).toBeVisible();
    await expect(textbox(page, "Phone of Cleo")).toBeVisible();
    // What is wrong comes after the hint.
    await join(page).click();
    await expect(textbox(page, "Your name")).toHaveAccessibleDescription("We need a name to call.");
    await expect(password(page)).toHaveAccessibleDescription(
      "At least 8 letters or signs. That's 8 too few.",
    );
    expect(said.filter((one) => one.includes("Join"))).toEqual([]);
  });
}

for (const isPlain of [false, true]) {
  const who = isPlain ? "the browser draws" : "the engine draws";
  test(`for Mail finds the page's repeated field when the part has the same name: ${who}`, async ({
    page,
  }) => {
    const said: string[] = [];
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    page.on("console", (message) => said.push(message.text()));
    await runApp(page, "fields-same-app.ts", [390, 420], isPlain);
    const [reply, work] = [textbox(page, "Reply address"), textbox(page, "Work address")];
    await expect(reply).toBeVisible();
    await expect(reply).toHaveAccessibleDescription("");
    await expect(work).toBeVisible();
    await expect(work).toHaveAccessibleDescription("Used for alerts.");
    await page.getByText("Work address", { exact: true }).click();
    await expect(work).toBeFocused();
    await expect(reply).not.toBeFocused();
    await page.evaluate(() =>
      (window as unknown as { app: { show: (mailWrong: boolean) => void } }).app.show(true),
    );
    await expect
      .poll(() => wrongNow(page))
      .toEqual(["Work address: Used for alerts. No post gets there."]);
    expect(said.filter((one) => one.includes("Join"))).toEqual([]);
  });
}

test("Chrome tells a screen reader the same", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chrome says what it tells a screen reader");
  await open(page);
  await join(page).click();
  const client = await page.context().newCDPSession(page);
  const { nodes } = await client.send("Accessibility.getFullAXTree");
  // They come in an order of their own.
  const said = nodes.flatMap(({ role, name, description, properties = [] }) => {
    const isWrong = properties.some((one) => one.name === "invalid" && one.value.value === "true");
    const says = [role, name, description].map((one) => String(one?.value ?? ""));
    return ["textbox", "switch"].includes(says[0] ?? "")
      ? [`${says.slice(1).filter(Boolean).join(": ")}${isWrong ? " (wrong)" : ""}`]
      : [];
  });
  expect([...said].sort()).toEqual([
    "City",
    "E-mail address: That's no address. (wrong)",
    "Password: At least 8 letters or signs. That's 8 too few. (wrong)",
    ...["Phone of Ben", "Postcode", "Street and number", "Tell me when a storm comes"],
    "Your name: We need a name to call. (wrong)",
  ]);
});

test("a press on a label goes into its field, and turns its switch", async ({ page }) => {
  await open(page);
  const [name, ben] = [textbox(page, "Your name"), textbox(page, "Phone of Ben")];
  await page.getByText("Your name", { exact: true }).click();
  await expect(name).toBeFocused();
  await page.keyboard.type("Ada");
  await expect(name).toHaveValue("Ada");
  // Whoever presses it once more hasn't left the field. So the cursor stays, and nobody says yet that something is missing.
  await name.fill("");
  await page.getByText("Your name", { exact: true }).click();
  await expect(name).toBeFocused();
  await quiet(page);
  expect(await wrongNow(page)).toEqual([]);
  await page.getByText("Phone of Ben", { exact: true }).click();
  await expect(ben).toBeFocused();
  expect(await wrongNow(page)).toEqual(["Your name: We need a name to call."]);
  // One press is one turn, although a browser presses the switch once more by itself.
  const storms = page.getByRole("switch");
  await expect(storms).toBeChecked();
  for (const isOn of [false, true]) {
    await page.getByText("Tell me when a storm comes", { exact: true }).click();
    await expect(storms).toBeChecked({ checked: isOn });
    await quiet(page);
    await expect(storms).toBeChecked({ checked: isOn });
  }
});

test("a press on a label works before any script has come", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ ...(baseURL && { baseURL }) });
  const page = await context.newPage();
  await open(page, "?plain");
  const html = await page.locator("#app").evaluate((root) => root.outerHTML);
  // The same HTML, with nobody who listens.
  await page.goto("/tried/index.html?empty");
  await page.setContent(`<!doctype html>${html}`);
  await page.getByText("Postcode", { exact: true }).click();
  await expect(textbox(page, "Postcode")).toBeFocused();
  await context.close();
});

test("what is wrong comes and goes for each field by itself, also in a row", async ({ page }) => {
  await open(page);
  expect(await wrongNow(page)).toEqual([]);
  await join(page).click();
  const [name, mail, secret] = [
    ...[
      "Your name: We need a name to call.",
      "E-mail address: That's no address.",
      "Password: At least 8 letters or signs. That's 8 too few.",
    ],
  ];
  await expect.poll(() => wrongNow(page)).toEqual([name, mail, secret]);
  await textbox(page, "Your name").fill("Ada Byron");
  await expect.poll(() => wrongNow(page)).toEqual([mail, secret]);
  // It says something else as soon as that's so.
  await password(page).fill("anchor");
  await expect
    .poll(() => wrongNow(page))
    .toEqual([mail, "Password: At least 8 letters or signs. That's 2 too few."]);
  await password(page).fill("anchorage");
  await textbox(page, "E-mail address").fill("ada@example.com");
  await expect.poll(() => wrongNow(page)).toEqual([]);
  await textbox(page, "Your name").fill("");
  await expect.poll(() => wrongNow(page)).toEqual([name]);
  await textbox(page, "Your name").fill("Ada");

  await page.getByRole("button", { name: "One more" }).click();
  await textbox(page, "Phone of Cleo").fill("next to Ben's");
  await expect.poll(() => wrongNow(page)).toEqual(["Phone of Cleo: Only numbers, please."]);
  await textbox(page, "Phone of Ben").fill("x");
  await textbox(page, "Phone of Cleo").fill("+49 40 123");
  await expect.poll(() => wrongNow(page)).toEqual(["Phone of Ben: Only numbers, please."]);
  // It goes along with its row.
  await page.getByRole("button", { name: "Remove Ben" }).click();
  await expect.poll(() => wrongNow(page)).toEqual([]);
});

test("a letter in a form costs nothing, and a mistake that comes or goes is one picture", async ({
  page,
}) => {
  await countIn(page);
  // With more motion, the rows of the crew glide to where a mistake above them pushes them.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/join/index.html");
  await expect(page.locator("canvas")).toBeVisible();
  await page.mouse.move(385, 5);
  await focus(textbox(page, "Your name"));
  await rests(page);
  await costs(page, () => page.keyboard.press("a"), NOTHING);
  await costs(page, () => page.keyboard.press("Backspace"), NOTHING);
  await costs(page, () => set(page, { tried: ["name"] }), PICTURE);
  // Code has said the same once more. The page looks at that, and draws nothing.
  await costs(page, () => set(page, { tried: ["name"] }), { ...NOTHING, frames: 1 });
  // It goes with the first letter, and one more letter changes nothing.
  await costs(page, () => page.keyboard.press("a"), PICTURE);
  await costs(page, () => page.keyboard.press("b"), NOTHING);
  // Three of them at once are one picture as well.
  await costs(page, () => set(page, { name: "", tried: ["name", "email", "password"] }), PICTURE);
  await costs(page, () => set(page, { tried: [] }), PICTURE);
});

// --- who hears it

/** From now on, all that comes into the place that a screen reader listens to is kept. */
async function listen(page: Page): Promise<() => Promise<readonly string[]>> {
  await place(page).evaluate((log) => {
    const all: string[] = [];
    Object.assign(window, { told: all });
    const watcher = new MutationObserver((changes) => {
      for (const { addedNodes } of changes) {
        all.push(...[...addedNodes].map(({ textContent }) => textContent ?? ""));
      }
    });
    watcher.observe(log, { childList: true });
  });
  return async () => {
    // It says what comes as soon as it has been quiet for so long.
    await page.clock.runFor(600);
    return page.evaluate(() => (window as unknown as { told: string[] }).told.splice(0));
  };
}
test("one hears what is wrong when it comes, once, and with the name of its field", async ({
  page,
}) => {
  await openTrees(page);
  await page.clock.install();
  await open(page, "?plain");
  await page.clock.pauseAt(Date.now() + 60_000);
  const heard = await listen(page);
  expect(await heard()).toEqual([]);
  await set(page, { tried: ["name"] });
  expect(await heard()).toEqual(["Your name, We need a name to call."]);
  // Something else on the page changes, and nothing about that is new.
  await set(page, { city: "Aarhus" });
  expect(await heard()).toEqual([]);
  await set(page, { name: "Ada" });
  expect(await heard()).toEqual([]);
  // In a row, it's the field of that one.
  await set(page, { crew: [{ id: 0, name: "Ben", phone: "none" }] });
  expect(await heard()).toEqual(["Phone of Ben, Only numbers, please."]);
  // Whoever is in the field knows which one it is.
  await password(page).focus();
  await page.keyboard.type("anchor");
  await set(page, { tried: ["password"] });
  expect(await heard()).toEqual(["That's 2 too few."]);
  await page.keyboard.type("s");
  expect(await heard()).toEqual(["That's 1 too few."]);
  // What was wrong already says nothing when a new row comes with it.
  await set(page, {
    crew: [0, 1].map((id) => ({ id, name: ["Ben", "Cleo"][id] ?? "", phone: "none" })),
  });
  expect(await heard()).toEqual([]);
  // Several at once are heard in their order.
  await set(page, { name: "", password: "", tried: [] });
  expect(await heard()).toEqual([]);
  await set(page, { tried: ["name", "email"] });
  expect(await heard()).toEqual([
    "Your name, We need a name to call.",
    "E-mail address, That's no address.",
  ]);
});

// --- a password

/** Letters that stand nowhere else on the page, so whoever draws one of them has it from there. */
const SECRET = "ЖЩЪЫЭЮЯФ";
/** From here on, a page keeps all words that anybody writes onto a canvas or measures there. */
async function watchLetters(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const all: string[] = [];
    Object.assign(window, { letters: all });
    for (const { prototype } of [
      ...[CanvasRenderingContext2D, OffscreenCanvasRenderingContext2D],
    ]) {
      for (const name of ["fillText", "strokeText", "measureText"] as const) {
        const own = prototype[name] as (...how: unknown[]) => unknown;
        Object.assign(prototype, {
          [name](...how: unknown[]) {
            all.push(String(how[0]));
            return own.apply(this, how);
          },
        });
      }
    }
  });
}
const lettersOf = (page: Page): Promise<string> =>
  page.evaluate(() => (window as unknown as { letters: string[] }).letters.splice(0).join("\n"));
const hasSecret = (text: string): boolean => [...SECRET].some((letter) => text.includes(letter));

test("a password is only in its field: not in the picture, in no message and in no HTML", async ({
  page,
}) => {
  await watchLetters(page);
  await openTrees(page);
  const said = await open(page);
  await password(page).fill(SECRET);
  await textbox(page, "City").focus();
  await quiet(page);
  await expect(password(page)).toHaveValue(SECRET);
  const html = (): Promise<string> => page.evaluate(() => document.documentElement.outerHTML);
  expect(hasSecret(await lettersOf(page))).toBe(false);
  expect(hasSecret(await html())).toBe(false);
  // A mistake that comes says nothing of it, and neither does what one hears.
  await page.evaluate(() => {
    const { set: to } = window as unknown as Hatch;
    to(() => ({ password: "ЖЩЪ", tried: ["password"] }));
  });
  await expect(page.getByText("That's 5 too few.")).toBeVisible();
  await quiet(page);
  await expect(place(page)).not.toBeEmpty(PATIENT);
  expect(hasSecret((await place(page).textContent()) ?? "")).toBe(false);
  expect(hasSecret(await lettersOf(page))).toBe(false);

  // Whoever wants to read it presses a button for that, and then it's a text like any other.
  await page.getByRole("button", { name: "Show password" }).click();
  await quiet(page);
  await expect(password(page)).toHaveAttribute("type", "text");
  expect(hasSecret(await lettersOf(page))).toBe(true);
  expect(hasSecret(await html())).toBe(false);
  await page.getByRole("button", { name: "Hide password" }).click();
  await quiet(page);
  await expect(password(page)).toHaveAttribute("type", "password");
  await lettersOf(page);
  await set(page, { password: "ЖЩЪЫ" });
  await quiet(page);
  expect(hasSecret(await lettersOf(page))).toBe(false);
  expect(hasSecret(said.join("\n"))).toBe(false);
});

/** How many dark things stand side by side in the middle of a field, as one sees them. */
async function countDots(page: Page, field: Locator): Promise<number> {
  const { x = 0, y = 0, width = 0, height = 0 } = (await field.boundingBox()) ?? {};
  // Without its edge.
  const clip = { x: x + 6, y: y + height / 2 - 1, width: width - 12, height: 2 };
  const png = (await photoOf(page, { clip })).toString("base64");
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const { width: wide, height: high } = image;
    const canvas = Object.assign(document.createElement("canvas"), { width: wide, height: high });
    const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
    pen.drawImage(image, 0, 0);
    const pixels = pen.getImageData(0, 0, wide, 1).data;
    const isDark = Array.from({ length: wide }, (_, k) => (pixels[k * 4] ?? 255) < 140);
    return isDark.filter((is, k) => is && !isDark[k - 1]).length;
  }, png);
}
test("one sees a dot for each letter of a password, whoever draws it", async ({ page }) => {
  await open(page);
  await page.mouse.move(385, 5);
  for (const words of ["", "a", "anchor", "iiii WWWW"]) {
    await set(page, { password: words });
    await quiet(page);
    await expect.poll(() => countDots(page, password(page)), words).toBe(words.length);
  }
});

// --- what a browser fills in

test("one sees at once what a browser has filled in, although it tells nobody", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chrome lets a test say that a field is filled in");
  await open(page);
  await quiet(page);
  const mail = textbox(page, "E-mail address");
  const clip = (await mail.boundingBox()) as {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  const seen = (): Promise<Buffer> => photoOf(page, { clip });
  const isEmpty = async (): Promise<boolean> => (await seen()).equals(empty);
  const empty = await seen();
  const client = await page.context().newCDPSession(page);
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  const { root } = await client.send("DOM.getDocument");
  const { nodeId } = await client.send("DOM.querySelector", {
    ...{ nodeId: root.nodeId, selector: "input[autocomplete=email]" },
  });
  const force = (forcedPseudoClasses: string[]): Promise<unknown> =>
    client.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses });
  const put = (words: string): Promise<void> =>
    mail.evaluate((field: HTMLInputElement, to) => {
      field.value = to;
    }, words);
  // Chrome puts its words there, and no script hears of that before somebody has pressed something.
  await put("ada@example.com");
  expect(await isEmpty()).toBe(true);
  await force(["autofill"]);
  await expect.poll(isEmpty).toBe(false);
  // They have the ink of all other words, and the ground is still ours.
  const ink = [24, 16, 8].map((by) => (bones.paper.ink >>> by) & 0xff).join(", ");
  await expect(mail).toHaveCSS("-webkit-text-fill-color", `rgb(${ink})`);
  const [first] = await colorsAt(page, await seen(), [[4, 22]]);
  const [other] = await colorsAt(page, empty, [[4, 22]]);
  expect(first).toBe(other);
  // By now it isn't from the browser any more, and code says that nothing stands there.
  await put("");
  await force([]);
  await expect.poll(isEmpty).toBe(true);
});
