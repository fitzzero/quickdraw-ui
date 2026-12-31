// What a slider looks like in a skin that says nothing about one, and in one that does.
import { describe, expect, it } from "vitest";
import { drawing, row, screen, slider, toggle } from "#draw/index";
import { BARE } from "#engine/fixture";
import { type Cell, prepare } from "#engine/page";
import type { Look, Skin } from "#skin/skin";

const Page = drawing({
  Sound: screen({ Loud: slider, Mute: toggle("Mute"), Bar: row({ Bass: slider.rest }) }),
});
const [WHITE, BLACK, BLUE, PALE] = [0xffffffff, 0x000000ff, 0x1d4ed8ff, 0xe8eefcff];
const paper = { ...BARE.paper, ground: WHITE, depths: [WHITE] };
const cellIn = (skin: Skin, name = "Loud"): Cell =>
  prepare(Page, "Sound", skin).cells.find(({ box }) => box.name === name) as Cell;
/** With these looks of a switch and of a slider. */
const dressed = (own: Look, more?: Look): Skin => ({
  ...{ ...BARE, paper },
  kinds: { toggle: own, ...(more && { slider: more }) },
});
/** The bar up to the knob, and the knob. */
const seenOf = ({ slide }: Cell): readonly unknown[] => [slide?.on.fill, slide?.on.edge];

describe("the look of a slider", () => {
  const mute = { pad: 4, fill: PALE, edge: BLUE, line: 1, on: { fill: BLUE, edge: BLACK, ink: 0 } };

  it("is what one sees in its box, and the box itself shows nothing in any of its states", () => {
    const { look, slide } = cellIn(dressed(mute));
    expect([look.fill, look.edge, look.line, look.pressed]).toEqual([0, 0, 0, 0]);
    expect([look.on, look.off, look.wrong].map(({ fill, edge }) => [fill, edge])).toEqual(
      Array.from({ length: 3 }, () => [0, 0]),
    );
    expect([slide?.fill, slide?.edge, slide?.line]).toEqual([PALE, BLUE, 1]);
    // A switch still shows its own.
    expect(cellIn(dressed(mute), "Mute").look.fill).toBe(PALE);
  });

  it("has the color of a switch that is on, for the knob as well: that one lies on a thin line", () => {
    expect(seenOf(cellIn(dressed(mute)))).toEqual([BLUE, BLUE]);
    // Where nobody could see that on the page, the other color of that switch has to do.
    const light = { ...mute, on: { fill: PALE, edge: BLACK, ink: 0 } };
    expect(seenOf(cellIn(dressed(light)))).toEqual([BLACK, BLACK]);
    const clear = { ...mute, on: { fill: 0, edge: BLUE, ink: 0 } };
    expect(seenOf(cellIn(dressed(clear)))).toEqual([BLUE, BLUE]);
  });

  it("is that of the skin, as soon as it says something about sliders", () => {
    const own = { fill: BLACK, on: { fill: PALE, edge: WHITE, ink: 0 } };
    const cell = cellIn(dressed(mute, own));
    expect(cell.slide?.fill).toBe(BLACK);
    // All that it doesn't say is still as with a switch.
    expect(cell.slide?.edge).toBe(BLUE);
    expect(seenOf(cell)).toEqual([PALE, WHITE]);
    // With only a word about its line, the knob still stands out.
    expect(seenOf(cellIn(dressed(mute, { fill: BLACK })))).toEqual([BLUE, BLUE]);
  });

  it("is so high that a finger can hit it, and so wide that one can pull it, whatever the switches are", () => {
    const { look } = cellIn(dressed({ ...mute, wide: 40 }));
    expect([look.wide, look.high]).toEqual([120, 44]);
    const own = cellIn(dressed({ ...mute, high: 30 }, { wide: 200 }));
    expect([own.look.wide, own.look.high]).toEqual([200, 30]);
  });

  it("holds its height where it takes the rest of a column, and only there", () => {
    expect(cellIn(dressed(mute)).wants).toBe(44);
    expect(cellIn(dressed(mute), "Bass").wants).toBeUndefined();
  });
});
