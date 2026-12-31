// An app while somebody writes it: `quickdraw-ui dev`, as somebody starts it, for an app in a folder of its own. Which answer each address
// gets, src/node/develop.test.ts asks. Here, somebody has a page open.
import { expect, type Page } from "playwright/test";
import { NOBODY, Reader, test } from "./develop";
import { nothingFor, stops, wheel } from "./waits";

test.use({ viewport: { width: 900, height: 600 } });

const [DISH, APP] = ["src/dish.ts", "src/app.ts"];
const DRAFT = "What do you think of it?";
/** What one changes in the page of a dish, and what somebody sees then. */
const [FROM, REALLY] = ["`From ${", "`Really from ${"] as const;
const SAYS = "Really from elsewhere";

/** Somebody is on the page of a dish, has opened something in the bar, and is in the middle of a word. */
async function inTheMiddle(reader: Reader, site: string): Promise<void> {
  await reader.page.goto(`${site}/dish/2`);
  await expect(reader.title("Dish 2")).toBeVisible();
  await reader.button("Guests").click();
  await reader.field(DRAFT).fill("Half a sen");
  await reader.field(DRAFT).evaluate((one) => Object.assign(one, { isSame: true }));
  await allIsThere(reader);
  reader.loads = 0;
}
async function allIsThere(reader: Reader, field = DRAFT, guest = "Ada"): Promise<void> {
  await expect(reader.field(field)).toHaveValue("Half a sen");
  await expect(reader.field(field)).toBeFocused();
  await expect(reader.title("Dish 2")).toBeVisible();
  await expect(reader.page.getByText(guest, { exact: true })).toBeVisible();
}
/** The element is still the one that it was, and not only one that looks like it. */
const isSame = async (reader: Reader, field = DRAFT): Promise<void> =>
  expect(await reader.field(field).evaluate((one) => "isSame" in one)).toBe(true);

test("a change shows by itself, and nothing that was open is lost", async ({ copy, reader }) => {
  const { page } = reader;
  await inTheMiddle(reader, copy.site);
  copy.save("src/drawing.ts", DRAFT, "Your thoughts");
  await expect(reader.field("Your thoughts")).toBeVisible();
  await allIsThere(reader, "Your thoughts");
  await isSame(reader, "Your thoughts");

  copy.save(DISH, FROM, REALLY);
  await expect(page.getByText(SAYS)).toBeVisible();
  await allIsThere(reader, "Your thoughts");
  await isSame(reader, "Your thoughts");
  expect(reader.loads, "the page stays, with all of its code but this").toBe(0);

  // All pages begin with this one, so the page loads. It goes on from where it was.
  copy.save(APP, `Who: me ?? "nobody"`, "Who: `${me} is here`");
  await allIsThere(reader, "Your thoughts", "Ada is here");
  await expect(page.getByText(SAYS)).toBeVisible();
  expect(reader.loads).toBe(1);
  await copy.takeBack();
  await allIsThere(reader);
  expect([reader.mistakes, reader.told]).toEqual([[], []]);
});
test("one is at the same row afterwards, with the same words in the search", async ({
  copy,
  reader,
}) => {
  const { page } = reader;
  await page.goto(copy.site);
  const [find, list] = [
    reader.field("Find a dish"),
    page.getByRole("group", { name: "Dishes", exact: true }),
  ];
  await find.fill("Dish");
  const topOf = async (name: string): Promise<number> =>
    Math.round((await reader.link(name).boundingBox())?.y ?? Number.NaN);
  const atFirst = await topOf("Dish 15");
  await list.hover();
  await wheel(page, 0, 400);
  await expect.poll(() => topOf("Dish 15")).toBe(atFirst - 400);
  await stops(list);
  reader.loads = 0;
  copy.save("src/all.ts", "says: name", "says: `${name}, again`");
  await expect(reader.link("Dish 15, again")).toBeVisible();
  expect(await topOf("Dish 15, again")).toBe(atFirst - 400);
  expect(reader.loads).toBe(0);

  copy.save(APP, `Who: me ?? "nobody"`, `Who: me ?? "somebody"`);
  await expect.poll(() => reader.loads).toBe(1);
  await expect.poll(() => topOf("Dish 15, again")).toBe(atFirst - 400);
  await expect(find).toHaveValue("Dish");
  // The address says it only after a while, and somebody is quicker than that.
  await find.fill("Dish 1");
  copy.save(APP, `"somebody"`, `"nobody at all"`);
  await expect.poll(() => reader.loads).toBe(2);
  await expect(find).toHaveValue("Dish 1");
  await expect(reader.link("Dish 2, again")).toBeHidden();
  await expect(reader.link("Dish 19, again")).toBeVisible();
  await expect(page).toHaveURL(`${copy.site}/?find=Dish+1`);
  expect(reader.mistakes).toEqual([]);
});
test("a page that somebody has been to is the new one when they go there again", async ({
  copy,
  reader,
}) => {
  await reader.page.goto(`${copy.site}/week`);
  await expect(reader.title("Week 1")).toBeVisible();
  await reader.link("Dish 1").click();
  await expect(reader.title("Dish 1")).toBeVisible();
  reader.loads = 0;
  copy.save("src/week.ts", "Called: `Week ", "Called: `Our week ");
  // This one has never been there, so its code comes as it is by then.
  copy.save("src/all.ts", `tab: "Dishes"`, `tab: "All dishes"`);
  await expect.poll(async () => (await copy.made()).saved).toContain("src/week.ts");
  await reader.page.goBack();
  await expect(reader.title("Our week 1")).toBeVisible();
  await reader.link("Dishes").click();
  await expect(reader.page).toHaveTitle("All dishes");
  expect([reader.loads, reader.mistakes]).toEqual([0, []]);
});

/** All lines that stand above the page from now on, for however short. */
async function linesFrom(page: Page): Promise<() => Promise<readonly string[]>> {
  const all = await page.evaluateHandle(() => {
    const lines: string[] = [];
    new MutationObserver(() => {
      const [line] = document.querySelectorAll("[role=alert]");
      if (line) {
        lines.push(line.textContent);
      }
    }).observe(document.body, { childList: true });
    return lines;
  });
  return () => all.jsonValue();
}
test("a file that somebody is just writing never comes to the page half", async ({
  copy,
  reader,
}) => {
  const { page } = reader;
  await inTheMiddle(reader, copy.site);
  const lines = await linesFrom(page);
  copy.saveSlowly(DISH, FROM, REALLY);
  await expect(page.getByText(SAYS)).toBeVisible();
  copy.saveSlowly("src/drawing.ts", DRAFT, "Your thoughts");
  await allIsThere(reader, "Your thoughts");
  expect([await lines(), reader.loads]).toEqual([[], 0]);
  copy.saveSlowly(APP, `Who: me ?? "nobody"`, "Who: `${me} is here`");
  await allIsThere(reader, "Your thoughts", "Ada is here");
  expect([reader.loads, reader.mistakes]).toEqual([1, []]);
});
test("whoever loads the page in exactly that moment gets all of it, thirty times", async ({
  copy,
  reader,
}) => {
  const { page } = reader;
  const asks = (time: number): string =>
    time === 0 ? "What do we eat tonight?" : `What do we eat? ${time}`;
  for (let time = 1; time <= 30; time += 1) {
    const text = copy.read("src/drawing.ts");
    copy.write("src/drawing.ts", "");
    const load = page.goto(copy.site);
    copy.write("src/drawing.ts", text.replace(asks(time - 1), asks(time)));
    await load;
    await expect(reader.title(asks(time))).toBeVisible();
  }
  // The page before can hear of the change in its last moment. Then it's gone before the new code comes, and only the console says that.
  expect(reader.mistakes).toEqual([]);
});

test("the page says what is wrong in the code, and goes on", async ({ copy, reader }) => {
  const { line, page } = reader;
  await inTheMiddle(reader, copy.site);
  copy.save(DISH, "tab: ({ name }) => name", "tab: ({ name } => name");
  await expect(line).toHaveText(/^src\/dish\.ts:\d+: Expected "\)" but found "=>"$/);
  await allIsThere(reader);
  await copy.takeBack();
  await expect(line).toBeHidden();

  // Only whoever runs it finds these.
  for (const [from, to] of [
    ["const dish: Page", "nobody.knows;\nconst dish: Page"],
    [FROM, "`${nobody} from ${"],
  ] as const) {
    copy.save(DISH, from, to);
    await expect(line).toHaveText(new RegExp(`^src/dish\\.ts: ${NOBODY}$`));
    await allIsThere(reader);
    // The page isn't only a picture of what it was. It still runs.
    await reader.button("Guests").click();
    await expect(page.getByText("Ada", { exact: true })).toBeHidden();
    await reader.button("Guests").click();
    await reader.field(DRAFT).click();
    await copy.takeBack();
    await expect(line).toBeHidden();
  }
  copy.save(APP, "export const NIGHT", "nobody.knows;\nexport const NIGHT");
  await expect(line).toHaveText(/^src\/app\.ts:\d+: nobody is not defined$/);
  await allIsThere(reader);
  await copy.takeBack();
  await expect(line).toBeHidden();
  await allIsThere(reader);
  await isSame(reader);
  expect([reader.loads, reader.mistakes]).toEqual([0, []]);
});
test("somebody can also empty a file for good, and then the page says what is missing", async ({
  copy,
  reader,
}) => {
  await inTheMiddle(reader, copy.site);
  copy.write(DISH, "");
  await expect(reader.line).toHaveText("src/dish.ts: The file of a page has no `export default`");
  await allIsThere(reader);
  await copy.takeBack();
  await expect(reader.line).toBeHidden();
  copy.write(APP, "");
  await expect(reader.line).toHaveText(
    "src/app.ts: there is no `export const app = pages(...)` in it",
  );
  await allIsThere(reader);
  expect(reader.loads).toBe(0);
});
test("a page that can't begin says why, and comes by itself once that is right", async ({
  copy,
  reader,
}) => {
  copy.save(DISH, "const dish: Page", "nobody.knows;\nconst dish: Page");
  await reader.page.goto(`${copy.site}/dish/2`);
  await expect(reader.line).toHaveText(new RegExp(`^src/dish\\.ts: ${NOBODY}$`));
  await copy.takeBack();
  await expect(reader.title("Dish 2")).toBeVisible();
  await expect(reader.line).toBeHidden();
  // Whoever presses a link to such a page hears it as well, and stays where they are.
  await reader.link("A broken one").click();
  await expect(reader.line).toHaveText("src/broken.ts: Somebody has made a mistake");
  await expect(reader.title("Dish 2")).toBeVisible();
  reader.loads = 0;
  copy.save("src/broken.ts", "if (all.length === 0)", "if (all.length > 0)");
  await expect(reader.line).toBeHidden();
  await reader.link("A broken one").click();
  await expect(reader.title("There is nothing here")).toBeVisible();
  expect(reader.loads).toBe(0);
  // In the head of somebody's own HTML, there isn't even a body yet.
  const html = `<!doctype html><title>Dinner</title><script>nobody.knows;</script><div id="app"></div>`;
  copy.write("index.html", html);
  await expect(reader.line).toHaveText(new RegExp(`^${NOBODY}$`));
});

test("a tab that nobody looks at asks for nothing, and has the newest code once somebody does", async ({
  copy,
  reader,
}) => {
  const { page } = reader;
  await inTheMiddle(reader, copy.site);
  const look = (isHidden: boolean): Promise<void> =>
    page.evaluate((is) => {
      Object.defineProperty(document, "hidden", { configurable: true, value: is });
      document.dispatchEvent(new Event("visibilitychange"));
    }, isHidden);
  await look(true);
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  copy.save(DISH, FROM, REALLY);
  await expect.poll(async () => (await copy.made()).saved).toBe(DISH);
  expect(asked).toEqual([]);
  await expect(page.getByText(SAYS)).toBeHidden();
  await look(false);
  await expect(page.getByText(SAYS)).toBeVisible();
  await allIsThere(reader);
  expect(reader.loads).toBe(0);
});
test("code that a page has loaded on its own is the new one as well", async ({ copy, reader }) => {
  const { page } = reader;
  const saying = (words: string): string =>
    `document.documentElement.dataset["said"] = "${words}";\nexport {};`;
  copy.write("src/extra.ts", saying("One"));
  copy.save(DISH, "const dish: Page", `void import("./extra");\nconst dish: Page`);
  await inTheMiddle(reader, copy.site);
  const says = (words: string): Promise<void> =>
    expect(page.locator("html")).toHaveAttribute("data-said", words);
  await says("One");
  // It's no page, so nobody knows how to take in another one. The page loads for that.
  copy.write("src/extra.ts", saying("Two"));
  await says("Two");
  await allIsThere(reader);
  expect(reader.loads).toBe(1);
});
test("each open page hears of a change by itself", async ({ copy, context, reader }) => {
  const others = [new Reader(await context.newPage()), new Reader(await context.newPage())];
  const all = [reader, ...others];
  for (const one of all) {
    await one.page.goto(`${copy.site}/dish/2`);
    await expect(one.title("Dish 2")).toBeVisible();
  }
  copy.save(DISH, FROM, REALLY);
  for (const one of all) {
    await expect(one.page.getByText(SAYS)).toBeVisible();
  }
});
test("the program ends and starts again, and the page goes on without a load", async ({
  copy,
  reader,
  theirs,
}) => {
  const { page } = reader;
  await inTheMiddle(reader, copy.site);
  await copy.stop();
  await copy.start(theirs.address);
  copy.save(DISH, FROM, REALLY);
  await expect(page.getByText(SAYS)).toBeVisible();

  // And this one comes while nobody hears of it. A page only asks now and then whether somebody is there again.
  await copy.stop();
  let asked = 0;
  page.on("request", () => (asked += 1));
  await nothingFor(page, 500);
  expect(asked).toBeLessThan(3);
  copy.save(DISH, REALLY, "`Once more from ${");
  await copy.start(theirs.address);
  await expect(page.getByText("Once more from elsewhere")).toBeVisible();
  await allIsThere(reader);
  await isSame(reader);
  expect(reader.loads).toBe(0);
});

test("the app's own server is at the same address, with its cookies and its sockets", async ({
  copy,
  reader,
  theirs,
}) => {
  const { page } = reader;
  await page.goto(`${copy.site}/dish/7`);
  await expect(reader.title("Dish 7")).toBeVisible();
  const says = (path: string, method = "GET"): Promise<string> =>
    page.evaluate(
      async (asked) => {
        const answer = await fetch(asked.path, { method: asked.method });
        return `${answer.status} ${await answer.text()}`;
      },
      { path, method },
    );
  expect(await says("/api/me")).toBe("200 nobody");
  // It refuses whoever comes from another address, and compares two names for that.
  expect(await says("/auth/sign-in", "POST")).toBe("204 ");
  expect(await says("/api/me")).toBe("200 Ada");
  expect(await says("/api/none")).toBe("404 theirs");
  const echo = page.evaluate(
    () =>
      new Promise((then, fail) => {
        const socket = new WebSocket(`ws://${location.host}/socket`);
        socket.addEventListener("open", () => socket.send("hello"));
        socket.addEventListener("message", ({ data }) => then(data));
        socket.addEventListener("error", () => fail(new Error("no socket")));
      }),
  );
  expect(await echo).toBe("hello");
  // With `node --watch`, it's away for a moment after each change.
  theirs.stop();
  await page.goto(`${copy.site}/dish/8`);
  await expect(reader.title("A dish")).toBeVisible();
  await theirs.start();
  await expect(reader.title("Dish 8")).toBeVisible();
  expect(reader.mistakes).toEqual([]);
});
test("all of it works below a strict policy, and the console stays empty", async ({
  copy,
  reader,
}) => {
  const { page } = reader;
  const policy = "script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'";
  copy.write(
    "index.html",
    `<!doctype html><html lang="de"><head><meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="${policy}" />
<title>Essen</title><link rel="icon" href="data:," /></head><body><div id="app" style="position:fixed;inset:0"></div></body></html>`,
  );
  await inTheMiddle(reader, copy.site);
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  copy.save(DISH, FROM, REALLY);
  await expect(page.getByText(SAYS)).toBeVisible();
  copy.save(DISH, "const dish: Page", "const dish: : Page");
  await expect(reader.line).toHaveText(/^src\/dish\.ts:\d+: /);
  copy.save(DISH, "const dish: : Page", "const dish: Page");
  await expect(reader.line).toBeHidden();
  copy.save(APP, `Who: me ?? "nobody"`, "Who: `${me} is here`");
  await allIsThere(reader, DRAFT, "Ada is here");
  expect([reader.loads, reader.mistakes, reader.told]).toEqual([1, [], []]);
});
test("a look in a file of its own sweeps into the open page without reloading, and keeps the old one on a mistake", async ({
  copy,
  reader,
}) => {
  const { page } = reader;
  copy.write(
    "src/evening.ts",
    `import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inDark, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./drawing";
const start = asLook(withoutNames(inDark(bones)));
export default dress(Drawing, {
  ...start,
  name: "Evening",
  behind: { fill: 0x15101eff },
});
`,
  );
  copy.save(
    APP,
    "skin: ({ isNight }: Shared) => (isNight ? night : day),",
    `skin: () => () => import("./evening"),`,
  );
  await expect.poll(async () => (await copy.made()).saved).toContain("src/app.ts");

  await inTheMiddle(reader, copy.site);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.background))
    .toContain("rgb(21, 16, 30)");
  reader.loads = 0;

  copy.save("src/evening.ts", "0x15101eff", "0x0a2233ff");
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.background))
    .toContain("rgb(10, 34, 51)");
  await allIsThere(reader);
  await isSame(reader);
  expect(reader.loads).toBe(0);

  // Syntax and runtime errors in the look file show the alert bar and leave the open page and look intact.
  copy.save("src/evening.ts", "0x0a2233ff", "0x0a2233ff +");
  await expect(reader.line).toHaveText(/^src\/evening\.ts:\d+: /);
  copy.save("src/evening.ts", "0x0a2233ff +", "(nobody as number)");
  await expect(reader.line).toHaveText(new RegExp(`^src/evening\\.ts: ${NOBODY}$`));
  await allIsThere(reader);
  expect(reader.loads).toBe(0);

  copy.save("src/evening.ts", "(nobody as number)", "0x1d2b1fff");
  await expect(reader.line).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.background))
    .toContain("rgb(29, 43, 31)");
  await allIsThere(reader);
  await isSame(reader);
  expect([reader.loads, reader.mistakes]).toEqual([0, []]);
});
