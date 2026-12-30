// What stands behind the `?` of an address: it says what somebody looks at on a page. The page changes at once, and the address once
// they rest. Only a step is something that Back takes back.
import { expect, test } from "playwright/test";
import { APP, type Going, going } from "./going";
import type { Shown } from "./going-app";
import { nothingFor, stretch } from "./waits";

test.use({ viewport: { width: 900, height: 600 } });

going("a search is in the address once somebody rests, and no step of its own", async (app) => {
  const { page } = app;
  await app.link("Our week").click();
  await app.link("Dishes").click();
  const find = app.field("Find a dish");
  await find.pressSequentially("Dish 2");
  await expect(app.link("Dish 3")).toHaveCount(0);
  await app.isAt("What do we eat tonight?", "/?find=Dish+2");
  // Whoever opens that address sees the same.
  await page.reload();
  await expect(find).toHaveValue("Dish 2");
  await expect(app.link("Dish 20")).toBeVisible();
  await expect(app.link("Dish 3")).toHaveCount(0);
  await find.fill("");
  await expect(page).toHaveURL(`${APP}/`);
  await page.goBack();
  await app.isAt("Week 1", "/week");
});

going("a step is one that Back takes back, and Forward brings it again", async (app) => {
  const { page } = app;
  await app.link("Our week").click();
  const [note, after] = [app.field("A note"), app.button("The week after")];
  await note.fill("Two guests on Friday");
  await after.click();
  await after.click();
  await app.isAt("Week 3", "/week?at=3");
  // It's still the same page, so whoever presses goes on right there. After a reload as well, once they have rested.
  await expect(after).toBeFocused();
  await expect.poll(async () => JSON.stringify(await app.state())).toContain("After");
  for (const [does, title, address] of [
    ["goBack", "Week 2", "/week?at=2"],
    ["goBack", "Week 1", "/week"],
    ["goForward", "Week 2", "/week?at=2"],
    ["goForward", "Week 3", "/week?at=3"],
  ] as const) {
    await page[does]();
    await app.isAt(title, address);
    await expect(note).toHaveValue("Two guests on Friday");
  }
  expect(app.loads).toBe(0);
});

going(
  "a page in the place of a step gets its live data each time that somebody comes",
  async (app) => {
    const { page } = app;
    const hint = page.getByText("Ask again in May");
    await app.call(({ app: own }) => own.go("/week", { at: 4 }));
    await app.button("The week after").click();
    await app.isAt("There is nothing here", "/week?at=5");
    await expect(hint).toBeVisible();
    // Its entry knows by now where somebody was, so this time it's shown at that place.
    await expect.poll(async () => JSON.stringify(await app.state())).toContain('"at"');
    await page.goBack();
    await app.isAt("Week 4", "/week?at=4");
    await page.goForward();
    await app.isAt("There is nothing here", "/week?at=5");
    await expect(hint).toBeVisible();
  },
);

going("whoever types for long changes the address once", async (app) => {
  const { page } = app;
  const find = app.field("Find a dish");
  await find.focus();
  // The focus is something that the browser keeps, too.
  await expect.poll(async () => JSON.stringify(await app.state())).toContain("Find");
  const writes = await app.countWrites();
  await page.evaluate(() => {
    const field = document.activeElement as HTMLInputElement;
    for (let k = 1; k <= 150; k += 1) {
      field.value = "x".repeat(k);
      field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }
  });
  await expect(page).toHaveURL(`${APP}/?find=${"x".repeat(150)}`);
  await nothingFor(page, 1000);
  expect(await writes()).toBe(1);
});

going(
  "whoever types and loads the page again at once still knows where they came from",
  async (app) => {
    const { page } = app;
    await app.link("Our week").click();
    await app.link("Dishes").click();
    await stretch(page, 400, 600);
    await app.field("Find a dish").fill("Dish 2");
    // With another address at that moment, Chrome and Safari would forget all that they have kept there.
    await page.reload();
    await expect(app.link("Dish 3")).toBeVisible();
    expect(await app.call(({ app: own }) => own.back())).toBe(true);
    await app.isAt("Week 1", "/week");
  },
);

for (const [name, begin, most] of [
  [
    "changes something on the page",
    ({ page }: Going) =>
      page.evaluate(() => {
        const { app } = window as unknown as Shown;
        window.setInterval(() => app.set(({ isOpen }) => ({ isOpen: !isOpen })), 100);
      }),
    0,
  ],
  [
    "scrolls a list",
    ({ list }: Going) =>
      list.evaluate((view) => {
        window.setInterval(() => view.scrollBy(0, view.scrollTop > 100 ? -100 : 5), 100);
      }),
    // Where somebody is on the page gets into its entry as well, but not each time.
    2,
  ],
] as const) {
  going(`a search gets into the address, although live data ${name} all the time`, async (app) => {
    const { page } = app;
    await begin(app);
    const find = app.field("Find a dish");
    await find.fill("Dish");
    await expect(page).toHaveURL(`${APP}/?find=Dish`);
    const writes = await app.countWrites();
    await nothingFor(page, 3000);
    expect(await writes()).toBeLessThanOrEqual(most);
    await page.reload();
    await expect(find).toHaveValue("Dish");
  });
}

going(
  "the address still follows a page whose entry somebody else has written anew",
  async (app) => {
    const { page } = app;
    await app.link("Our week").click();
    await app.isAt("Week 1", "/week");
    /** As many who help with a sign-in tidy up behind themselves. */
    const tidy = (): Promise<void> =>
      page.evaluate(() => history.replaceState({}, "", location.pathname));
    await tidy();
    await app.button("The week after").click();
    await app.isAt("Week 2", "/week?at=2");
    await app.button("The week after").click();
    await app.isAt("Week 3", "/week?at=3");
    await page.goBack();
    await app.isAt("Week 2", "/week?at=2");
    await page.goBack();
    await app.isAt("Week 1", "/week");
    // The browser makes an entry for another # by itself, and nothing stands in that one either.
    await tidy();
    await app.link("Further down").click();
    await expect(page).toHaveURL(`${APP}/week#further`);
    await app.button("The week after").click();
    await app.isAt("Week 2", "/week?at=2");
    expect(await app.call(({ app: own }) => own.back())).toBe(true);
    await app.isAt("What do we eat tonight?", "/");
    // Nobody writes anything into it any more by then.
    await nothingFor(page, 1000);
    await tidy();
    // Whoever has signed in is somebody else now. With that, the entry is ours again.
    await app.call(({ app: own }) => own.set(() => ({ me: "Ben" })));
    await expect.poll(async () => Object.keys(await app.state())).toEqual(["quickdraw-page"]);
    await tidy();
    await app.field("Find a dish").fill("Dish 2");
    await app.isAt("What do we eat tonight?", "/?find=Dish+2");
    expect(app.loads).toBe(0);
  },
);

for (const [steps, back, isAnew] of [
  [30, 20, false],
  [60, 0, false],
  [60, 20, false],
  [60, 20, true],
] as const) {
  const name = `${steps} steps${back ? `, ${back} back` : ""}${isAnew ? " and a reload" : ""}`;
  going(`a page still has its way out after ${name}`, async (app) => {
    const { page } = app;
    await app.link("Dish 5").click();
    await app.isAt("Dish 5", "/dish/5");
    await app.button("The next picture").evaluate(async (button: HTMLElement, times) => {
      for (let left = times; left > 0; left -= 1) {
        button.click();
        await new Promise((then) => {
          setTimeout(then, 10);
        });
      }
    }, steps);
    if (back) {
      await page.evaluate(async (by) => {
        const popped = new Promise((then) => {
          window.addEventListener("popstate", then, { once: true });
        });
        history.go(-by);
        await popped;
      }, back);
    }
    expect(app.loads).toBe(0);
    if (isAnew) {
      await page.reload();
      await app.title("Dish 5").waitFor();
    }
    // A browser has forgotten the list by then, if it only keeps fifty entries.
    await app.button("Close").click();
    await app.isAt("What do we eat tonight?", "/");
    if (steps < 50) {
      await page.goForward();
      await app.isAt("Dish 5", "/dish/5");
    }
  });
}

for (const [name, isLoud] of [
  ["it says so, as Safari does", true],
  ["it says nothing, as Chrome does", false],
] as const) {
  going(`when the browser has had enough of new addresses, all goes on: ${name}`, async (app) => {
    const { page } = app;
    await app.link("Our week").click();
    await app.isAt("Week 1", "/week");
    await page.evaluate((throws) => {
      const refuse = (): void => {
        if (throws) {
          throw new DOMException("more than 100 times per 10 seconds", "SecurityError");
        }
      };
      Object.assign(history, { pushState: refuse, replaceState: refuse });
    }, isLoud);
    await app.button("The week after").click();
    await app.isAt("Week 2", "/week");
    await nothingFor(page, 700);
    // Nobody does anything any more, and the address still gets right as soon as it can.
    await page.evaluate(() => {
      Reflect.deleteProperty(history, "pushState");
      Reflect.deleteProperty(history, "replaceState");
    });
    await app.isAt("Week 2", "/week?at=2");
    await page.goBack();
    await app.isAt("What do we eat tonight?", "/");
    // Nor is anything loaded for a link with another #, and its entry hears of the page later, too.
    await page.evaluate((throws) => {
      history.replaceState = () => {
        if (throws) {
          throw new DOMException("more than 100 times per 10 seconds", "SecurityError");
        }
      };
    }, isLoud);
    const find = app.field("Find a dish");
    await app.link("Further down").click();
    await expect(page).toHaveURL(`${APP}/#further`);
    await find.fill("Dish 2");
    await nothingFor(page, 700);
    await expect(page).toHaveURL(`${APP}/#further`);
    await page.evaluate(() => Reflect.deleteProperty(history, "replaceState"));
    await expect(page).toHaveURL(`${APP}/?find=Dish+2#further`);
    await expect(find).toHaveValue("Dish 2");
    expect(app.loads).toBe(0);
  });
  going(`and another page is loaded for real then: ${name}`, async (app) => {
    const { page } = app;
    await page.evaluate((throws) => {
      history.pushState = () => {
        if (throws) {
          throw new DOMException("more than 100 times per 10 seconds", "SecurityError");
        }
      };
    }, isLoud);
    await app.link("Our week").click();
    await app.isLoadedAt("Week 1", "/week");
    expect(app.loads).toBe(1);
    await page.goBack();
    await app.isAt("What do we eat tonight?", "/");
  });
}
