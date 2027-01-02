// Somebody has a theme for their whole computer, with a few colors that they can tell apart. A browser takes all of ours away
// then, and all shadows, and our edges are shadows. One still has to see where a button ends, and what somebody has chosen.
import { expect, type Locator, type Page, test } from "playwright/test";
import { goAside, LOOKS, MOMENTS, openLook } from "./looks";
import { openPage } from "./pages";

/** Each box that somebody can use or that lies on top, and whether one sees where it ends. */
const edges = (page: Page): Promise<readonly string[]> =>
  page.locator("#app :is(button,input,textarea,.o>*)").evaluateAll((all) =>
    all
      .filter(
        (one) =>
          one.checkVisibility() && one.getAttribute("role") !== "switch" && one.className !== "e",
      )
      .map((one) => {
        const { outlineStyle, outlineWidth, backgroundImage } = getComputedStyle(one);
        const isSeen = outlineStyle === "solid" && Number.parseFloat(outlineWidth) >= 1;
        const says = one.getAttribute("aria-label") ?? one.textContent ?? one.className;
        return `${says}: ${isSeen ? "" : "no "}edge${backgroundImage === "none" ? "" : ", and colors"}`;
      }),
  );

for (const look of LOOKS) {
  for (const light of ["light", "dark"] as const) {
    test(`one sees where everything ends in ${look}, also in a theme of one's own (${light})`, async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors: "active" });
      for (const moment of MOMENTS) {
        await openLook(page, { look, light, moment }, true);
        const all = await edges(page);
        expect(all.length, moment.name).toBeGreaterThan(1);
        expect(
          all.filter((one) => !one.endsWith(": edge")),
          moment.name,
        ).toEqual([]);
      }
    });
  }
}

test("one sees where a day ends, what is only a hint in it, and which color somebody has chosen", async ({
  page,
}) => {
  await openPage(page, "settings/Away");
  await page.emulateMedia({ forcedColors: "active" });
  await expect(page.locator("#page canvas")).toBeHidden();
  const field = (type: string): Locator => page.locator(`#page input[type=${type}]`).first();
  await field("date").fill("2027-03-12");
  await field("color").fill("#2155c4");
  await goAside(page);
  const seen = await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "GrayText";
    document.body.append(probe);
    const gray = getComputedStyle(probe).color;
    probe.remove();
    return [...document.querySelectorAll<HTMLInputElement>("#page input")].map((one) => {
      const box = one.parentElement as HTMLElement;
      const read = one.nextElementSibling as HTMLElement;
      const { outlineStyle } = getComputedStyle(box);
      const { color } = getComputedStyle(read.firstElementChild as Element);
      const round = getComputedStyle(read, "::after").backgroundColor;
      return [
        one.type,
        `${outlineStyle} edge`,
        color === gray ? "a hint" : "words",
        ...(one.type === "color" ? [round] : []),
      ].join(", ");
    });
  });
  const none = "rgba(0, 0, 0, 0)";
  expect(seen).toEqual([
    ...["date, solid edge, words", "date, solid edge, a hint", "time, solid edge, a hint"],
    ...["color, solid edge, words, rgb(33, 85, 196)", "date, solid edge, a hint"],
    // Nobody can choose there.
    ...["date, solid edge, a hint", `color, solid edge, a hint, ${none}`],
  ]);
});

test("one sees whether a switch is on, and what nobody can use", async ({ page }) => {
  await openPage(page, "settings/Settings");
  // From here on, the browser draws the page.
  await page.emulateMedia({ forcedColors: "active" });
  await expect(page.locator("#page canvas")).toBeHidden();
  await goAside(page);
  const { switches, ticks, theme } = await page.evaluate(() => {
    const colorOf = (name: string): string => {
      const probe = document.createElement("i");
      probe.style.color = name;
      document.body.append(probe);
      const { color } = getComputedStyle(probe);
      probe.remove();
      return color;
    };
    return {
      theme: {
        ...{ off: colorOf("Canvas"), on: colorOf("Highlight"), knob: colorOf("CanvasText") },
        ...{ knobOn: colorOf("HighlightText"), dead: colorOf("GrayText") },
      },
      switches: [...document.querySelectorAll<HTMLElement>("#page [role=switch]")].map((one) => [
        one.textContent,
        getComputedStyle(one, "::before").backgroundColor,
        getComputedStyle(one, "::after").backgroundColor,
        getComputedStyle(one).color,
      ]),
      ticks: [
        ...document.querySelectorAll<HTMLLabelElement>("#page label:has(>input[type=checkbox])"),
      ].map((one) => [
        one.textContent,
        getComputedStyle(one, "::before").backgroundColor,
        getComputedStyle(one, "::after").backgroundColor,
        getComputedStyle(one).color,
      ]),
    };
  });
  const { off, on, knob, knobOn, dead } = theme;
  expect(off).not.toBe(on);
  expect(switches.map(([name, track, own]) => [name, track, own])).toEqual([
    ["Mute", on, knobOn],
    ["Louder at night", off, knob],
    ["Buzz", on, knobOn],
    ["Blink", off, knob],
  ]);
  const inks = Object.fromEntries(switches.map(([name, , , ink]) => [name, ink]));
  expect([inks["Buzz"], inks["Blink"]]).toEqual([dead, dead]);
  expect([inks["Mute"], inks["Louder at night"]]).not.toContain(dead);
  const byTick = Object.fromEntries(
    ticks.map(([name, box, mark, ink]) => [name, [box, mark, ink]]),
  );
  expect(byTick["Packed"]?.slice(0, 2)).toEqual([on, knobOn]);
  expect(byTick["Terms"]?.[0]).toBe(off);
  expect(byTick["Locked"]).toEqual([on, dead, dead]);
});
