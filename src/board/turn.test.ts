import { expect, it } from "vitest";
import type { Point } from "#board/rect";
import { Dice } from "#board/robot";
import {
  type Camera,
  cameraFor,
  cameraOn,
  flatAt,
  FRONT,
  LONG,
  nearest,
  onTheWay,
  paneFrom,
  shareAfter,
  standing,
  stepTo,
  type Tilt,
  type Turn,
  turned,
  TURNS,
  within,
} from "#board/turn";
import { onPane, type Pane, type View } from "#board/view";

const DESK: Pane = { wide: 1910, high: 956, top: 46, bottom: 78, side: 24 };
const PHONE: Pane = { wide: 390, high: 844, top: 38, bottom: 72, side: 10 };
const BOTH = [DESK, PHONE];
/** Higher than any page that somebody draws. */
const TOP = 300;
const anyTurn = (dice: Dice): Turn => within([dice.from(-70, 70), dice.from(-70, 70)]);
const anyPoint = (dice: Dice, { wide, high }: Pane): Point => [
  dice.from(0, wide),
  dice.from(0, high),
];

it("finds the way back from each point, layer and turn", () => {
  const dice = new Dice(4);
  for (let k = 0; k < 1000; k++) {
    const pane = BOTH[k % 2] as Pane;
    const [camera, at, height] = [
      cameraFor(anyTurn(dice), pane),
      anyPoint(dice, pane),
      dice.from(0, TOP),
    ];
    // Right below the eye, and far below the board as well.
    for (const up of [height, -height * 20, camera.most]) {
      const [x, y] = turned(camera, pane, flatAt(camera, pane, at, up), up);
      expect(Math.hypot(x - at[0], y - at[1])).toBeLessThan(1e-6);
    }
  }
});

it("is the flat board from the front, and never far from it right beside that", () => {
  const dice = new Dice(5);
  for (let k = 0; k < 200; k++) {
    const pane = BOTH[k % 2] as Pane;
    const at = anyPoint(dice, pane);
    expect(turned(cameraFor(FRONT, pane), pane, at)).toEqual([...at]);
    expect(cameraFor(FRONT, pane).rise).toBe(0);
    const camera = cameraFor([0.1, -0.1], pane);
    const [x, y] = turned(camera, pane, at, TOP * camera.rise);
    expect(Math.hypot(x - at[0], y - at[1])).toBeLessThan(4);
  }
});

it("looks at each layer from above, wherever on the board that is", () => {
  const dice = new Dice(6);
  for (let k = 0; k < 1000; k++) {
    const pane = BOTH[k % 2] as Pane;
    const camera = cameraFor(anyTurn(dice), pane);
    // The eye is above the highest layer. So a line from there meets higher layers before it meets lower ones.
    expect(camera.most).toBeGreaterThan(TOP);
    expect(camera.most).toBeLessThan(camera.eye[2]);
    // And nothing that one sees is behind the eye.
    for (const at of [
      [0, 0],
      [pane.wide, 0],
      [0, pane.high],
      [pane.wide, pane.high],
    ] as const) {
      const [x, y] = flatAt(camera, pane, at);
      const away = camera.right[2] * (x - pane.wide / 2) + camera.down[2] * (y - pane.high / 2);
      expect(1 + away).toBeGreaterThan(0.1);
    }
  }
});

it("has all in the flat window that one sees", () => {
  const dice = new Dice(7);
  for (let k = 0; k < 500; k++) {
    const pane = BOTH[k % 2] as Pane;
    const camera = cameraFor(anyTurn(dice), pane);
    // A page can lie below the board, and one that floats can be as high as the eye.
    const [low, high] = [dice.pick([0, -2000]), dice.pick([TOP, camera.eye[2]])];
    const flat = paneFrom(camera, pane, high, low);
    const height = Math.min(dice.from(low, high), camera.most);
    const [x, y] = flatAt(camera, pane, anyPoint(dice, pane), height);
    expect(Math.abs(x - pane.wide / 2)).toBeLessThanOrEqual(flat.wide / 2);
    expect(Math.abs(y - pane.high / 2)).toBeLessThanOrEqual(flat.high / 2);
    // Nobody sees what is higher than the eye, so that needs no more room.
    expect(paneFrom(camera, pane, camera.eye[2] * 9)).toEqual(paneFrom(camera, pane, camera.most));
  }
});

/** A box that stands turned on the board, or on another one that is. */
const anyTilt = (dice: Dice, deep = 2): Tilt => ({
  ...{ middle: dice.from(-300, 300), foot: dice.from(-200, 200), thick: dice.from(0, 40) },
  degrees: dice.from(-180, 180),
  on: deep > 0 && dice.next() < 0.5 ? anyTilt(dice, deep - 1) : undefined,
});
/** Where a point of it is on the board, and how high there. Each box is turned by itself, and the outer ones come later. */
function outOf(tilt: Tilt, { open }: Camera, x: number, height: number): readonly [number, number] {
  const [toX, up] = standing(tilt, open, x, height);
  return tilt.on ? outOf(tilt.on, { open } as Camera, toX, up / open) : [toX, up];
}
it("sees a turned box through a camera of its own as if each of its points had been turned", () => {
  const dice = new Dice(8);
  const count = { front: 0, back: 0 };
  for (let k = 0; k < 3000; k++) {
    const pane = BOTH[k % 2] as Pane;
    // Also while the board has only begun to turn, and the boxes on it with that.
    const camera = cameraFor(
      k % 3 === 0 ? [dice.from(1, 20), dice.from(-9, 9)] : anyTurn(dice),
      pane,
    );
    const view: View = {
      x: dice.from(-300, 300),
      y: dice.from(-300, 300),
      zoom: dice.from(0.3, 2),
    };
    const tilt = anyTilt(dice);
    const own = cameraOn(camera, view, tilt);
    const [x, y, height] = [dice.from(-400, 400), dice.from(-400, 400), dice.from(0, 60)];
    // From behind, one looks at the lower side. So that one is as high there as the upper side is from the front.
    const [toX, up] = outOf(tilt, camera, x, own.isBack ? tilt.thick - height : height);
    const high = (up * view.zoom * camera.rise) / camera.open;
    const there = stepTo(camera, pane, onPane(view, pane, [toX, y]), high);
    const [flat, over] = [onPane(view, pane, [x, y]), height * view.zoom * own.rise];
    const here = stepTo(own, pane, flat, over);
    expect(Math.hypot(...here.map((one, way) => one - (there[way] ?? 0))), `${k}`).toBeLessThan(
      1e-6,
    );
    if (here[2] > -0.9) {
      const [backX, backY] = flatAt(own, pane, turned(own, pane, flat, over), over);
      expect(Math.hypot(backX - flat[0], backY - flat[1]), `${k}`).toBeLessThan(1e-2);
    }
    // The eye is as far above it as it's said to be: a point there is where the eye is, and that's nowhere in the window.
    const [eyeX, eyeY, eyeUp] = own.eye;
    const eye = stepTo(own, pane, [eyeX + pane.wide / 2, eyeY + pane.high / 2], eyeUp);
    expect(Math.hypot(eye[0], eye[1], (1 + eye[2]) * 1000), `${k}`).toBeLessThan(1e-3);
    expect(eyeUp).toBeGreaterThan(0);
    count[own.isBack ? "back" : "front"]++;
  }
  expect(Math.min(count.front, count.back)).toBeGreaterThan(500);
});

it("clicks into the nearest view, and gets there in time", () => {
  for (const turn of TURNS) {
    expect(nearest([turn[0] + 5, turn[1] - 6])).toBe(turn);
  }
  const [from, to] = [TURNS[1] as Turn, TURNS[3] as Turn];
  expect(onTheWay(from, to, shareAfter(0))).toEqual([...from]);
  expect(onTheWay(from, to, shareAfter(LONG))).toBe(to);
  // Whoever wants less motion gets there at once.
  expect(onTheWay(from, to, shareAfter(Number.POSITIVE_INFINITY))).toBe(to);
});
