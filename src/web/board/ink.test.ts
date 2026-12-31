// For which zoom the names of boxes are drawn, and what stands in a field.
import { expect, it } from "vitest";
import { flightOf } from "#board/flight";
import type { BoardRuler } from "#board/letters";
import { choice, drawing, field, screen } from "#draw/index";
import { layPage } from "#engine/fixture";
import { Shapes } from "#engine/shape";
import { bones } from "#skin/bones";
import { Ink } from "#web/board/ink";
import type { Letters } from "#web/letters/letters";

const newInk = (): Ink =>
  new Ink({} as BoardRuler, { wideOf: () => 10 } as unknown as Letters, bones);

it("draws names anew once zooming rests, and not on the way", () => {
  const ink = newInk();
  // Before the first picture, there is nothing to stay with.
  expect(ink.setZoom(0.4, true)).toBe(true);
  expect(ink.setZoom(0.5, true)).toBe(false);
  expect(ink.setZoom(0.8, true)).toBe(false);
  expect(ink.lettering.zoom).toBe(0.4);
  expect(ink.setZoom(0.8, false)).toBe(true);
  expect(ink.lettering.zoom).toBe(0.8);
  expect(ink.setZoom(0.8, false)).toBe(false);
});

it("changes them on the way when it knows where the view goes, and has nothing left to do at the end", () => {
  const pane = { wide: 1400, high: 900, top: 46, bottom: 70, side: 24 };
  for (const [from, to, times] of [
    [0.7, 0.75, 1],
    [0.4, 0.9, 2],
    [0.9, 0.2, 4],
    [0.12, 0.73, 5],
  ] as const) {
    const ink = newInk();
    ink.setZoom(from, false);
    const { at, long } = flightOf({ x: 0, y: 0, zoom: from }, { x: 900, y: 500, zoom: to }, pane);
    let count = 0;
    for (let time = 16; time < long + 16; time += 16) {
      const { zoom } = at(time);
      count += ink.setZoom(zoom, true, to) ? 1 : 0;
      const off = ink.lettering.zoom / zoom;
      // It often goes further away than both ends are. There, names get smaller, as everything does.
      if (zoom > Math.min(from, to)) {
        expect(Math.max(off, 1 / off), `${from} to ${to}`).toBeLessThan(1.4);
      }
    }
    expect(count, `${from} to ${to}`).toBeLessThanOrEqual(times);
    expect(ink.lettering.zoom).toBe(to);
    expect(ink.setZoom(to, false)).toBe(false);
  }
});

it("catches up after a picture that took long", () => {
  const ink = newInk();
  ink.setZoom(0.1, false);
  expect(ink.setZoom(0.5, true, 0.8)).toBe(true);
  expect(ink.lettering.zoom).toBeCloseTo(0.6, 2);
  expect(ink.setZoom(0.8, true, 0.8)).toBe(true);
  expect(ink.lettering.zoom).toBe(0.8);
});

it("says at the end of a field that a press opens something there, as on a page that runs", () => {
  const tree = drawing({
    Trip: screen({
      Size: choice("Choose a size"),
      Day: field("Choose a day").takes("date"),
      Until: field("Choose a time").takes("time"),
      Tint: field("Choose a color").takes("color"),
      Photo: field("Choose a photo").takes("picture"),
      Papers: field("Add papers").takes("files"),
      Name: field("Your name").takes("name"),
    }),
  });
  const { part, find } = layPage(tree, "Trip", { wide: 390, high: 844 }, { skin: bones });
  const names = ["Size", "Day", "Until", "Tint", "Photo", "Papers", "Name"];
  const drawn = names.map((name) => {
    const words: string[] = [];
    const store = {
      wideOf: () => 10,
      put: (line: { readonly words: string }, { room }: { readonly room?: number }) =>
        words.push(`${line.words}${room === undefined ? "" : ` in ${room}`}`),
    };
    const [ink, shapes] = [
      new Ink({} as BoardRuler, store as unknown as Letters, bones),
      new Shapes(),
    ];
    ink.write(part, find(name), 0x111111ff, shapes);
    return [...words, ...(shapes.count > 0 ? ["a round"] : [])];
  });
  // The words end before the sign.
  expect(drawn).toEqual([
    ["▾", "Choose a size in 324"],
    ["▾", "Choose a day in 324"],
    ["▾", "Choose a time in 324"],
    ["Choose a color in 316", "a round"],
    ["+", "Choose a photo in 324"],
    ["+", "Add papers in 324"],
    ["Your name"],
  ]);
});
