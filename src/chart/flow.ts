// A small drawing whose numbers flow to new ones, such as a meter that gets fuller. It knows nothing about what they mean.
import type { Id } from "#engine/list";
import type { Lights } from "#engine/lights";
import { closed, type Live, type OwnSketch, type Sketch, type SketchRoom } from "#engine/sketch";
import { type Pencil, pencilFor } from "#sketch/pencil";
import { KIT } from "#sketch/sketch";
import { SvgPencil } from "#sketch/svg";

/** What is drawn: the numbers of each thing right now, and all that doesn't flow. */
export interface Flow {
  /** By these, a thing is known. When others come, nothing flows. */
  readonly ids: readonly Id[];
  readonly numbers: readonly number[];
  /** Whatever else decides what one sees. As long as it's the same, nobody draws anything. */
  readonly key: string;
  readonly draw: (pen: Pencil, room: SketchRoom, numbers: readonly number[]) => void;
}
const FLOWS = new WeakSet<object>();
const isFlow = (of: object): of is Flow => FLOWS.has(of);
export function flowing(says: string, flow: Flow): Sketch {
  FLOWS.add(flow);
  return closed({ says, kit: KIT, of: flow, open: () => new Flowing(flow) });
}

/** After so many milliseconds, a third of the way is left. */
const FLOWS_IN = 90;
/** So near, nobody sees that it isn't there yet. */
const NEAR = 0.002;
const LONG = 100;
class Flowing implements Live {
  private flow: Flow;
  private shown: readonly number[];
  private time: number | undefined;
  constructor(flow: Flow) {
    [this.flow, this.shown] = [flow, flow.numbers];
  }
  take({ of }: OwnSketch): boolean | undefined {
    if (!isFlow(of)) {
      return undefined;
    }
    const { ids, numbers, key } = this.flow;
    this.flow = of;
    if (of.ids.length !== ids.length || of.ids.some((id, k) => id !== ids[k])) {
      this.shown = of.numbers;
      return true;
    }
    return key !== of.key || numbers.some((one, k) => one !== of.numbers[k]);
  }
  draw(shapes: Lights, room: SketchRoom): number | undefined {
    const { flow, shown, time } = this;
    // It may not have been drawn for a long time.
    const after = time === undefined ? 0 : Math.min(LONG, room.time - time);
    const part = room.isCalm ? 1 : 1 - Math.exp(-after / FLOWS_IN);
    const next = flow.numbers.map((to, k) => {
      const from = shown[k] ?? to;
      return Math.abs(to - from) < NEAR ? to : from + (to - from) * part;
    });
    this.shown = next;
    const isThere = next.every((one, k) => one === flow.numbers[k]);
    this.time = isThere ? undefined : room.time;
    flow.draw(pencilFor(shapes), room, next);
    return isThere ? undefined : 0;
  }
  html(room: SketchRoom): string {
    const pen = new SvgPencil();
    this.flow.draw(pen, room, this.flow.numbers);
    return pen.html(room);
  }
}
