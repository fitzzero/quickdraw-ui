import { expect, it } from "vitest";
import { Lights } from "#engine/lights";
import type { Live, Passing, SketchRoom, Stance } from "#engine/sketch";
import { Passage } from "#sketch/passage";
import { bones } from "#skin/bones";

/** Something with depth that only remembers how it was drawn, also in a list for both. */
class Thing implements Live {
  readonly seen: (Passing | undefined)[] = [];
  readonly stance: Stance;
  private readonly all: Stance[];
  constructor(stance: Stance, all: Stance[] = []) {
    [this.stance, this.all] = [stance, all];
  }
  take(): undefined {
    return undefined;
  }
  draw(shapes: Lights, { passing }: SketchRoom): undefined {
    this.seen.push(passing);
    this.all.push(passing ?? this.stance);
    shapes.clear();
    shapes.beam([0, 0], [1, 1], { ink: 0xffffffff });
  }
  html(): string {
    return "";
  }
  stand(): Stance {
    return this.stance;
  }
}
const [CITY, CHART]: [Stance, Stance] = [
  { turn: -34, above: 37, middle: [600, 400], scale: 0.7 },
  { turn: 21, above: 17, middle: [500, 380], scale: 0.9 },
];
const roomAt = (time: number): SketchRoom => ({
  ...{ wide: 1000, high: 800, time, isCalm: false, isFlat: false, paper: bones.paper },
  ...{ place: () => undefined, sizeOf: () => undefined, rectOf: () => undefined },
});
function fly(passage: Passage, from: number, to: number): number {
  let time = from;
  for (; time < to && !passage.isOver; time += 16) {
    passage.draw(new Lights(), roomAt(time));
  }
  return time;
}

it("lets one go before the other one comes, and takes both to the same side", () => {
  const [city, chart] = [new Thing(CITY), new Thing(CHART)];
  const passage = new Passage(city, chart);
  expect(passage.much).toBe(0);
  const end = fly(passage, 0, 5000);
  expect(end).toBeGreaterThan(1000);
  expect(end).toBeLessThan(1200);
  expect([passage.target, passage.much]).toEqual([chart, 1]);
  const [went, came] = [city.seen, chart.seen].map((seen) => seen.flatMap((one) => one ?? []));
  const muchOf = (all: readonly Passing[] = []): readonly number[] => all.map(({ much }) => much);
  expect(muchOf(went)[0]).toBeCloseTo(1, 2);
  expect(muchOf(went)).toEqual([...muchOf(went)].sort((a, b) => b - a));
  expect(muchOf(came)).toEqual([...muchOf(came)].sort((a, b) => a - b));
  expect(Math.max(muchOf(went).at(-1) ?? 1, muchOf(came)[0] ?? 1)).toBeLessThan(0.15);
  // Nobody sees where one ends and the other one begins: both are seen from there.
  const all = [...(went ?? []), ...(came ?? [])];
  const steps = all.slice(1).map((one, k) => Math.abs(one.turn - (all[k]?.turn ?? 0)));
  expect(Math.max(...steps)).toBeLessThan(3);
  expect(all[0]).toMatchObject({ turn: CITY.turn, scale: CITY.scale });
  // Once it has arrived, it stands by itself.
  expect(chart.seen.at(-1)).toBeUndefined();
});

it("goes back the same way when somebody turns around, three times", () => {
  const all: Stance[] = [];
  const [city, chart] = [new Thing(CITY, all), new Thing(CHART, all)];
  const passage = new Passage(city, chart);
  let time = 0;
  for (const long of [300, 160, 520]) {
    time = fly(passage, time, time + long);
    expect(passage.isOver).toBe(false);
    passage.turn();
  }
  expect([passage.target, passage.source]).toEqual([city, chart]);
  const end = fly(passage, time, time + 5000);
  expect(passage.isOver).toBe(true);
  expect(end - time).toBeLessThan(1100);
  // Nothing ever jumps, whichever of the two one sees.
  const steps = all.slice(1).map(({ turn }, k) => Math.abs(turn - (all[k]?.turn ?? 0)));
  expect(Math.max(...steps)).toBeLessThan(3);
  expect(all.at(-1)).toEqual(CITY);
  expect(city.seen.at(-1)).toBeUndefined();
});

it("takes the shorter way around", () => {
  const [one, other] = [new Thing({ ...CITY, turn: 170 }), new Thing({ ...CHART, turn: -170 })];
  fly(new Passage(one, other), 0, 5000);
  const turns = [...one.seen, ...other.seen].flatMap((passing) => passing?.turn ?? []);
  expect(Math.max(...turns) - Math.min(...turns)).toBeLessThan(21);
});
