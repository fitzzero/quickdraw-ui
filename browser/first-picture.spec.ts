// The first picture of each page of a finished app. It stands in the HTML, so one sees it before any script runs, and it's still the same
// page when that comes. What somebody does on it meanwhile stands in first-hands.spec.ts.
import { join } from "node:path";
import { expect, type Locator, type Page } from "playwright/test";
import { Host } from "./finished-host";
import { DESK, DINNER, inTwo, PHONE, test } from "./first";
import { setLetters, USUAL } from "./letter-size";

test.use({ viewport: PHONE });

const [TONIGHT, NOBODY] = ["What do we eat tonight?", "There is nothing here"];
/** Some addresses, each with its title in the browser's tab and with its heading. */
const PAGES = [
  ["/", "Dishes", TONIGHT],
  ["/dish/7", "Dish 7", "Dish 7"],
  ["/about", "About us", "We are hungry"],
  ["/taste", "Season it", "How do you like it?"],
  ["/nope", "Not found", NOBODY],
] as const;

for (const [viewport, colorScheme, letters] of [
  [PHONE, "light", USUAL],
  [DESK, "dark", USUAL],
  [PHONE, "dark", USUAL * 2],
  [DESK, "light", USUAL * 2],
] as const) {
  const [window, large] = [viewport === PHONE ? "phone" : "desk", letters / USUAL];
  test.describe(`on a ${window} in ${colorScheme}, with letters ${large} times as large`, () => {
    test.use({ viewport, colorScheme });
    test("each page is there before its script, and nothing on it moves when that comes", async ({
      page,
      slow,
    }) => {
      for (const [path, tab, heading] of PAGES) {
        await slow.open(path);
        await setLetters(page, letters);
        await expect(slow.reader.title(heading)).toBeVisible();
        await expect(page).toHaveTitle(tab);
        await slow.mark();
        await slow.run();
        expect(await slow.become(), path).toEqual({ gone: [], moved: [], fresh: [] });
        await expect(slow.reader.title(heading)).toBeVisible();
        await expect(page).toHaveTitle(tab);
      }
      expect(slow.reader.mistakes).toEqual([]);
    });
  });
}

/** Where a page begins that is only for a wide window: beside the list, and not above it. */
const isWide = async (page: Page): Promise<boolean> => {
  const [find, dish] = [
    await page.getByRole("textbox", { name: "Find a dish" }).boundingBox(),
    await page.getByRole("link", { name: "Soup 1", exact: true }).boundingBox(),
  ];
  return (dish?.x ?? 0) > (find?.x ?? 0) + (find?.width ?? 0);
};
for (const [name, viewport] of [["phone", PHONE] as const, ["desk", DESK] as const]) {
  test.describe(`on a slow line, on a ${name}`, () => {
    test.use({ viewport });
    test("nobody ever sees the page of another window", async ({ page, slow, site, copy }) => {
      const html = copy.read("dist/index.html");
      const [sends, more] = inTwo(html, html.indexOf("<template"));
      site.pages = sends;
      slow.hold();
      await page.goto(`${site.address}/`, { waitUntil: "commit" });
      const title = page.locator("h1");
      await expect(title).toHaveCount(1);
      // The page of a phone is there bit by bit. On a desk, that isn't the one that somebody is about to see.
      await expect(title).toBeVisible({ visible: viewport === PHONE });
      more();
      await slow.isWhole();
      await expect(slow.reader.title(TONIGHT)).toBeVisible();
      expect(await isWide(page)).toBe(viewport === DESK);
      // All that was for other windows is gone. So nobody finds it twice.
      expect(await page.locator("template, h1").count()).toBe(1);
      await slow.run();
      expect(await isWide(page)).toBe(viewport === DESK);
    });
  });
}
test("a window that becomes another one before the script comes gets its page with that", async ({
  page,
  slow,
}) => {
  await slow.open("/");
  await page.setViewportSize(DESK);
  await slow.run();
  await expect.poll(() => isWide(page)).toBe(true);
  await expect(page.locator("h1")).toHaveCount(1);
  expect(slow.reader.mistakes).toEqual([]);
});

test("a host for plain files sends one page for all addresses that it doesn't have, and nobody sees that at one of the app", async ({
  page,
  slow,
  site,
  copy,
}) => {
  // In an HTML of somebody's own, the title can come before all of our lines.
  const title = `<title>Not found</title>`;
  const html = copy
    .read("dist/404.html")
    .replace(title, "")
    .replace("<head>", () => `<head>${title}`);
  const [sends, more] = inTwo(html, html.indexOf("</main>"), 404);
  site.pages = sends;
  slow.hold();
  await page.goto(`${site.address}/dish/7`, { waitUntil: "commit" });
  const heading = page.locator("h1");
  await expect(heading).toHaveText(NOBODY);
  await expect(heading).toBeHidden();
  await expect(page.locator("title")).toHaveCount(2);
  await expect(page).toHaveTitle("");
  more();
  await slow.isWhole();
  // Until the script comes, there's only the ground.
  await expect(page.locator("#app > *")).toHaveCount(0);
  await expect(page).toHaveTitle("");
  await slow.run();
  await expect(slow.reader.title("Dish 7")).toBeVisible();
  await expect(page).toHaveTitle("Dish 7");

  const host = new Host(join(copy.folder, "dist"), "");
  await host.start();
  slow.address = host.site;
  // One that really isn't there says so at once.
  await slow.open("/dish/7/of/yours");
  await expect(slow.reader.title(NOBODY)).toBeVisible();
  await expect(page).toHaveTitle("Not found");
  await slow.mark();
  await slow.run();
  expect(await slow.become()).toEqual({ gone: [], moved: [], fresh: [] });
  host.stop();
});

test("whatever stands in the address is on the page at once, and never more than words", async ({
  page,
  slow,
}) => {
  page.on("dialog", (dialog) => expect.soft(dialog.message()).toBeUndefined());
  const addressOf = (link: string): Promise<string> =>
    slow.reader.link(link).evaluate((one) => new URL((one as HTMLAnchorElement).href).pathname);
  const photo = (word: string): Locator => page.getByRole("img", { name: word, exact: true });
  const isThere = async (word: string): Promise<void> => {
    await expect(slow.reader.title(`Dish ${word}`)).toBeVisible();
    await expect(page).toHaveTitle(`Dish ${word}`);
    await expect(photo(word)).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Its name" })).toHaveValue(`Dish ${word}`);
    expect(decodeURIComponent(await addressOf("Only this one"))).toBe(`/dish/${word}`);
  };
  for (const word of [
    ...["Crème brûlée", "ice cream", "[id]", "$& for $1", "a/b?c#d"],
    ...["javascript:alert(1)", "<img src=x onerror=alert(1)>", '"><script>alert(1)</script>'],
  ]) {
    const inAddress = encodeURIComponent(word);
    await slow.open(`/dish/${inAddress}`);
    await isThere(word);
    // One that the app writes without a thought for that is right as well.
    expect(await addressOf("Order it")).toBe(new URL(`${DINNER}/order/${inAddress}`).pathname);
    await slow.run();
    await isThere(word);
    // The state of the page has begun with this word as well.
    await expect(slow.text(`${word} has been eaten 0 times`)).toBeVisible();
  }
  expect(slow.reader.mistakes).toEqual([]);
});
test("in the place of a picture stands the first letter of its name, and never one of a word that nobody knows yet", async ({
  page,
  slow,
}) => {
  for (const [word, letter] of [
    ["Crème", "C"],
    // The build knew this one as "[id]", and that begins with the same letter.
    ["ice cream", "i"],
  ] as const) {
    const photo = page.getByRole("img", { name: word, exact: true });
    await slow.open(`/dish/${encodeURIComponent(word)}`);
    await expect(photo).not.toHaveAttribute("data-letter");
    await slow.run();
    await expect(photo).toHaveAttribute("data-letter", letter);
  }
});

test("what only a browser knows is right as soon as the script is there", async ({
  page,
  slow,
}) => {
  await slow.open("/days");
  const [late, early] = [slow.text("It's late already"), slow.text("It's still early")];
  await expect(early).toBeVisible();
  await expect(late).toBeHidden();
  expect(await slow.rows(3)).toEqual(["Monday Cook", "Tuesday Cook", "Wednesday Cook"]);
  await slow.run();
  await expect(late).toBeVisible();
  await expect(early).toBeHidden();
  expect(await slow.rows(3)).toEqual(["Tuesday Cook", "Wednesday Cook", "Thursday Cook"]);

  // Somebody has chosen another look, and only their browser has kept that.
  await page.evaluate(() => localStorage.setItem("look", "cellar"));
  const title = slow.reader.title("Dish 7");
  const sizeOf = (): Promise<string> => title.evaluate((one) => getComputedStyle(one).fontSize);
  await slow.open("/dish/7");
  const before = await sizeOf();
  await slow.run();
  expect([before, await sizeOf()]).toEqual(["18px", "32px"]);
  // The engine draws it in the same look.
  const high = await title.evaluate((one) => one.getBoundingClientRect().height);
  expect(high).toBe(44);
});

test("in a browser, another page can stand there than the one that a build has seen", async ({
  page,
  slow,
}) => {
  const isClosed = async (): Promise<void> => {
    await expect(slow.reader.title("It's always night down here")).toBeVisible();
    await expect(page.getByRole("heading")).toHaveCount(1);
    await expect(page).toHaveTitle("Closed");
  };
  await slow.open("/dish/gone");
  await expect(slow.reader.title("Dish gone")).toBeVisible();
  await slow.reader.link("Us").focus();
  await slow.run();
  await isClosed();
  // Whoever is on that page hears what has come in its place, as at any other time.
  await expect(page.getByRole("heading")).toBeFocused();

  // In the cellar, nobody sees any days, and only the browser knows who is there.
  await page.evaluate(() => localStorage.setItem("look", "cellar"));
  await slow.open("/days");
  expect(await slow.rows(1)).toEqual(["Monday Cook"]);
  await slow.run();
  await isClosed();
  await expect(page.getByRole("listitem")).toHaveCount(0);

  // This one says nothing in a browser about somebody whom it doesn't know. So it begins with what it says now.
  await slow.open("/cook/ada");
  await expect(slow.reader.title("Somebody cooks on some day")).toBeVisible();
  await slow.run();
  await expect(slow.reader.title("Ada cooks on Monday")).toBeVisible();
  await expect(page.getByRole("heading")).toHaveCount(1);
  expect(slow.reader.mistakes).toEqual([]);
});

test("nobody sees the page of another address, whatever a host sends", async ({
  page,
  slow,
  site,
  copy,
}) => {
  // Many let their own server send the first page for each address that it doesn't have.
  for (const [file, path, heading, tab] of [
    ["index.html", "/dish/7", "Dish 7", "Dish 7"],
    ["dish/any.html", "/about", "We are hungry", "About us"],
  ] as const) {
    const [sends, more] = inTwo(copy.read(`dist/${file}`), 0);
    more();
    site.pages = sends;
    await slow.open(path);
    await expect(page.locator("#app > *")).toHaveCount(0);
    await expect(page).toHaveTitle("");
    await slow.run();
    await expect(slow.reader.title(heading)).toBeVisible();
    await expect(page).toHaveTitle(tab);
  }
  expect(slow.reader.mistakes).toEqual([]);
});

test("nothing glides to where it belongs when the script comes, and afterwards it does again", async ({
  page,
  slow,
}) => {
  await page.addInitScript(() => {
    // Without the engine, a browser itself lets colors glide.
    HTMLCanvasElement.prototype.getContext = () => null;
    localStorage.setItem("look", location.pathname === "/" ? "cellar" : "");
    const glides: string[] = [];
    Object.assign(window, { glides });
    document.addEventListener("transitionrun", ({ target }) =>
      glides.push((target as Element).textContent ?? ""),
    );
  });
  const glides = (): Promise<readonly string[]> =>
    page.evaluate(() => (window as unknown as { glides: string[] }).glides.splice(0));
  // Every color on it is another one in that look.
  await slow.open("/");
  await slow.begins();
  await expect(slow.row("Soup 25")).toHaveCount(1);
  expect(await glides()).toEqual([]);
  // And on this page, only a link has another one, because of what the address says.
  await slow.open("/dish/7");
  const link = slow.reader.link("Only this one");
  await expect(link).not.toHaveAttribute("aria-current");
  await slow.begins();
  await expect(link).toHaveAttribute("aria-current", "page");
  expect(await glides()).toEqual([]);
  // From here on, they do.
  await slow.reader.link("All").click();
  await page.getByRole("switch").click();
  await expect.poll(glides).toContain("Quick ones");
});

test("an HTML that is from another version gives way to the page of the script", async ({
  page,
  slow,
  site,
  copy,
}) => {
  const html = copy
    .read("dist/dish/any.html")
    .replaceAll(/data-made="[^"]*"/g, `data-made="0.1.0-old"`)
    .replace(">Eat it<", ">Eat this<");
  const [sends, more] = inTwo(html, html.length);
  more();
  site.pages = sends;
  await slow.open("/dish/7");
  await expect(slow.reader.button("Eat this")).toBeVisible();
  await slow.run();
  await expect(slow.reader.button("Eat this")).toHaveCount(0);
  await expect(page.getByRole("heading")).toHaveCount(1);
  await slow.reader.button("Eat it").click();
  await expect(slow.text("7 has been eaten 1 times")).toBeVisible();
  expect(slow.reader.mistakes).toEqual([]);
});

test("a page says what it's about, whatever stands in there, and the browser stops nothing of it", async ({
  page,
  slow,
}) => {
  await page.addInitScript(() => {
    const stopped: string[] = [];
    Object.assign(window, { stopped });
    addEventListener("securitypolicyviolation", ({ blockedURI }) => stopped.push(blockedURI));
  });
  await slow.open("/dish/7");
  const [facts = ""] = await page.locator(`script[type="application/ld+json"]`).allTextContents();
  expect(JSON.parse(facts)).toEqual({
    ...{ "@context": "https://schema.org", "@type": "Recipe" },
    name: "</script><script>window.sneaked = 1</script><!--",
  });
  await slow.run();
  expect(
    await page.evaluate(() => [
      (window as unknown as { stopped: string[] }).stopped,
      "sneaked" in window,
    ]),
  ).toEqual([[], false]);

  const says = (what: string): Promise<string | null> =>
    page
      .locator(`meta[name="${what}"],meta[property="${what}"]`)
      .evaluate((one) => one.getAttribute("content"));
  const canonical = page.locator("link[rel=canonical]");
  await slow.open("/");
  expect(await says("description")).toBe('Sixty dishes, and "one" more & more.');
  expect(await says("og:image")).toBe(`${DINNER}/dishes.png`);
  await expect(canonical).toHaveAttribute("href", `${DINNER}/`);
  await slow.run();
  // A phone shares the address that stands there, also of a page that somebody has gone to.
  await slow.reader.link("Soup 1").click();
  await expect(canonical).toHaveAttribute("href", `${DINNER}/dish/Soup%201`);
  expect(slow.reader.mistakes).toEqual([]);
});

test("an HTML of the app's own, with a policy of its own, has the page in it as well", async ({
  page,
  slow,
  own,
}) => {
  const host = new Host(join(own.copy.folder, "dist"), "");
  await host.start();
  slow.address = host.site;
  await page.setViewportSize(DESK);
  await slow.open("/");
  await expect(slow.reader.title(TONIGHT)).toBeVisible();
  expect(await isWide(page)).toBe(true);
  await expect(page.getByText("One moment")).toHaveCount(0);
  await expect(page.locator("#app")).toHaveClass("mine qd still");
  await expect(page.locator("meta[name=description]")).toHaveCount(1);
  // What somebody does there is heard as well.
  await page.getByRole("switch").click();
  await slow.mark();
  await slow.run();
  await expect(page.getByRole("switch")).toBeChecked();
  expect((await slow.become()).fresh).toEqual([]);
  expect(slow.reader.mistakes).toEqual([]);
  host.stop();
});
test("what stands beside the app in its HTML is as it would be without us", async ({
  page,
  slow,
  site,
  own,
}) => {
  [site.pages, site.files] = [own.sends, own.sends];
  await slow.open("/");
  const find = page.getByRole("textbox", { name: "Find it elsewhere" });
  await find.focus();
  await page.keyboard.type("Soup");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/about\?find=Soup$/);
  await slow.run();
  await expect(slow.reader.title("We are hungry")).toBeVisible();
});
test("a host can put off every script, and then one sees the page of a phone until ours runs", async ({
  page,
  slow,
  site,
  copy,
}) => {
  // Some do it for speed. A module without an address also waits until all of the HTML is there.
  const html = copy.read("dist/index.html").replaceAll("<script>", `<script type="module">`);
  const [sends, more] = inTwo(html, 0);
  more();
  site.pages = sends;
  await page.setViewportSize(DESK);
  await slow.open("/");
  await expect(slow.reader.title(TONIGHT)).toBeVisible();
  expect(await isWide(page)).toBe(false);
  await slow.run();
  await expect(slow.reader.title(TONIGHT)).toBeVisible();
  expect(await isWide(page)).toBe(true);
  expect(slow.reader.mistakes).toEqual([]);
});
test("a script that is there before all of the HTML runs the page, and nothing takes its place", async ({
  page,
  slow,
  site,
  own,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Safari lets it wait for as long as one sees nothing");
  const html = own.copy.read("dist/index.html");
  const [sends, more] = inTwo(html, html.indexOf("<template"));
  [site.pages, site.files] = [sends, own.sends];
  await page.setViewportSize(DESK);
  await page.goto(`${site.address}/`, { waitUntil: "commit" });
  await expect(page.locator("#app > canvas")).toHaveCount(1);
  expect(await page.evaluate(() => document.readyState)).toBe("loading");
  await slow.mark();
  more();
  await slow.isWhole();
  await expect(page.locator("template")).toHaveCount(0);
  await expect(slow.reader.title(TONIGHT)).toBeVisible();
  expect(await slow.become()).toEqual({ gone: [], moved: [], fresh: [] });
  await page.getByRole("switch").click();
  await expect(page.getByRole("switch")).toBeChecked();
  expect(await isWide(page)).toBe(true);
  expect(slow.reader.mistakes).toEqual([]);
});

for (const [name, viewport] of [["phone", PHONE] as const, ["desk", DESK] as const]) {
  test.describe(`where no script ever runs, on a ${name}`, () => {
    test.use({ viewport, javaScriptEnabled: false });
    test("one can read each page, and nothing on it stands there twice", async ({ page, site }) => {
      for (const [path, , heading] of PAGES.filter(([one]) => one !== "/dish/7")) {
        await page.goto(site.address + path);
        await expect(page.getByRole("heading")).toHaveText([heading]);
        await expect(page.getByRole("heading")).toBeVisible();
        await expect(page.getByRole("link", { name: "Us", exact: true })).toHaveCount(1);
      }
      await page.goto(site.address);
      await page.getByRole("link", { name: "Us", exact: true }).click();
      await expect(page.getByRole("heading")).toHaveText("We are hungry");
    });
  });
}
