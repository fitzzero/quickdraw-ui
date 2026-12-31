// The same picture from the side. All of it is laid out on a flat board, as from the front, and in a window that is so
// large that all is in it that one sees from there. The painter turns that.
import { type Camera, paneFrom } from "#board/turn";
import type { Pane } from "#board/view";
import { STEP } from "#engine/heights";
import { Shapes } from "#engine/shape";
import type { Dots } from "#web/board/dots";
import { coveredBy, floorOf, lowestOf } from "#web/board/floors";
import type { Over } from "#web/board/over";
import { clipOf, heightsNow, type Seen } from "#web/board/seen";
import type { Spread } from "#web/board/spread";
import type { BoardFrame } from "#web/letters/painter";

type Aside = NonNullable<BoardFrame["aside"]>;
type Words = Parameters<Over["patch"]>[0];
/** What one sees beside the pages. */
export interface Beside {
  /** It lies flat on the board, below all pages. */
  readonly onBoard: Over;
  /** It lies as high as the first layer of a page, and those that are higher hide it. */
  readonly between: Over;
  /**
   * For what an arrow says in this part of the flat window. It's as high as that, but no layer hides it, or some letters would
   * be missing. Only where a page floats above it, that one does.
   */
  readonly lettersAt: (words: Words) => Over;
  /** It lies so high above the board, and over everything else. As high as that, there is only one. */
  readonly onTop: (height: number) => Over;
}
/** What it takes from the picture of the front. */
interface Parts {
  readonly spread: Spread;
  readonly dots: Dots;
  readonly layPages: (seen: Seen) => ReturnType<Spread["layOut"]>;
  readonly over: (shapes: Shapes, seen: Seen, height: number) => Over;
}

export class PaintingAside {
  private readonly parts: Parts;
  private readonly ground = new Shapes(1);
  private readonly onBoard = new Shapes();
  private readonly between = new Shapes();
  /** What arrows say below a page that floats. */
  private readonly covered = new Shapes();

  constructor(parts: Parts) {
    this.parts = parts;
  }
  /** `mark` hears how large the flat window is. */
  layOut(
    front: Seen,
    camera: Camera,
    { density, tint, sides }: Look,
    mark: (beside: Beside, pane: Pane) => void,
  ): Pick<BoardFrame, "layers" | "aside"> {
    const { ground, onBoard, between, covered, parts } = this;
    const { shapes, places } = parts.spread.composer;
    const pane = flatPane(front, camera);
    const seen: Seen = { ...front, pane, camera, isZooming: true };
    const { x, y } = parts.dots.layFlat(front.view, pane, tint.dots, ground);
    const place = places.add(x * density, y * density, density, clipOf(pane, density), true);
    [onBoard, between, covered].forEach((list) => list.clear());
    const [shadows, ...pages] = parts.layPages(seen);
    const pens = new Map<number, Over>();
    const onTop = (height: number): Over => {
      const pen = pens.get(height) ?? parts.over(shapes, seen, height);
      pens.set(height, pen);
      return pen;
    };
    const isCovered = coveredBy(front.sheets, seen, camera);
    const low = parts.over(covered, seen, STEP);
    const beside: Beside = {
      onBoard: parts.over(onBoard, seen, 0),
      between: parts.over(between, seen, STEP),
      lettersAt: (words) => (isCovered(words) ? low : onTop(STEP)),
      onTop,
    };
    mark(beside, pane);
    const layers = [
      { shapes: ground, place },
      ...(shadows ? [shadows] : []),
      { shapes: onBoard, place: 0 },
      ...pages,
      { shapes: between, place: 0, height: STEP },
      { shapes: covered, place: 0, height: lowestOf(front.sheets) },
    ];
    return { layers, aside: { ...onScreen(camera, pane, density), ...sides } };
  }
}
/** A flat window with all in it that one sees from there, also of a page that floats or lies below the board. */
export function flatPane(
  { view, pane, sheets }: Pick<Seen, "view" | "pane" | "sheets">,
  camera: Camera,
): Pane {
  const by = view.zoom * camera.rise;
  const floors = sheets.map((sheet) => floorOf(sheets, sheet) * by);
  const tops = sheets.map((sheet, k) => (floors[k] ?? 0) + heightsNow(sheet).top * by);
  return paneFrom(camera, pane, Math.max(0, ...tops), Math.min(0, ...floors));
}
interface Look {
  readonly density: number;
  readonly tint: { readonly dots: number };
  readonly sides: Pick<Aside, "side" | "shades">;
}
/** The camera in pixels of the screen. What is twice as many of them away is as far as before. */
function onScreen(
  { right, down, up, eye, rise, labels }: Camera,
  { wide, high }: Pane,
  density: number,
): Omit<Aside, "side" | "shades"> {
  const by = ([across, along, away]: Aside["right"]): Aside["right"] => [
    across,
    along,
    away / density,
  ];
  const [x, y, height] = eye;
  return {
    ...{ right: by(right), down: by(down), up: by(up), rise, labels },
    ...{ eye: [x * density, y * density, height * density] },
    ...{ wide: wide * density, high: high * density },
  };
}
