// Which boxes of a page stand turned on a board, and where. The painter and everybody else go by the same list.
import { expect, it } from "vitest";
import { copiesOn, stepOf } from "#board/copies";
import { MEANS, widths } from "#board/fixture";
import { pathOf, rectOf } from "#board/lay";
import { newRuler } from "#board/letters";
import type { Rect } from "#board/rect";
import { type Camera, TURNS } from "#board/turn";
import { STEP } from "#engine/heights";
import { drawPart, newDrawn } from "#engine/part";
import { SHAPE } from "#engine/shape";
import { surfaceWith } from "#web/board/fixture";
import { Ink } from "#web/board/ink";
import { heightsNow } from "#web/board/seen";
import type { Sheet } from "#web/board/sheets";
import { standsIn, standsFor } from "#web/board/tilts";
import {
  footOf,
  highOn,
  nowOf,
  rectAt,
  shadeOf,
  standingOf,
  standsOn,
  tiltOf,
  turnedOn,
} from "#web/board/turned";
import type { Letters } from "#web/letters/letters";

const TEXT = `Flat: 300 x 300
Page: 700 x 400, 90 in front of Flat
  Cards: row, 200 high
    Card: 120 x 100, many, turned 30 left
      Go: button "Go"
      Sign: 40 x 40, turned 50 right
  Foot: 60 high
`;
const pageOf = (text = TEXT): readonly [ReturnType<typeof surfaceWith>, Sheet] => {
  const surface = surfaceWith(text, { Flat: [0, 0], Page: [400, 0] });
  return [surface, surface.sheets.all.at(-1) as Sheet];
};

it("knows each copy of a turned box as well, with the places of what is on it", () => {
  const [{ sheets }, sheet] = pageOf();
  const { page, part } = sheet.laid;
  const all = turnedOn(sheet);
  const copies = copiesOn(part);
  expect(copies).toHaveLength(2);
  const name = (at: number): string => pathOf(page, at);
  expect(all.map(({ at, copy, places }) => [name(at), copy?.nth, places])).toEqual([
    ["Page.Cards.Card", undefined, undefined],
    ...copies.map(({ nth, own, places }) => ["Page.Cards.Card", nth, [own, own + places]]),
    ["Page.Cards.Card.Sign", undefined, undefined],
    ...copies.map(({ nth, own, places }) => ["Page.Cards.Card.Sign", nth, [own, own + places]]),
  ]);
  // What is on a copy stands on that copy.
  expect(all.map(({ on }) => on)).toEqual([-1, -1, -1, 0, 1, 2]);
  // Each of them turns around its own middle, all equally high above the board.
  const { x, wide } = rectOf(part, all[0]?.at ?? 0);
  const [step] = stepOf(part, all[0]?.at ?? 0);
  const tilts = all.map((own) => tiltOf(sheets.all, sheet, own));
  expect(tilts.slice(0, 3).map(({ middle }) => middle)).toEqual(
    [0, 1, 2].map((nth) => 400 + x + step * nth + wide / 2),
  );
  expect(new Set(tilts.slice(0, 3).map(({ foot }) => foot)).size).toBe(1);
  const [first, second] = [tilts[3], tilts[4]];
  expect(second?.middle).toBeCloseTo((first?.middle ?? 0) + step, 6);
  expect([first?.on, second?.on]).toEqual([tilts[0], tilts[1]]);
  // So long as nothing changes, it's the same list. Another one would make the painter put everything in order again.
  expect(turnedOn(sheet)).toBe(all);
});

it("says how high something is: above the board, or above the lower side of the turned box on which it stands", () => {
  const [{ sheets }, sheet] = pageOf();
  const { page } = sheet.laid;
  const numberOf = (path: string): number =>
    page.cells.findIndex(({ at }) => pathOf(page, at) === path);
  const { foot, thick } = heightsNow(sheet);
  const faceOf = (path: string) => {
    const at = numberOf(path);
    return highOn(sheets.all, sheet, at, (foot[at] ?? 0) + (thick[at] ?? 0));
  };
  // The page floats 90 above the highest of the other one, and that's a slab.
  const floor = 98;
  expect([faceOf("Page"), faceOf("Page.Cards"), faceOf("Page.Foot")]).toEqual([
    floor + 8,
    ...[floor + STEP + 8, floor + STEP + 8],
  ]);
  const [card, , , sign] = turnedOn(sheet).map((own) => tiltOf(sheets.all, sheet, own));
  expect(faceOf("Page.Cards.Card")).toEqual({ on: card, height: 8 });
  // A button stands out from it, and is thicker than a layer.
  expect(faceOf("Page.Cards.Card.Go")).toEqual({ on: card, height: 8 + 14 });
  expect(faceOf("Page.Cards.Card.Sign")).toEqual({ on: sign, height: 8 });
  // Their lower edges are where they would lie flat: on the row, and on the card.
  expect([card, sign].map((tilt) => tilt && [tilt.foot, tilt.degrees])).toEqual([
    [floor + STEP * 2 + 60 * Math.sin(Math.PI / 6), 30],
    [STEP + Math.ceil(20 * Math.sin((50 * Math.PI) / 180)), -50],
  ]);
  const names = ["Page.Foot", "Page.Cards.Card", "Page.Cards.Card.Go", "Page.Cards.Card.Sign"];
  expect(names.map((path) => standsOn(sheet, numberOf(path)))).toEqual([
    ...["", "Page.Cards.Card", "Page.Cards.Card", "Page.Cards.Card.Sign"],
  ]);
});

it("makes all of that smaller in a picture of a part", () => {
  const [{ sheets }, sheet] = pageOf();
  const small: Sheet = { ...sheet, picture: { scale: 0.5, much: 1 } };
  const [own] = turnedOn(small);
  const [large, tilt] = [sheet, small].map((one) =>
    tiltOf(sheets.all, one, own as NonNullable<typeof own>),
  );
  // A picture always lies on the board, wherever its part is.
  expect(tilt).toEqual({
    ...{ middle: 400 + ((large?.middle ?? 0) - 400) / 2, degrees: 30, on: undefined },
    ...{ thick: 4, foot: ((large?.foot ?? 0) - 98) / 2 },
  });
  expect(highOn(sheets.all, small, 0, 8)).toBe(4);
  const [flat, copy] = [own, turnedOn(small)[1]].map((one) => {
    const [at, nth] = [one?.at ?? 0, one?.copy];
    const all = [sheet, small].map((of) => rectAt(of, at, nowOf(of), nth));
    return all as [Rect, Rect];
  }) as [[Rect, Rect], [Rect, Rect]];
  for (const [whole, half] of [flat, copy]) {
    expect(half).toEqual({
      ...{ x: 400 + (whole.x - 400) / 2, y: whole.y / 2 },
      ...{ wide: whole.wide / 2, high: whole.high / 2 },
    });
  }
  expect(copy[0].x).toBeGreaterThan(flat[0].x);
  expect(footOf(sheets.all, small, own as NonNullable<typeof own>)).toBe((large?.foot ?? 0) - 98);
});

it("costs nothing from the front, and nothing for a page without them", () => {
  const [surface, page] = pageOf();
  const [flat] = surface.sheets.all as [Sheet, Sheet];
  const { all } = surface.sheets;
  const camera = {} as Camera;
  expect(standingOf(all, page, undefined)).toEqual({ floor: 0 });
  expect(standsFor(surface)).toEqual([]);
  expect(standingOf(all, flat, camera)).toEqual({ floor: 0 });
  expect(standingOf(all, page, camera)).toEqual({ floor: 98, turned: turnedOn(page) });
  const [first, second] = [turnedOn(flat), turnedOn(surface.sheets.all[0] as Sheet)];
  expect(first).toEqual([]);
  expect(first).toBe(second);
  for (const turn of TURNS.slice(1)) {
    surface.turnTo(turn, true);
    const { view } = surface;
    const scene = { sheets: [flat], view, camera: surface.camera as Camera };
    expect(standsIn(scene)).toEqual([]);
    expect(standsIn({ ...scene, sheets: all })).toHaveLength(3);
  }
});

it("knows none that isn't there right now, neither for the painter nor for a hand", () => {
  const surface = surfaceWith(`Page: 390 x 400
  Card: 100 x 100, turned 30 left, only in full
  None: 100 x 100, turned 30 left, only in empty
  Last: 100 x 100, turned 30 left
`);
  surface.turnTo(TURNS[1] ?? [0, 0], true);
  const [sheet] = surface.sheets.all as [Sheet];
  const { page, part } = sheet.laid;
  const there = page.cells.filter(({ at }) => at > 0 && part.isThere[at]).map(({ at }) => at);
  expect(there).toHaveLength(2);
  expect(turnedOn(sheet)).toHaveLength(3);
  const { view, camera } = surface;
  const scene = { sheets: surface.sheets.all, view, camera: camera as Camera };
  for (const stands of [standsIn(scene), standsFor(surface)]) {
    expect(stands.map(({ own }) => own.at).sort()).toEqual(there);
  }
});

it("writes on each shape of a page on which turned box it stands, for the painter", () => {
  const surface = surfaceWith(`Page: 390 x 400
  Head: 60 high
  Card: 200 x 200, turned 30 left
    Go: button "Go"
    Sign: 40 x 40, turned 50 right
  Foot: 60 high
`);
  const letters = { wideOf: widths, put: () => {} } as unknown as Letters;
  const ink = new Ink(newRuler(widths), letters, MEANS.skin);
  const [sheet] = surface.sheets.all as [Sheet];
  const { glide, laid } = sheet;
  const { on = [] } = heightsNow(sheet);
  const own = newDrawn();
  drawPart(glide.part, MEANS.skin.paper, ink, own, -1, 0, heightsNow(sheet));
  const { shapes } = own;
  /** Of each shape where it begins, and its tag. */
  const all = Array.from({ length: shapes.count }, (_, k) => {
    const [x = 0, y = 0] = shapes.floats.subarray(k * SHAPE);
    return [`${x} ${y}`, (shapes.words[k * SHAPE + 5] ?? 0) >>> 20] as const;
  });
  const boxes = laid.page.cells.filter(({ isBare }) => !isBare);
  expect(boxes.map(({ at }) => on[at])).toEqual([0, 0, 1, 1, 2, 0]);
  for (const { at } of boxes) {
    const { x, y } = rectOf(glide.part, at);
    const tags = all.filter(([place]) => place === `${x} ${y}`).map(([, tag]) => tag);
    expect(tags, pathOf(laid.page, at)).toContain(on[at]);
    expect(new Set(tags).size, pathOf(laid.page, at)).toBe(1);
  }
});

it("throws a shadow that is only as wide as the page is from above", () => {
  const [, page] = pageOf("Flat: 300 x 300\nPage: 700 x 400, turned 60 right\n");
  const [, flat] = pageOf("Flat: 300 x 300\nPage: 700 x 400\n");
  const rect = { x: 100, y: 50, wide: 350, high: 200 };
  // When only something on it stands turned, that changes nothing.
  const [, card] = pageOf("Flat: 300 x 300\nPage: 700 x 400\n  Card: 200 x 90, turned 60 left\n");
  expect(turnedOn(card)).toHaveLength(1);
  for (const one of [flat, card]) {
    expect(shadeOf(one, rect, 1)).toEqual(rect);
  }
  expect(shadeOf(page, rect, 0)).toEqual(rect);
  const { x, wide, ...others } = shadeOf(page, rect, 1);
  expect(others).toEqual({ y: 50, high: 200 });
  expect(wide).toBeCloseTo(175, 6);
  expect(x + wide / 2).toBeCloseTo(275, 6);
});
