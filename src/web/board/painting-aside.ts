// The same picture from the side. All of it is laid out on a flat board, as from the front, and in a window that is so
// large that all is in it that one sees from there. The painter turns that. What is on a box that stands turned is laid out as
// if that was flat, too, and the painter gets another camera for it.
import { type Camera, cameraOn, type High } from "#board/turn";
import type { Pane } from "#board/view";
import { STEP } from "#engine/heights";
import { Shapes } from "#engine/shape";
import type { Dots } from "#web/board/dots";
import { coversIn } from "#web/board/covers";
import {
  type Aside,
  eyeFrom,
  eyeOn,
  flatPane,
  type Layer,
  standingOn,
  standsIn,
} from "#web/board/eyes";
import type { Over } from "#web/board/over";
import { clipOf, type Seen } from "#web/board/seen";
import type { Spread } from "#web/board/spread";

export { flatPane };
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
  /** It lies so high above the board, or on a box that stands turned, and over everything else. As high as that, there is only one. */
  readonly onTop: (high: High) => Over;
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
  /** What lies on boxes that stand turned, one for each pen. */
  private readonly turned: Shapes[] = [];

  constructor(parts: Parts) {
    this.parts = parts;
  }
  /** `mark` hears how large the flat window is. */
  layOut(
    front: Seen,
    camera: Camera,
    { density, tint, sides }: Look,
    mark: (beside: Beside, pane: Pane) => void,
  ): { readonly layers: readonly Layer[]; readonly aside: Aside } {
    const { ground, onBoard, between, covered, parts } = this;
    const { shapes, places } = parts.spread.composer;
    const scene = { sheets: front.sheets, view: front.view, camera };
    const stands = standsIn(scene);
    const pane = flatPane(front, camera, stands);
    const seen: Seen = { ...front, pane, camera, isZooming: true };
    const { x, y } = parts.dots.layFlat(front.view, pane, tint.dots, ground);
    const place = places.add(x * density, y * density, density, clipOf(pane, density), true);
    [onBoard, between, covered].forEach((list) => list.clear());
    const [shadows, ...pages] = parts.layPages(seen);
    const onTurned: Layer[] = [];
    const pens = new Map<string, Over>();
    const onTop = (high: High): Over => {
      const name = JSON.stringify(high);
      const pen =
        pens.get(name) ?? (typeof high === "number" ? parts.over(shapes, seen, high) : penOn(high));
      pens.set(name, pen);
      return pen;
    };
    /** With its own camera, it's a flat board again. So it needs a list of its own, which comes with that. */
    const penOn = (high: Exclude<High, number>): Over => {
      const list = (this.turned[onTurned.length] ??= new Shapes());
      list.clear();
      const own = cameraOn(camera, front.view, high.on);
      onTurned.push({ shapes: list, place: 0, eye: eyeOn(own, front.view, high.on, density) });
      return parts.over(list, { ...seen, camera: own }, high.height);
    };
    const covers = coversIn(scene, pane, stands);
    const low = parts.over(covered, seen, STEP);
    const beside: Beside = {
      onBoard: parts.over(onBoard, seen, 0),
      between: parts.over(between, seen, STEP),
      lettersAt: (words) => (covers.hides(words) ? low : onTop(STEP)),
      onTop,
    };
    mark(beside, pane);
    const layers = [
      { shapes: ground, place },
      ...(shadows ? [shadows] : []),
      { shapes: onBoard, place: 0 },
      ...pages,
      { shapes: between, place: 0, height: STEP },
      { shapes: covered, place: 0, height: covers.from },
      ...onTurned,
    ];
    return {
      layers,
      aside: {
        ...{ ...eyeFrom(camera, density), labels: camera.labels, ...sides },
        ...{ wide: pane.wide * density, high: pane.high * density },
        turned: standingOn(layers, stands, front.view, density),
      },
    };
  }
}
interface Look {
  readonly density: number;
  readonly tint: { readonly dots: number };
  readonly sides: Pick<Aside, "side" | "shades">;
}
