// The words of arrows in the window. Where there is room for them at all, `#board/words-on-arrows` says.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { anyBoard } from "#board/boards";
import { widths } from "#board/fixture";
import { center, common, type Point, type Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { onPane, rectOnPane } from "#board/view";
import { arrowNear, seenAt, wordsSeen } from "#web/board/arrow-words";
import { leadsSeen } from "#web/board/arrows";
import { surfaceWith } from "#web/board/fixture";
import type { Surface } from "#web/board/surface";
import { titleLetters, titlesOn } from "#web/board/titles";

const APP = readFileSync(new URL("../../board/app.txt", import.meta.url), "utf8");
/** The whole app, with the mouse on its back end. */
function appAt(zoom: number): Surface {
  const surface = surfaceWith(APP);
  const at = surface.sheetNamed("Back end")?.at ?? [0, 0];
  surface.view = { x: at[0] + 750, y: at[1] + 320, zoom };
  surface.below = "Back end";
  return surface;
}
const isInside = (name: string): boolean =>
  name.split(" -> ").every((path) => path.startsWith("Back end."));
/** The words of the back end's own arrows. */
const backIn = (surface: Surface): readonly (readonly [string, Rect])[] =>
  [...wordsSeen(surface)].filter(([name]) => isInside(name));

it("shows the words of all arrows of a back end from as near as one reads it", () => {
  const surface = appAt(1);
  const all = leadsSeen(surface).filter(({ name }) => isInside(name));
  expect(all).toHaveLength(23);
  expect(backIn(surface).map(([name]) => name)).toEqual(all.map(({ name }) => name));
  // From far away there are only lines.
  surface.view = { ...surface.view, zoom: 0.25 };
  expect(wordsSeen(surface).size).toBe(0);
});

it("leaves words on their arrow while the view moves, and wherever else the mouse goes", () => {
  const surface = appAt(1);
  const placesNow = (): readonly (readonly [string, number, number])[] =>
    backIn(surface).map(([name, { x, y }]) => [name, Math.round(x), Math.round(y)]);
  const before = placesNow();
  surface.view = { ...surface.view, x: surface.view.x + 70, y: surface.view.y - 30 };
  expect(placesNow()).toEqual(before.map(([name, x, y]) => [name, x - 70, y + 30]));
  // On another page there are other arrows, and those take no place away.
  const now = placesNow();
  surface.below = "Your chats";
  expect(leadsSeen(surface).length).toBeGreaterThan(23);
  expect(placesNow()).toEqual(now);
});

it("shows words without room only while the hand means their arrow", () => {
  const surface = appAt(0.5);
  const without = leadsSeen(surface).find(({ name }) => !wordsSeen(surface).has(name))?.name;
  expect(without).toBeDefined();
  const others = [...wordsSeen(surface)];
  for (const what of ["hovered", "led"] as const) {
    surface[what] = without;
    expect(wordsSeen(surface).get(without ?? "")).toBeDefined();
    // Nobody else makes room for them.
    expect(others.every(([name, rect]) => wordsSeen(surface).get(name)?.x === rect.x)).toBe(true);
    surface[what] = undefined;
    expect(wordsSeen(surface).has(without ?? "")).toBe(false);
  }
});

it("finds an arrow by its words, and by the nearest line", () => {
  const surface = appAt(1);
  for (const { name, piece } of leadsSeen(surface).filter((lead) => isInside(lead.name))) {
    const words = wordsSeen(surface).get(name) as Rect;
    const [middle, line] = [
      [center(words, 0), center(words, 1)],
      onPane(surface.view, surface.pane, [center(piece, 0), center(piece, 1)]),
    ] as [Point, Point];
    expect(arrowNear(surface, middle, 0)).toBe(name);
    // Whoever types there does it where the words stand.
    const field = seenAt(surface, name) as Rect;
    expect([center(field, 0), center(field, 1)].map(Math.round)).toEqual(middle.map(Math.round));
    // Some lines are only a few pixels apart. It's the nearest one all the same, unless words lie there.
    const isBelowWords = [...wordsSeen(surface).values()].some(
      ({ x, y, wide, high }) =>
        Math.abs(line[0] - x - wide / 2) <= wide / 2 + 2 &&
        Math.abs(line[1] - y - high / 2) <= high / 2 + 2,
    );
    expect(isBelowWords || arrowNear(surface, line, 12) === name, name).toBe(true);
  }
  // Where a box can be taken, a line can't. And nothing is far away from everything.
  expect(arrowNear(surface, [5, 5], 12)).toBeUndefined();
});

it("means the arrow whose words lie on top, where those of two cover each other", () => {
  const surface = appAt(0.5);
  let count = 0;
  for (const { name } of leadsSeen(surface).filter((one) => !wordsSeen(surface).has(one.name))) {
    surface.led = name;
    const words = wordsSeen(surface);
    const own = words.get(name) as Rect;
    const [, below] =
      [...words].find(([one, rect]) => one !== name && common(rect, own) > 60) ?? [];
    if (below) {
      const [left, top] = [Math.max(own.x, below.x), Math.max(own.y, below.y)];
      const [right, bottom] = [
        Math.min(own.x + own.wide, below.x + below.wide),
        Math.min(own.y + own.high, below.y + below.high),
      ];
      const both: Point = [(left + right) / 2, (top + bottom) / 2];
      expect(arrowNear(surface, both, 0)).toBe(name);
      surface.led = undefined;
      expect(arrowNear(surface, both, 0)).not.toBe(name);
      count++;
    }
    surface.led = undefined;
  }
  expect(count).toBeGreaterThan(2);
});

it("lies on no name above a page and on no heading, on 300 boards from 12 zooms each", () => {
  const dice = new Dice(38);
  const says = ["opens", "asks for the name first", "3 per day", "says what went wrong, and why"];
  let [words, wrong]: [number, unknown[]] = [0, []];
  for (let k = 0; k < 300; k++) {
    const { pages, words: notes } = anyBoard(dice);
    if (pages.length < 2) {
      continue;
    }
    const arrows = Array.from({ length: 1 + dice.below(9) }, () => {
      const [from, to] = [dice.pick(pages).name, dice.pick(pages).name];
      return from === to ? "" : `${from} -> ${to}: ${dice.pick(says)}\n`;
    });
    const texts = pages.map(({ name, wide, high }) => {
      const top = dice.next() < 0.4 ? "  Menu: over, 200 x 100\n" : "";
      return `${name}: screen, ${wide} x ${high}\n${top}`;
    });
    const surface = surfaceWith(
      `${texts.join("\n")}\n${arrows.join("")}`,
      Object.fromEntries(pages.map(({ name, x, y }) => [name, [x, y] as const])),
      notes.map(({ rect }, n) => ({
        ...{
          id: `n${n}`,
          says: `${n} A heading\nand what it is about`,
          at: [rect.x, rect.y] as const,
        },
      })),
    );
    surface.below = dice.pick(pages).name;
    const [x, y] = surface.sheetNamed(surface.below)?.at ?? [0, 0];
    const letters = titleLetters(surface.looks.skin.words);
    for (let zoom = 0.3; zoom < 1.2; zoom *= 1.05 ** (1 + dice.next() * 3)) {
      surface.view = { x: x + 600, y: y + 100, zoom };
      const names = titlesOn(surface, (text) => widths(text, letters)).flat();
      const headings = surface.sentences
        .from(zoom)
        .map(({ rect }) => rectOnPane(surface.view, surface.pane, rect));
      const taken = [...names.map(({ rect }) => rect), ...headings];
      for (const [name, rect] of wordsSeen(surface)) {
        words += 1;
        const most = Math.max(0, ...taken.map((one) => common(rect, one)));
        if (most > 0.5) {
          wrong.push({ k, zoom, name, most });
        }
      }
    }
  }
  expect(wrong).toEqual([]);
  expect(words).toBeGreaterThan(1000);
});
