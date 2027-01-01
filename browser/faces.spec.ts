// A picture that code gives, such as a face: on its way, once it's there, and when it doesn't come. Whoever draws the page
// shows the same, and whoever can't see it hears who that is.
import { expect, type Page, test } from "playwright/test";
import {
  always,
  counting,
  letters,
  looksTheSame,
  open,
  people,
  placesIn,
  saidIn,
  set,
  settled,
  type Shown,
  there,
  wear,
} from "./faces";
import { Gallery } from "./gallery";
import type { State } from "./faces-app";
import { colorsAt } from "./pictures";
import { nothingFor, quiet } from "./waits";

// Every worker has a server of its own, and in there one test runs after the other.
const gallery = new Gallery();
test.beforeAll(() => gallery.open());
test.afterAll(() => gallery.close());
test.beforeEach(({ page }) => {
  gallery.letGo();
  gallery.asked.clear();
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});
test.use({ viewport: { width: 390, height: 700 } });

/** What a browser asks a server for. */
const pathOf = (address: string): string => address.replace(/^https?:\/\/[^/]+/, "");
const logo = { src: "", says: "Lamps" };

always(
  "a picture is a letter until it has come, and then nothing moves",
  async (page, { isPlain }) => {
    gallery.hold();
    const pictures = { Logo: { ...logo, src: gallery.at("sized") } };
    await open(page, { pictures, people: people(gallery, 4) }, { isPlain });
    await expect(page.locator("[data-picture=coming]")).toHaveCount(5);
    const [before, waiting] = [await placesIn(page), await looksTheSame(page, isPlain)];
    gallery.letGo();
    await there(page, 5);
    expect(await placesIn(page)).toEqual(before);
    const shown = await looksTheSame(page, isPlain);
    // The sun over the hills is where the letter was.
    const [letter, sun] = [
      ...(await colorsAt(page, waiting, [[33, 37]])),
      ...(await colorsAt(page, shown, [[33, 37]])),
    ];
    expect([letter, sun]).toEqual(["#2f6f6a", "#fff6d8"]);
  },
);

always("one that doesn't come stays a letter", async (page, { isPlain }) => {
  const all = people(gallery, 3, "nowhere");
  await open(page, { people: letters(all) }, { isPlain });
  const wanted = await looksTheSame(page, isPlain);
  await set(page, { people: all });
  await expect.poll(() => gallery.asked.size).toBe(3);
  // The browser has given up on all of them.
  const given = (): Promise<number> =>
    page.evaluate(() => [...document.images].filter(({ complete }) => complete).length);
  await expect.poll(given).toBe(3);
  expect(await page.locator("[data-picture=coming]").count()).toBe(3);
  expect((await looksTheSame(page, isPlain)).equals(wanted)).toBe(true);
  expect(await saidIn(page)).toEqual([]);
});

always(
  "one that its server keeps to itself stays a letter, and says why",
  async (page, { isPlain }) => {
    const all = people(gallery, 3).map((one) => ({
      ...one,
      face: { says: one.name, src: gallery.at("sized", one.id, true) },
    }));
    await open(page, { people: letters(all) }, { isPlain });
    const wanted = await looksTheSame(page, isPlain);
    await set(page, { people: all });
    await expect.poll(() => saidIn(page)).toHaveLength(1);
    const [why] = await saidIn(page);
    expect(why).toMatch(/^Home\.People\.Person\.Face: .*its server.*Access-Control-Allow-Origin/);
    expect((await looksTheSame(page, isPlain)).equals(wanted)).toBe(true);
  },
);

always("each address is loaded once, however many boxes show it", async (page, { isPlain }) => {
  const src = gallery.at("photo", 7);
  const all = people(gallery, 40).map((one) => ({ ...one, face: { src, says: one.name } }));
  await open(
    page,
    { pictures: { Logo: { src, says: "" } }, people: all },
    { isPlain, isShipped: true },
  );
  await expect(page.locator("[data-picture=there]").first()).toBeVisible();
  await settled(page);
  expect([...gallery.asked]).toEqual([[pathOf(src), 1]]);
});

always(
  "it follows what code gives: another address, another way to fit, and none",
  async (page, { isPlain }) => {
    const image = page.locator("img");
    const box = page.locator("[data-picture]");
    const [one, other] = [gallery.at("sized", 1), gallery.at("clear", 2)];
    await open(page, { pictures: { Logo: { ...logo, src: one } } }, { isPlain });
    await there(page, 1);
    gallery.hold();
    await set(page, { pictures: { Logo: { src: other, says: "Shades" } } });
    // Nobody sees the old picture beside the new name.
    await expect(box).toHaveAttribute("data-picture", "coming");
    await expect(box).toHaveAttribute("data-letter", "S");
    await looksTheSame(page, isPlain);
    gallery.letGo();
    await there(page, 1);
    await looksTheSame(page, isPlain);
    await set(page, { pictures: { Logo: { src: other, says: "Shades", fit: "whole" } } });
    await expect(image).toHaveCSS("object-fit", "contain");
    await looksTheSame(page, isPlain);
    await set(page, { pictures: { Logo: { src: null, says: "Shades" } } });
    await expect(image).toHaveCount(0);
    await expect(page.getByRole("img", { name: "Shades" })).toHaveAttribute("data-letter", "S");
    await looksTheSame(page, isPlain);
    // Code says nothing about it any more, so it's what somebody drew.
    await set(page, { pictures: {} });
    await expect(page.locator("[data-letter]")).toHaveCount(0);
    await expect(page.getByRole("img", { name: "Logo" })).toBeVisible();
    await looksTheSame(page, isPlain);
  },
);

always(
  "a row that goes while its picture is on the way takes nothing along",
  async (page, { isPlain }) => {
    // How rows glide to their places is what glide.spec.ts is about.
    await page.emulateMedia({ reducedMotion: "reduce" });
    gallery.hold();
    const [first, ...others] = people(gallery, 3);
    await open(page, { people: first ? [first, ...others] : [] }, { isPlain, isShipped: true });
    await expect.poll(() => gallery.asked.size).toBe(3);
    await set(page, { people: others });
    gallery.letGo();
    await there(page, 2);
    // It comes back, and its picture is there already.
    await set(page, { people: first ? [first, ...others] : [] });
    await there(page, 3);
    expect(Math.max(...gallery.asked.values())).toBe(1);
    await looksTheSame(page, isPlain);
  },
);

always("a row that comes back into sight has its face at once", async (page, { isPlain }) => {
  await open(page, { people: people(gallery, 400) }, { isPlain, isShipped: true });
  await expect(page.locator("[data-picture=there]").first()).toBeVisible();
  const view = page.locator(".v");
  const inSight = (): Promise<readonly (string | undefined)[]> =>
    view.evaluate((list) => {
      const { top, bottom } = list.getBoundingClientRect();
      return [...list.querySelectorAll<HTMLElement>("[data-picture]")]
        .filter((box) => {
          const { y, height } = box.getBoundingClientRect();
          return y + height > top && y < bottom;
        })
        .map((box) => box.dataset["picture"]);
    });
  await expect.poll(async () => new Set(await inSight())).toEqual(new Set(["there"]));
  await view.evaluate((list) => list.scrollTo(0, 12_000));
  await expect.poll(async () => new Set(await inSight())).toEqual(new Set(["there"]));
  const asked = new Map(gallery.asked);
  await view.evaluate((list) => list.scrollTo(0, 0));
  // In the first picture that has the rows, they have their faces.
  await settled(page);
  expect(new Set(await inSight())).toEqual(new Set(["there"]));
  await looksTheSame(page, isPlain);
  expect(gallery.asked.get(pathOf(gallery.at("sized", 0)))).toBe(1);
  expect(asked.get(pathOf(gallery.at("sized", 0)))).toBe(1);
});

always("whoever can't see it hears who that is", async (page, { isPlain }) => {
  const [ada, ben, cleo, dan] = people(gallery, 4);
  const all = [
    // Her name stands right beside it, so nobody hears it twice. His says more than that.
    ada,
    { ...ben, face: { src: null, says: "Ben, on a boat" } },
    { ...cleo, face: { ...cleo?.face, says: "" } },
    // His letter is only there for the eye, because his name stands beside it.
    { ...dan, face: { src: null, letter: "Dan" } },
  ];
  const pictures = {
    Logo: { ...logo, src: gallery.at("sized") },
    Me: { src: gallery.at("sized"), says: "You" },
  };
  await open(page, { pictures, people: all as ReturnType<typeof people> }, { isPlain });
  await there(page, 4);
  await expect(page.locator("#app")).toMatchAriaSnapshot(`
    - main:
      - img "Lamps"
      - heading "Everybody" [level=1]
      - button "You"
      - img "Wide"
      - img "Tall"
      - img "Whole"
      - group "People":
        - list "Person":
          - listitem:
            - text: Ada
            - button "Go"
          - listitem:
            - img "Ben, on a boat"
            - text: Ben
            - button "Go"
          - listitem:
            - text: Cleo
            - button "Go"
          - listitem:
            - text: Dan
            - button "Go"
  `);
  await expect(page.locator("[data-letter]")).toHaveCount(3 + 2);
  await looksTheSame(page, isPlain);
});

always(
  "a hand finds the picture itself, and a press goes through it",
  async (page, { isPlain }) => {
    const all = people(gallery, 2);
    await open(page, { people: all }, { isPlain });
    await there(page, 2);
    const face = page.getByAltText("Ben");
    const { x = 0, y = 0 } = (await face.boundingBox()) ?? {};
    // So a right click or a long press asks what one can do with a picture, and not with a page.
    const found = await page.evaluate(
      ([left, top]) => {
        const element = document.elementFromPoint(left, top);
        return element instanceof HTMLImageElement ? element.currentSrc : element?.outerHTML;
      },
      [x + 20, y + 20] as const,
    );
    expect(found).toBe(all[1]?.face?.src);
    await face.click();
    expect(await page.evaluate(() => (window as unknown as Shown).pressed)).toEqual(["Ben"]);
  },
);

test("without a graphics card, on paper and in high contrast, it's the same picture", async ({
  page,
}) => {
  await open(page, {
    pictures: { Logo: { ...logo, src: gallery.at("sized") } },
    people: people(gallery, 1),
  });
  await there(page, 2);
  const sun = async (): Promise<string | undefined> => {
    const [color] = await colorsAt(page, await page.screenshot(), [[33, 37]]);
    return color;
  };
  expect(await sun()).toBe("#fff6d8");
  await page.emulateMedia({ forcedColors: "active" });
  await expect(page.locator("canvas")).toBeHidden();
  expect(await sun()).toBe("#fff6d8");
  await page.emulateMedia({ forcedColors: "none" });
  await expect(page.locator("canvas")).toBeVisible();
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("canvas")).toBeHidden();
  expect(await sun()).toBe("#fff6d8");
  await page.emulateMedia({ media: null });
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await expect(page.locator("canvas")).toBeVisible();
  await page.evaluate(() => {
    const gl = document.querySelector("canvas")?.getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  });
  await expect(page.locator("canvas")).toBeHidden();
  expect(await sun()).toBe("#fff6d8");
});

test("on paper, every row of a long list has its picture, also where only the browser knows its size", async ({
  page,
}) => {
  const all = people(gallery, 300).map((one) => ({
    ...{ ...one, face: { src: gallery.at("sized", one.id % 3), letter: one.name } },
  }));
  await open(page, { page: "Guests", people: all });
  await expect(page.locator("[data-picture=coming]")).toHaveCount(0);
  expect(await page.locator("[data-picture]").count()).toBeLessThan(all.length);
  // Right after this event, a browser puts the page on paper, and waits for nobody.
  const onPaper = await page.evaluate(() => {
    dispatchEvent(new Event("beforeprint"));
    return [...document.querySelectorAll<HTMLElement>("[data-picture]")].map((box) => {
      const { complete, naturalWidth } = box.querySelector("img") as HTMLImageElement;
      return `${box.dataset["picture"]} ${complete && naturalWidth > 0}`;
    });
  });
  expect(onPaper).toHaveLength(all.length);
  expect(new Set(onPaper)).toEqual(new Set(["there true"]));
});

const large = (page: Page, wide: number): Promise<void> =>
  page.locator("#app").evaluate((app, size) => {
    app.style.width = `${size}px`;
  }, wide);
always(
  "one in a box that is too large is a letter, for as long as it is",
  async (page, { isPlain }) => {
    const names = ["One", "Two", "Banner", "Large", "Rest"];
    const pictures = Object.fromEntries(
      names.map((name, id) => [name, { src: gallery.at("photo", id), says: name }]),
    );
    await open(page, { page: "Open", pictures }, { isPlain });
    const shown = page.locator("[data-picture=there]");
    await there(page, 2);
    await looksTheSame(page, isPlain);
    const why = (name: string): string =>
      `Open.${name}: one only sees the letter of this picture, because its box is more than 256 pixels wide or high`;
    await expect
      .poll(async () => [...(await saidIn(page))].sort())
      .toEqual([...[why("Banner"), why("Large"), why("Rest")]]);
    // In a narrow window, the banner isn't too large any more.
    await large(page, 270);
    await expect(shown).toHaveCount(3);
    await looksTheSame(page, isPlain);
    await large(page, 390);
    await expect(shown).toHaveCount(2);
    await looksTheSame(page, isPlain);
  },
);

test("a page that a build wrote shows its pictures before its code comes, and goes on with them", async ({
  page,
}) => {
  const pictures = { Logo: { ...logo, src: gallery.at("sized") } };
  await open(page, { pictures, people: people(gallery, 3) }, { isWritten: true, isShipped: true });
  await there(page, 4);
  await looksTheSame(page, false);
  expect(new Set(gallery.asked.values())).toEqual(new Set([1]));
});

test("another page and another look keep what has come", async ({ page }) => {
  const pictures = { Logo: { ...logo, src: gallery.at("sized", 50) } };
  const all = people(gallery, 3);
  await open(page, { pictures, people: all }, { isShipped: true });
  await there(page, 4);
  await set(page, { page: "Other" });
  expect(await page.locator("[data-picture=there]").count()).toBe(1);
  await set(page, { page: "Home" });
  expect(await page.locator("[data-picture=there]").count()).toBe(4);
  await wear(page, "other");
  await quiet(page);
  await looksTheSame(page, false);
  // This one has names and crosses, and no such effects.
  await wear(page, "lines");
  await expect(page.locator("canvas")).toBeVisible();
  await looksTheSame(page, false);
  expect(new Set(gallery.asked.values())).toEqual(new Set([1]));
});

test("under the mouse, the edge of a picture looks the same, whoever draws it", async ({
  page,
}) => {
  await open(page, { pictures: { Me: { src: gallery.at("photo"), says: "You" } } });
  await there(page, 1);
  await page.getByRole("button", { name: "You" }).hover();
  await quiet(page);
  await looksTheSame(page, false);
});

always(
  "after the page is closed, nothing of ours is left, and its pictures still come",
  async (page, { isPlain }) => {
    gallery.hold();
    await open(page, { people: people(gallery, 3) }, { isPlain });
    await expect.poll(() => gallery.asked.size).toBe(3);
    await page.evaluate(() => {
      (window as unknown as Shown).close();
      const writes: MutationRecord[] = [];
      const what = { subtree: true, childList: true, attributes: true };
      new MutationObserver((records) => writes.push(...records)).observe(document.body, what);
      Object.assign(window, { writes });
    });
    gallery.letGo();
    const areThere = (): Promise<boolean> =>
      page.evaluate(() => [...document.images].every(({ naturalWidth }) => naturalWidth > 0));
    await expect.poll(areThere).toBe(true);
    await nothingFor(page, 200);
    expect(await page.evaluate(() => (window as unknown as { writes: unknown[] }).writes)).toEqual(
      [],
    );
    // The browser shows them by itself, over their letters.
    await expect(page.locator("img").first()).toHaveCSS("opacity", "1");
    await expect(page.locator("[data-picture]")).toHaveCount(0);
  },
);

test("one that comes costs one picture of the page, and none for a row out of sight", async ({
  page,
}) => {
  const now = await counting(page);
  // A browser asks a server for no more than six things at once.
  const [near, far] = [
    people(gallery, 3),
    { ...people(gallery, 1, "photo")[0], id: 50, name: "Uma" },
  ];
  const others = letters(people(gallery, 30).slice(3));
  gallery.hold();
  await open(page, { people: [...near, ...others, far] as State["people"] }, { isShipped: true });
  await expect.poll(() => gallery.asked.size).toBe(4);
  await quiet(page);
  const start = await now();
  // While they are on their way, nothing runs.
  await nothingFor(page, 500);
  expect(await now()).toEqual(start);
  gallery.letGo(near[1]?.face?.src ?? "");
  await there(page, 1);
  await quiet(page);
  expect((await now()).pictures).toBe(start.pictures + 1);
  gallery.letGo(far.face?.src ?? "");
  await there(page, 2);
  await nothingFor(page, 300);
  expect((await now()).pictures).toBe(start.pictures + 1);
  // It has come all the same, so the row has it once it's in sight.
  await page.locator(".v").evaluate((list) => list.scrollTo(0, list.scrollHeight));
  await looksTheSame(page, false);
});

test("a hundred at the same moment cost one picture", async ({ page }) => {
  const now = await counting(page);
  const all = people(gallery, 100);
  await open(page, { page: "Many", people: letters(all) }, { isShipped: true });
  // In how many frames of the screen they come, the browser and the machine say: in Firefox on a busy one, it was six. So here all
  // of them are unpacked first, and then they come when the test says so.
  const unpacked = await page.evaluateHandle(() => {
    const waiting: (() => void)[] = [];
    const { prototype } = HTMLImageElement;
    const { decode } = prototype;
    prototype.decode = async function later(this: HTMLImageElement) {
      await decode.call(this);
      await new Promise<void>((then) => {
        waiting.push(then);
      });
    };
    return waiting;
  });
  await quiet(page);
  const { pictures } = await now();
  const svg = (id: number): string =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><circle cx="24" cy="24" r="${id / 5}"/></svg>`;
  const src = (id: number): string => `data:image/svg+xml,${encodeURIComponent(svg(id))}`;
  await set(page, { people: all.map((one) => ({ ...one, face: { src: src(one.id), says: "" } })) });
  await expect.poll(() => unpacked.evaluate((some) => some.length)).toBe(100);
  await quiet(page);
  // This one shows the new addresses, and nothing has come yet.
  expect((await now()).pictures).toBe(pictures + 1);
  // Each comes in a turn of its own, as from a browser, and all of them before the next picture of the screen. In one and the same
  // turn, nobody would notice a page that draws once for every turn.
  await unpacked.evaluate((some) => {
    for (const come of some) {
      requestAnimationFrame(come);
    }
  });
  await there(page, 100);
  await quiet(page);
  expect((await now()).pictures).toBe(pictures + 2);
});
