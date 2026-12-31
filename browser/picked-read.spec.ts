// What one reads in a day, a time and a color: in each language, where there is little room, with large letters, on a phone, before the
// script has come, and after somebody has had the page translated.
import { expect, type Locator, type Page, test } from "playwright/test";
import { setLetters, USUAL } from "./letter-size";
import {
  always,
  at,
  born,
  expectHeard,
  expectRead,
  expectSilence,
  ink,
  name,
  open,
  play,
  readOn,
  set,
  SIZE,
  start,
  typeDay,
} from "./picked";
import { WAYS } from "./translating";
import { focus } from "./waits";

test.use({ viewport: SIZE });

/** Whether all words on a field have room there. */
const hasRoom = (field: Locator): Promise<boolean> =>
  field.evaluate((one) => {
    const words = one.nextElementSibling?.firstElementChild as HTMLElement;
    return words.scrollWidth <= words.clientWidth;
  });

for (const [locale, timezoneId, day, time] of [
  ["de-DE", "Europe/Berlin", "12. März 2027", "18:30"],
  // There, it's still the day before when it's midnight in Greenwich.
  ["en-GB", "Pacific/Pago_Pago", "12 March 2027", "18:30"],
  ["en-US", "America/Los_Angeles", "March 12, 2027", "6:30 PM"],
  // And there, it's the next one at noon.
  ["ja-JP", "Pacific/Kiritimati", "2027年3月12日", "18:30"],
] as const) {
  test.describe(`in ${locale}, and in ${timezoneId}`, () => {
    test.use({ locale, timezoneId });
    always("one reads a day as one writes it, and code gets the same from all", async (page) => {
      await start(page).fill("2027-03-12");
      await at(page).fill("18:30");
      // Clocks went by the sun in those days, and no two towns had the same time.
      await born(page).fill("1815-12-10");
      await expectHeard(page, ["start 2027-03-12", "at 18:30", "born 1815-12-10"]);
      await focus(name(page));
      await expectRead(start(page), day);
      await expectRead(at(page), time);
      await expect(born(page).locator("+ *")).toHaveText(/1815.*10|10.*1815/);
    });
  });
}

/** Gives a page so much room, and says what one reads in it then. All of it has to have room. */
async function expectIn(page: Page, wide: number, words: string): Promise<void> {
  await page.evaluate((to) => {
    (document.getElementById("app") as HTMLElement).style.width = `${to}px`;
  }, wide);
  await expectRead(start(page), words);
  for (const field of [start(page), born(page), at(page), ink(page)]) {
    expect(await hasRoom(field), `${await readOn(field)} in ${wide}`).toBe(true);
  }
}
always("a day has fewer letters where it has less room", async (page) => {
  await set(page, { start: "2027-09-30", born: "1990-12-24", at: "18:30", ink: "#2155c4" });
  await expectIn(page, 400, "September 30, 2027");
  await expectIn(page, 190, "Sep 30, 2027");
  await expectIn(page, 160, "9/30/2027");
  await expectIn(page, 400, "September 30, 2027");
});

always("on paper, each row of a long list says its day", async (page) => {
  const guests = Array.from({ length: 1100 }, (_, k) => `Guest ${k}`);
  await set(page, { guests, comes: "2027-03-12" });
  const days = page.getByLabel("Comes on", { exact: true });
  await expectRead(days.first(), "March 12, 2027");
  expect(await days.count()).toBeLessThan(200);
  const read = await page.evaluate(() => {
    dispatchEvent(new Event("beforeprint"));
    // Now the browser takes the page as it is. Most rows have only come for this, and there is no time to wait for anything.
    return [...document.querySelectorAll<HTMLElement>(".r .p>span")].map((words) =>
      getComputedStyle(words).visibility === "visible" ? words.textContent : "nothing",
    );
  });
  expect(read).toEqual(guests.map(() => "March 12, 2027"));
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await expect.poll(() => days.count()).toBeLessThanOrEqual(200);
  // And so does each one to which somebody scrolls.
  await page.locator(".v").evaluate((view) => {
    view.scrollTop = view.scrollHeight;
  });
  await expect(page.getByText("Guest 1099", { exact: true })).toBeVisible();
  await expectRead(days.last(), "March 12, 2027");
  await expect(days.last()).toHaveAttribute("type", "date");
});

always("code can ask for something else meanwhile", async (page) => {
  await set(page, { asks: "Any day in March" });
  await expectRead(start(page), "Any day in March (hint)");
  await set(page, { start: "2027-03-12", asks: undefined });
  await expectRead(start(page), "March 12, 2027");
  await set(page, { start: "" });
  await expectRead(start(page), "Choose a day (hint)");
});

always("so it has with larger letters, and then those get smaller again", async (page) => {
  const size = (): Promise<string> => born(page).evaluate((one) => getComputedStyle(one).fontSize);
  const before = await size();
  await setLetters(page, USUAL * 2);
  await expect.poll(size).toBe(`${Number.parseFloat(before) * 2}px`);
  await expectIn(page, 400, "Choose a day (hint)");
  await set(page, { start: "2027-09-30", born: "1990-12-24", at: "18:30", ink: "#2155c4" });
  await expectIn(page, 400, "September 30, 2027");
  await expectIn(page, 300, "Sep 30, 2027");
  await expectIn(page, 190, "9/30/2027");
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true, isMobile: true });
  test.skip(({ browserName }) => browserName === "firefox", "it can't stand in for a phone");
  always("a phone has no parts of a day to type, so one always reads our words", async (page) => {
    await start(page).tap();
    await expect(start(page)).toBeFocused();
    await expectRead(start(page), "Choose a day (hint)");
    // One doesn't see the element, so the ring is around what lies on it.
    await expect(start(page).locator("+ *")).toHaveCSS("outline-style", "solid");
    // The wheel of a phone says each day that comes by.
    for (const day of ["2027-03-12", "2027-03-13"]) {
      await start(page).fill(day);
      await expectHeard(page, [`start ${day}`]);
    }
    await expect(start(page)).toBeFocused();
    await expectRead(start(page), "March 13, 2027");
    await set(page, { start: "" });
    await expectRead(start(page), "Choose a day (hint)");
    // From a field with words, a press on a button takes nobody away, because the keys would go down. There are none here.
    await page.getByRole("button", { name: "Save" }).tap();
    await expectHeard(page, ["save ", "start left"]);
    await expect(start(page)).not.toBeFocused();
  });
});

for (const isPlain of [false, true]) {
  const who = `drawn by the ${isPlain ? "browser" : "engine"}`;
  test(`a day stands in the HTML of a build, and one can read it before the script comes (${who})`, async ({
    page,
  }) => {
    const all = { start: "2027-03-12", at: "18:30", ink: "#2155c4" };
    await open(page, isPlain, { isAhead: true, start: all });
    // No build knows how somebody writes a day. So the browser says it, until the script knows better.
    await expectRead(start(page), "the browser's own");
    await expectRead(at(page), "the browser's own");
    await expectRead(ink(page), "#2155c4");
    await expectRead(born(page), "Your birthday (hint)");
    await play(page, isPlain);
    await expectRead(start(page), "March 12, 2027");
    await expectRead(at(page), "6:30 PM");
    await expectRead(ink(page), "#2155c4");
    await expectRead(born(page), "Your birthday (hint)");
    await expectSilence(page);
  });
  test(`what somebody chooses before the script comes is what code hears first (${who})`, async ({
    page,
    browserName,
  }) => {
    await open(page, isPlain, { isAhead: true });
    await ink(page).fill("#2155c4");
    await focus(start(page));
    await typeDay(page, browserName, "03", "12", "2027");
    await focus(born(page));
    // The hint would lie on what they have typed.
    await expectRead(start(page), "the browser's own");
    await typeDay(page, browserName, "05", "17");
    await play(page, isPlain);
    await expectHeard(page, ["start 2027-03-12", "ink #2155c4"]);
    await expectRead(start(page), "March 12, 2027");
    await expectRead(ink(page), "#2155c4");
    // Whoever is in the middle of a day goes on with it.
    await expect(born(page)).toBeFocused();
    await typeDay(page, browserName, ...(browserName === "webkit" ? ["", "1990"] : ["1990"]));
    await expectHeard(page, ["born 1990-05-17"]);
  });
  test(`and so is a year that somebody has left in the middle by then (${who})`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === "firefox", "It has no day before all of its year is there");
    await open(page, isPlain, { isAhead: true });
    await focus(start(page));
    await typeDay(page, browserName, "03", "12", "27");
    await focus(born(page));
    await play(page, isPlain);
    await expectHeard(page, ["start 0027-03-12"]);
  });
}

for (const [how, translate] of Object.entries(WAYS)) {
  test(`one still reads what one chooses on a page that somebody translates ${how}`, async ({
    page,
  }) => {
    await open(page, false, { start: { start: "2027-03-12" } });
    // Their names are in the other language by then.
    const field = (type: string, k = 0): Locator => page.locator(`input[type=${type}]`).nth(k);
    const [first, second, time] = [field("date"), field("date", 1), field("time")];
    await expectRead(first, "March 12, 2027");
    await page.evaluate(translate);
    await expect(page.locator("canvas")).toBeHidden();
    await expectRead(first, "«March 12, 2027»");
    await expectRead(second, "«Your birthday» (hint)");
    // It has a bit less room, and says the same.
    await page.evaluate(() => {
      (document.getElementById("app") as HTMLElement).style.width = "390px";
    });
    await expect
      .poll(() => first.evaluate(({ offsetWidth }: HTMLElement) => offsetWidth))
      .toBe(366);
    await expectRead(first, "«March 12, 2027»");
    // What is new comes from us, and all else stays as somebody has translated it.
    await second.fill("1990-05-17");
    await expectHeard(page, ["born 1990-05-17"]);
    await focus(page.getByRole("button").first());
    await expectRead(second, "May 17, 1990");
    await set(page, { start: "2027-04-01" });
    await expectRead(first, "April 1, 2027");
    await expectRead(time, "«Choose a time» (hint)");
  });
}
