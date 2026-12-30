// From page to page without loading, there and back. Whatever a browser would do by itself has to be right here as well. What goes
// wrong on the way is in going-away.spec.ts, what stands in the address in going-address.spec.ts, and what is around a page in
// going-around.spec.ts. Links in the words of a text are in going-words.spec.ts. A deploy on a real server is in going-deploy.spec.ts, and
// all of it at random in going-random.spec.ts.
import { expect, test } from "playwright/test";
import { costs, countIn, NOTHING, rests } from "./counts";
import { APP, Going, going } from "./going";
import { focus, nothingFor, stretch, wheel } from "./waits";

test.use({ viewport: { width: 900, height: 600 } });

going("a press goes there without loading, to the title, and the tab says it", async (app) => {
  const { page } = app;
  await app.link("Our week").click();
  await app.isAt("Week 1", "/week");
  await expect(page).toHaveTitle("The week of ADA");
  await expect(app.title("Week 1")).toBeFocused();
  await expect(app.link("Our week")).toHaveAttribute("aria-current", "page");
  // Enter is a press, too.
  await app.link("Dishes").press("Enter");
  await app.isAt("What do we eat tonight?", "/");
  await expect(app.title("What do we eat tonight?")).toBeFocused();
  await page.goBack();
  await app.isAt("Week 1", "/week");
  await page.goForward();
  await app.isAt("What do we eat tonight?", "/");
  expect(app.loads).toBe(0);
});

going("whatever isn't a plain press on a page of the app is the browser's", async (app) => {
  const { page } = app;
  const week = app.link("Our week");
  /** Whether the app has taken this press. By then the browser does nothing with it any more, so nobody leaves. */
  const isTaken = async (press: () => Promise<void>): Promise<boolean> => {
    const heard = await page.evaluateHandle(() => ({
      press: new Promise<boolean>((then) => {
        const over = new AbortController();
        const hear = (event: Event): void => {
          over.abort();
          then(event.defaultPrevented);
          event.preventDefault();
        };
        for (const name of ["click", "auxclick"]) {
          window.addEventListener(name, hear, { signal: over.signal });
        }
      }),
    }));
    await press();
    return heard.evaluate((all) => all.press);
  };
  for (const modifiers of [["ControlOrMeta"], ["Shift"], ["Alt"]] as const) {
    expect(await isTaken(() => week.click({ modifiers: [...modifiers] })), `${modifiers}`).toBe(
      false,
    );
  }
  expect(await isTaken(() => week.click({ button: "middle" }))).toBe(false);
  expect(await isTaken(() => app.link("Another site").click())).toBe(false);
  // It's at the same site, but no page has this address.
  expect(await isTaken(() => app.link("The kitchen").click())).toBe(false);
  for (const attribute of ["download", "target"]) {
    await week.evaluate((one, name) => one.setAttribute(name, ""), attribute);
    expect(await isTaken(() => week.click()), attribute).toBe(false);
    await week.evaluate((one, name) => one.removeAttribute(name), attribute);
  }
  await app.isAt("What do we eat tonight?", "/");
  expect(await isTaken(() => week.click())).toBe(true);
  await app.isAt("Week 1", "/week");
});

test("with Ctrl, the page opens in another tab", async ({ page, browserName }) => {
  const app = await Going.open(page);
  const opened = page.context().waitForEvent("page");
  await app.link("Our week").click({ modifiers: ["ControlOrMeta"] });
  const tab = await opened;
  // In a test, Safari's engine leaves such a tab empty, for any link of any page.
  await (browserName === "webkit" || expect(tab).toHaveTitle("The week of ADA"));
  await expect(page).toHaveTitle("Dishes");
  expect(app.mistakes).toEqual([]);
});

going("once its code has come, the next page is there before a press is over", async (app) => {
  await app.link("Our week").click();
  await app.isAt("Week 1", "/week");
  // An iPhone opens its keyboard only then.
  const there = await app.link("Dishes").evaluate((link: HTMLElement) => {
    link.click();
    const { activeElement: focused, title } = document;
    return [title, location.pathname, focused?.textContent];
  });
  expect(there).toEqual(["Dishes", "/", "What do we eat tonight?"]);
});

going("whoever goes back is where they were, also through ten pages", async (app) => {
  const { page } = app;
  const [dish, atFirst] = [app.link("Dish 15"), await app.topOf(app.link("Dish 15"))];
  await app.list.hover();
  await wheel(page, 0, 500);
  await expect.poll(() => app.topOf(dish)).toBe(atFirst - 500);
  await dish.press("Enter");
  await app.isAt("Dish 15", "/dish/15");
  const way = ["Our week", "Dishes", "Dish 1", "Our week", "Dish 1", "Dishes", "Our week"];
  const isThere = (name: string): Promise<void> =>
    expect(page).toHaveTitle({ "Our week": "The week of ADA" }[name] ?? name);
  for (const name of [...way, "Dish 1", "Dishes"]) {
    await page.getByRole("link", { name, exact: true }).first().press("Enter");
    await isThere(name);
    if (name === "Dishes") {
      expect(await app.topOf(dish)).toBe(atFirst);
    }
  }
  for (const name of ["Dish 1", ...way.slice().reverse(), "Dish 15", "Dishes"]) {
    await page.goBack();
    await isThere(name);
  }
  await expect(dish).toBeFocused();
  expect(await app.topOf(dish)).toBe(atFirst - 500);
  expect(app.loads).toBe(0);
});

going(
  "after a reload, or a page of another document, one is where one was a moment before",
  async (app) => {
    const { page } = app;
    // So nothing is written down while somebody rests, only as the page goes.
    await stretch(page, 400, 600);
    await app.link("Our week").click();
    await app.link("Dishes").click();
    const dish = app.link("Dish 15");
    const atFirst = await app.topOf(dish);
    const scroll = async (to: number): Promise<void> => {
      await app.list.hover();
      await wheel(page, 0, to);
    };
    await scroll(500);
    await expect.poll(() => app.topOf(dish)).toBe(atFirst - 500);
    await focus(dish);
    await page.reload();
    await expect(dish).toBeFocused();
    expect(await app.topOf(dish)).toBe(atFirst - 500);
    await scroll(100);
    await expect.poll(() => app.topOf(dish)).toBe(atFirst - 600);
    await app.link("The kitchen").click();
    await expect(page).toHaveTitle("The kitchen");
    await page.goBack();
    await expect.poll(() => app.topOf(dish)).toBe(atFirst - 600);
    // And all of that knows where it has come from.
    expect(await app.call(({ app: own }) => own.back())).toBe(true);
    await app.isAt("Week 1", "/week");
  },
);

going("what somebody has begun to write is there when they come back", async (app) => {
  const { page } = app;
  const draft = app.field("What do you think of it?");
  await app.link("Dish 1").first().click();
  await draft.fill("Too much salt");
  await app.link("Our week").click();
  await app.isAt("Week 1", "/week");
  await page.goBack();
  await expect(draft).toHaveValue("Too much salt");
  await draft.fill("Much too much salt");
  // Also by a link, and to the page that they are on.
  await app.link("This page").click();
  await expect(app.title("Dish 1")).toBeFocused();
  await expect(draft).toHaveValue("Much too much salt");
});

going(
  "the way out of a page leads past all steps on it, and twice at once is only once",
  async (app) => {
    const { page } = app;
    await app.link("Dish 5").press("Enter");
    await app.isAt("Dish 5", "/dish/5");
    await app.link("Our week").press("Enter");
    await app.button("The week after").click();
    await app.button("The week after").click();
    await app.isAt("Week 3", "/week?at=3");
    // The same one twice is no other place, so a browser makes one entry of it. Firefox forgets what was kept there.
    for (let times = 0; times < 2; times += 1) {
      const heard = await page.evaluateHandle(() => ({
        step: new Promise((then) => {
          window.addEventListener("popstate", then, { once: true });
        }),
      }));
      await app.link("Further down").click();
      await heard.evaluate(async (all) => {
        await all.step;
      });
      await expect(page).toHaveURL(`${APP}/week?at=3#further`);
    }
    expect(await app.call(({ app: own }) => own.back())).toBe(true);
    await app.isAt("Dish 5", "/dish/5");
    await expect(app.link("Our week")).toBeFocused();
    // A browser takes a moment for that, and by then somebody can have pressed once more.
    expect(await app.call(({ app: own }) => [own.back(), own.back()])).toEqual([true, true]);
    await app.isAt("What do we eat tonight?", "/");
    await expect(app.link("Dish 5")).toBeFocused();
    // Before that, there is nothing of this app.
    expect(await app.call(({ app: own }) => own.back())).toBe(false);
  },
);

going(
  "whoever has come from elsewhere gets another page in the place of this one",
  async (app) => {
    await expect(app.page.getByText("From elsewhere")).toBeVisible();
    const steps = await app.page.evaluate(() => history.length);
    await app.button("Close").click();
    await app.isAt("What do we eat tonight?", "/");
    expect(await app.page.evaluate(() => history.length)).toBe(steps);
  },
  "/dish/7",
  "Dish 7",
);

going("a page in the place of another one leaves no way back to that one", async (app) => {
  const { page } = app;
  await app.link("Our week").click();
  await app.isAt("Week 1", "/week");
  await app.call(({ app: own }) => own.replace("/dish/[id]", { id: 7 }));
  await app.isAt("Dish 7", "/dish/7");
  await expect(page.getByText("From /", { exact: true })).toBeVisible();
  await page.goBack();
  await app.isAt("What do we eat tonight?", "/");
});

going(
  "a page that leads elsewhere as soon as somebody comes is never seen, there and back",
  async (app) => {
    const { page } = app;
    await app.link("Our week").click();
    await app.isAt("Week 1", "/week");
    const seen = await page.evaluateHandle(() => {
      const titles: string[] = [];
      new MutationObserver(() => titles.push(document.title)).observe(document.head, {
        ...{ childList: true, subtree: true, characterData: true },
      });
      return titles;
    });
    await app.link("The old list").click();
    await app.isAt("What do we eat tonight?", "/");
    await page.goBack();
    await app.isAt("Week 1", "/week");
    expect(await seen.jsonValue()).toEqual(["Dishes", "The week of ADA"]);
  },
);
for (const [name, leave] of [
  [
    "a page",
    async (app) => {
      await app.call(({ app: own }) => own.go("/call"));
      await expect(app.page).toHaveTitle("A call");
      await app.link("Dishes").click();
    },
  ],
  [
    "a page in the place of another one",
    async (app) => {
      const { page } = app;
      await app.call(({ app: own }) => own.go("/closing"));
      await expect(page).toHaveTitle("Closing");
      await app.call(({ app: own }) => own.set(() => ({ me: null })));
      await expect(page).toHaveTitle("A call");
      await app.call(({ app: own }) => own.set(() => ({ me: "Ada" })));
    },
  ],
] as const satisfies readonly (readonly [string, (app: Going) => Promise<void>])[]) {
  going(`what ends ${name} can lead somebody elsewhere`, async (app) => {
    const { page } = app;
    // With its code there, that page comes before the one that somebody has pressed.
    await app.link("Our week").click();
    await app.isAt("Week 1", "/week");
    await leave(app);
    await app.isAt("Week 1", "/week");
    await expect(page).toHaveTitle("The week of ADA");
    // And then it stays like that.
    await nothingFor(page, 700);
    await app.isAt("Week 1", "/week");
    await expect(page).toHaveTitle("The week of ADA");
    await page.goBack();
    // Nobody has seen the page that they had pressed. So it begins at its start.
    await expect(page.getByRole("heading")).toBeFocused();
  });
}

test("a page that leads elsewhere can also be the first one", async ({ page }) => {
  const app = await Going.open(page, "/old");
  await app.isAt("What do we eat tonight?", "/");
  expect(app.mistakes).toEqual([]);
});

test("the app can send somebody elsewhere before any page is there", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("sent away", "yes"));
  const app = await Going.open(page, "/", "The week of ADA");
  await app.isAt("Week 1", "/week");
  // Nobody has been anywhere else, or even asked for that page.
  expect(await app.call(({ app: own }) => own.back())).toBe(false);
  expect(app.times("/all-")).toBe(0);
  expect(app.mistakes).toEqual([]);
});

const AGAIN: Readonly<Record<string, (app: Going) => Promise<void>>> = {
  "by its link": (app) => app.link("Dishes").click(),
  "by code": (app) => app.call(({ app: own }) => own.go("/")),
};
for (const [how, goAgain] of Object.entries(AGAIN)) {
  going(`whoever goes to the page that they are on begins it anew, ${how}`, async (app) => {
    const { page } = app;
    const dish = app.link("Dish 15");
    const [atFirst, steps] = [await app.topOf(dish), await page.evaluate(() => history.length)];
    await app.list.hover();
    await wheel(page, 0, 500);
    await expect.poll(() => app.topOf(dish)).toBe(atFirst - 500);
    await goAgain(app);
    await expect(app.title("What do we eat tonight?")).toBeFocused();
    expect(await app.topOf(dish)).toBe(atFirst);
    // Back has no step for that.
    expect(await page.evaluate(() => history.length)).toBe(steps);
    expect(app.loads).toBe(0);
  });
}

going("with another #, the page stays as it is, there and back", async (app) => {
  const { page } = app;
  const find = app.field("Find a dish");
  await find.fill("Dish 2");
  await expect(app.link("Dish 3")).toHaveCount(0);
  // Right after that, so the address hasn't heard of it yet.
  await app.link("Further down").click();
  await expect(page).toHaveURL(`${APP}/?find=Dish+2#further`);
  await expect(find).toHaveValue("Dish 2");
  await page.goBack();
  await expect(page).toHaveURL(`${APP}/?find=Dish+2`);
  await expect(find).toHaveValue("Dish 2");
  await expect(app.link("Dish 20")).toBeVisible();
  expect(app.loads).toBe(0);
});

going(
  "with another #, a page that isn't in the table stays as it is, too",
  async (app) => {
    const { page } = app;
    await app.button("Guests").click();
    const who = page.getByText("Ada", { exact: true });
    const isStill = async (hash: string): Promise<void> => {
      await app.isAt("There is nothing here", `/help/a/b${hash}`);
      await expect(who).toBeVisible();
      // By then, the page has written into this entry that it's one of ours.
      await expect.poll(async () => JSON.stringify(await app.state())).toContain("quickdraw-page");
    };
    await app.link("Further down").click();
    await isStill("#further");
    await page.goBack();
    await isStill("");
    await page.goForward();
    await isStill("#further");
    expect(app.loads).toBe(0);
    // It's still a way in between: Back leads out of it to the page before.
    await app.link("Our week").click();
    await app.isAt("Week 1", "/week");
    expect(await app.call(({ app: own }) => own.back())).toBe(true);
    await isStill("#further");
  },
  "/help/a/b",
  "Not found",
);

going(
  "an address that begins with two slashes leads nobody to another site",
  async (app) => {
    const { page } = app;
    await expect(app.link("This page")).toHaveAttribute("href", "/x/elsewhere.test");
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", "/x/elsewhere.test");
    await app.link("Dish 1").click();
    await expect(page.getByText("From /x/elsewhere.test")).toBeVisible();
    await page.goBack();
    await expect(app.title("There is nothing here")).toBeVisible();
    expect(app.loads).toBe(0);
  },
  "//x/elsewhere.test",
  "Not found",
);

test("an entry that another app has made is loaded for real, and what others keep there stays", async ({
  page,
}) => {
  const app = new Going(page);
  await app.serve();
  // First there was another app at the same addresses, and that one went on without loading, too.
  await page.goto(`${APP}/kitchen`);
  await page.evaluate(() => {
    history.pushState({ theirs: 1 }, "", "/kitchen/pans");
    history.pushState({ theirs: 2 }, "", "/");
  });
  await page.reload();
  await app.isAt("What do we eat tonight?", "/");
  await expect
    .poll(async () => Object.keys(await app.state()))
    .toEqual(["theirs", "quickdraw-page"]);
  await focus(app.link("Dish 5"));
  await expect.poll(async () => JSON.stringify(await app.state())).toContain("All dishes");
  expect((await app.state())["theirs"]).toBe(2);
  app.loads = 0;
  await page.goBack();
  await expect(page).toHaveURL(`${APP}/kitchen/pans`);
  await app.title("There is nothing here").waitFor();
  expect(app.loads).toBe(1);
});

going("what others keep with an address stays with its page", async (app) => {
  const { page } = app;
  const over = (): Promise<unknown> => app.state().then((all) => all["quickdraw-over"]);
  for (const how of ["replace", "go"] as const) {
    await app.call(({ app: own }) => own.go("/over"));
    await expect(page.getByText("A board lies over it")).toBeVisible();
    await expect.poll(over).toBe(true);
    await (how === "go"
      ? app.link("Our week").click()
      : app.call(({ app: own }) => own.replace("/week")));
    await app.isAt("Week 1", "/week");
    // The board would go back by itself, if it still stood there.
    await nothingFor(page, 300);
    await app.isAt("Week 1", "/week");
    expect(await over()).toBeUndefined();
  }
});

test("what another version of the app has kept with an address harms nobody", async ({ page }) => {
  for (const kept of [
    { id: "x", from: "/week" },
    { id: "x", from: "/week", out: "1" },
    { id: "x", from: 5, out: 1 },
    "x",
  ]) {
    await page.addInitScript((one) => history.replaceState({ "quickdraw-page": one }, ""), kept);
    const app = await Going.open(page, "/dish/5", "Dish 5");
    await expect(page.getByText("From elsewhere")).toBeVisible();
    await app.button("Close").click();
    await app.isAt("What do we eat tonight?", "/");
    expect([app.loads, app.mistakes]).toEqual([0, []]);
  }
});

going("what lies above the page takes the first step back", async (app) => {
  const { page } = app;
  await app.field("Find a dish").fill("Dish 2");
  await expect(page).toHaveURL(`${APP}/?find=Dish+2`);
  // As a board does that fills the window (src/web/board/back.ts).
  await page.evaluate(() => history.pushState({ ...history.state, "quickdraw-over": true }, ""));
  await focus(app.link("Dish 20"));
  await page.goBack();
  await expect(page).toHaveURL(`${APP}/?find=Dish+2`);
  await expect(app.link("Dish 20")).toBeFocused();
  await expect(app.field("Find a dish")).toHaveValue("Dish 2");
  expect(app.loads).toBe(0);
});

for (const mode of ["open", "closed"] as const) {
  test(`all of it works in a shadow root that is ${mode}`, async ({ page }) => {
    await page.addInitScript((home) => Object.assign(window, { home }), mode);
    const app = new Going(page);
    await app.serve();
    await page.goto(APP);
    await expect(page).toHaveTitle("Dishes");
    app.loads = 0;
    const press = async (name: string): Promise<void> => {
      // Nobody gets into a closed one but the app itself. So this looks where the link is, and presses there.
      const [x, y] = await page.evaluate((words) => {
        const { root } = window as unknown as { root: HTMLElement };
        const link = [...root.querySelectorAll("a")].find((one) => one.textContent === words);
        const { left, top, width, height } = link?.getBoundingClientRect() ?? new DOMRect();
        return [left + width / 2, top + height / 2] as const;
      }, name);
      await page.mouse.click(x, y);
    };
    await press("Our week");
    await expect(page).toHaveURL(`${APP}/week`);
    await expect(page).toHaveTitle("The week of ADA");
    const focused = await page.evaluate(() => {
      const { root } = window as unknown as { root: HTMLElement };
      return (root.getRootNode() as ShadowRoot).activeElement?.textContent;
    });
    expect(focused).toBe("Week 1");
    await page.goBack();
    await expect(page).toHaveTitle("Dishes");
    expect([app.loads, ...app.mistakes]).toEqual([0]);
  });
}

going(
  "what a phone shares is the page that is there, and not the one that was loaded",
  async (app) => {
    const shared = app.page.locator('link[rel="canonical"]');
    await expect(shared).toHaveAttribute("href", "/week?at=2");
    await app.button("The week after").click();
    await expect(shared).toHaveAttribute("href", "/week?at=3");
    // What somebody else has put into the address is no part of the page, but it stays there.
    await expect(app.page).toHaveURL(`${APP}/week?from=mail&at=3`);
    await app.link("Dish 1").click();
    await expect(shared).toHaveAttribute("href", "/dish/1");
  },
  "/week?from=mail&at=2",
  "The week of ADA",
);

test("another page is one picture, and nothing runs once its address says what one looks at", async ({
  page,
}) => {
  await countIn(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const app = await Going.open(page);
  // By then, the code of both is there, and so are their letters.
  await app.link("Our week").press("Enter");
  await app.isAt("Week 1", "/week");
  await app.link("Dishes").press("Enter");
  await app.isAt("What do we eat tonight?", "/");
  await rests(page);
  await costs(page, () => app.link("Our week").press("Enter"), { pictures: 1 });
  await costs(page, () => page.goBack(), { pictures: 1 });
  await app.field("Find a dish").fill("Dish 2");
  // The browser writes that down half a second later, and one sees nothing of it.
  await rests(page);
  await costs(page, () => expect(page).toHaveURL(/find=Dish/), NOTHING);
  const writes = await app.countWrites();
  await costs(page, () => nothingFor(page, 1500), NOTHING);
  expect(await writes()).toBe(0);
});
