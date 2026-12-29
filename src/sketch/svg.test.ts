// What the pencil writes for a page without an engine. `browser/sketches-picture.spec.ts` compares how both look.
import { expect, it } from "vitest";
import type { Beam } from "#engine/lights";
import type { Point } from "#engine/shape";
import { SvgPencil } from "#sketch/svg";

const SIZE = { wide: 100, high: 40 };
const INK = 0x336699ff;
const drawn = (draw: (pen: SvgPencil) => void): string => {
  const pen = new SvgPencil();
  draw(pen);
  return pen.html(SIZE);
};
const count = (html: string, what: string): number => html.split(what).length - 1;

it("is as large as its box, and says nothing to whoever can't see it", () => {
  expect(drawn((pen) => pen.box({ x: 1, y: 2, wide: 3, high: 4 }, { fill: INK }))).toBe(
    '<svg aria-hidden="true" viewBox="0 0 100 40" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;z-index:var(--qd-deep,auto)"><rect x="1" y="2" width="3" height="4" rx="0" fill="#336699ff"></rect></svg>',
  );
  expect(drawn(() => undefined)).toBe("");
});

it("begins another SVG for each light, or that would only add to what is in its own", () => {
  const dot = (pen: SvgPencil, glow: number): void =>
    pen.beam([9, 9], [9, 9], { ink: INK, thick: 4, glow });
  const html = drawn((pen) => {
    dot(pen, 0);
    dot(pen, 0);
    dot(pen, 20);
    dot(pen, 20);
  });
  const layers = html.split("<svg").slice(1);
  expect(layers.map((layer) => layer.includes("mix-blend-mode:plus-lighter"))).toEqual([
    ...[false, true, false, true, false],
  ]);
  expect(layers.map((layer) => count(layer, "<path") + count(layer, "<circle"))).toEqual([
    ...[2, 1, 1, 1, 1],
  ]);
});

it("lets the edge of a box lie inside of it", () => {
  const box = { x: 10, y: 5, wide: 30, high: 20 };
  expect(
    drawn((pen) => pen.box(box, { fill: INK, edge: 0xffffff80, line: 2, round: 6 })),
  ).toContain(
    '<rect x="11" y="6" width="28" height="18" rx="5" fill="#336699ff" stroke="#ffffff80" stroke-width="2">',
  );
  expect(drawn((pen) => pen.box(box, { fill: INK }))).toContain(
    '<rect x="10" y="5" width="30" height="20" rx="0" fill="#336699ff">',
  );
});

it("ends a line at a gap, and leaves a dot where a point stands alone", () => {
  const points: (Point | undefined)[] = [
    [0, 1],
    [5, 9.12345],
    undefined,
    [20, 3],
    undefined,
    [30, 3],
    [40, 3],
  ];
  const html = drawn((pen) => pen.line(points, { ink: INK, thick: 3 }));
  expect(html).toContain('d="M0 1L5 9.12"');
  expect(html).toContain('<circle cx="20" cy="3" r="1.5" fill="#336699ff">');
  expect(html).toContain('d="M30 3L40 3"');
  expect(count(html, "<path")).toBe(2);
});

it("shows all pieces of a body through the one line that they make", () => {
  const bend: readonly Point[] = [
    [10, 10],
    [50, 30],
    [90, 10],
  ];
  const seen = 0x33669980;
  const html = drawn((pen) => pen.line(bend, { ink: seen, thick: 8, deep: 1 }));
  const [, line = ""] = /<mask[^>]*>(.*?)<\/mask>/.exec(html) ?? [];
  expect(line).toContain('d="M10 10L50 30L90 10"');
  // Only the line knows that one sees through all of it, so nobody sees a piece twice where it lies on another one.
  expect(line).toContain('stroke="#ffffff80"');
  const stops = [...html.matchAll(/stop-color="#(\w+)"/g)].map(([, ink = ""]) => ink.slice(6));
  expect([stops.length, new Set(stops)]).toEqual([2 * 13, new Set(["ff"])]);
  // A straight one, and a ball, need nothing of that.
  const plain = drawn((pen) => {
    pen.beam([10, 10], [90, 10], { ink: seen, thick: 8, deep: 1 });
    pen.beam([10, 30], [10, 30], { ink: seen, thick: 8, deep: 1 });
  });
  expect([count(plain, "<mask"), count(plain, "<linear"), count(plain, "<radial")]).toEqual([
    ...[0, 1, 1],
  ]);
  // Flat ones look as they always did.
  const flat = (deep?: number): string =>
    drawn((pen) => pen.line(bend, { ink: INK, thick: 8, ...(deep !== undefined && { deep }) }));
  expect(flat(0)).toBe(flat());
  expect(flat()).not.toContain("Gradient");
});

it("gives each gradient a name of its own, also in two drawings on one page", () => {
  const draw = (pen: SvgPencil): void => {
    pen.beam([0, 0], [90, 9], { ink: INK, until: 0xff0000ff });
    pen.beam([0, 0], [0, 0], { ink: INK, thick: 0, glow: 20 });
  };
  const ids = [drawn(draw), drawn(draw)].flatMap((html) =>
    [...html.matchAll(/ id="(.+?)"/g)].map(([, id]) => id),
  );
  expect(ids).toHaveLength(4);
  expect(new Set(ids).size).toBe(4);
});

it("lets light fall off as it does in the engine, in steps that nobody sees", () => {
  const glow = 14;
  const html = drawn((pen) =>
    pen.line(
      [
        [0, 20],
        [50, 20],
        [100, 20],
      ],
      { ink: INK, thick: 0, glow, shine: 0.8 },
    ),
  );
  const rings = [...html.matchAll(/stroke-width="(.+?)" stroke-opacity="(.+?)"/g)].map(
    ([, wide, seen]) => [Number(wide) / 2, Number(seen)] as const,
  );
  /** All rings that lie over a point so far away from the line, one on top of the other. */
  const seenAt = (far: number): number =>
    1 - rings.reduce((left, [half, seen]) => (half > far ? left * (1 - seen) : left), 1);
  for (let far = 0.5; far < glow; far += 0.5) {
    // In `shone`, all pieces of a straight line add up to this.
    const wanted = 0.8 * (1 - (far / glow) ** 2) ** 2.5;
    expect(Math.abs(seenAt(far) - wanted), `${far}`).toBeLessThan(0.05);
  }
  expect(seenAt(glow)).toBe(0);
});

it("lets a shadow hide what is below it, and light add to that", () => {
  const adds = "plus-lighter";
  const way = [
    [0, 20],
    [50, 20],
    [100, 20],
  ] as const;
  const shade = { ink: 0x000000ff, thick: 0, glow: 14, shine: 0.8 };
  const line = (covers: number): string => drawn((pen) => pen.line(way, { ...shade, covers }));
  const dot = (covers: number): string =>
    drawn((pen) => pen.beam([9, 9], [9, 9], { ...shade, covers }));
  for (const draw of [line, dot]) {
    // Between the two, it does a bit of both.
    expect([0, 1, 0.5].map((covers) => count(draw(covers), adds))).toEqual([1, 0, 1]);
    expect([0, 1, 0.5].map((covers) => count(draw(covers), "<svg"))).toEqual([1, 1, 2]);
  }
  const rings = [...line(1).matchAll(/stroke-width="(.+?)" stroke-opacity="(.+?)"/g)];
  const seenAt = (far: number): number =>
    1 -
    rings.reduce(
      (left, [, wide, seen]) => (Number(wide) / 2 > far ? left * (1 - Number(seen)) : left),
      1,
    );
  for (let far = 0.5; far < 14; far += 0.5) {
    // The shader makes this of all pieces together, wherever they meet.
    const wanted = 1 - 0.2 ** ((1 - (far / 14) ** 2) ** 2.5);
    expect(Math.abs(seenAt(far) - wanted), `${far}`).toBeLessThan(0.08);
  }
});

it("takes a number beyond its range for the end of that, as the engine does", () => {
  /** Without the names that a page can look up, because those are other ones each time. */
  const written = (how: Partial<Beam>): string =>
    drawn((pen) => {
      pen.beam([20, 20], [20, 20], { ink: INK, thick: 12, glow: 15, ...how });
      pen.beam([10, 30], [80, 10], { ink: INK, thick: 6, glow: 9, ...how });
    }).replaceAll(/qd-k\d+/g, "name");
  const flat = written({});
  for (const [odd, end] of [
    [{ deep: 7 }, { deep: 1 }],
    [{ covers: 40 }, { covers: 1 }],
  ]) {
    expect(written(odd ?? {})).toBe(written(end ?? {}));
    expect(written(odd ?? {})).not.toBe(flat);
  }
  for (const odd of [{ deep: -3 }, { deep: Number.NaN }, { covers: -2 }, { covers: Number.NaN }]) {
    expect(written(odd)).toBe(flat);
  }
});

it("lets a line shine less toward its ends, and one without an end the same everywhere", () => {
  const glow = { ink: INK, thick: 0, glow: 10 };
  const straight: readonly Point[] = [
    [10, 20],
    [40, 20],
    [90, 20],
  ];
  const dashes = [
    ...drawn((pen) => pen.line(straight, glow)).matchAll(
      /stroke-width="([\d.]+)"[^>]*?dasharray="([\d.]+) 80" stroke-dashoffset="([\d.]+)"/g,
    ),
  ].map(([, wide, long, off]) => [wide, long, off].map(Number));
  // The widest one goes from end to end, and each other one begins and ends as much earlier as it's thinner.
  expect(dashes).toHaveLength(9);
  for (const [wide = 0, long = 0, off = 0] of dashes) {
    const early = 10 - wide / 2;
    expect([long, off]).toEqual([80 - 2 * early, 160 - 3 * early]);
  }
  const around = [...straight, [90, 5], [10, 5], [10, 20]] as readonly Point[];
  for (const html of [
    drawn((pen) => pen.line(around, glow)),
    drawn((pen) => pen.beam([10, 20], [90, 20], glow)),
  ]) {
    expect(html).not.toContain("dash");
  }
});

it("leaves out a sheet that looks away, as the engine does", () => {
  const [left, right]: [Point, Point] = [
    [10, 5],
    [60, 9],
  ];
  const below = ([x, y]: Point): Point => [x, y + 20];
  const sheet = (from: Point, to: Point, hasBack: boolean): string =>
    drawn((pen) =>
      pen.sheet([from, to], [below(from), below(to)], { ink: INK, until: 0, hasBack }),
    );
  // Its first point is on the left as one sees it from the front.
  expect(sheet(left, right, true)).toContain("<path");
  expect(sheet(right, left, true)).toBe("");
  expect(sheet(right, left, false)).toContain("<path");
});

it("lets light only add to what is there, and glass cover it", () => {
  const [upper, lower]: Point[][] = [
    [
      [0, 0],
      [50, 5],
      [100, 0],
    ],
    [
      [0, 40],
      [50, 40],
      [100, 40],
    ],
  ];
  const sheet = (covers: number): string =>
    drawn((pen) => pen.sheet(upper ?? [], lower ?? [], { ink: INK, until: 0, covers }));
  const adds = "plus-lighter";
  expect([sheet(1), sheet(0), sheet(0.5)].map((html) => count(html, adds))).toEqual([0, 1, 1]);
  // 50 slices, each 2 pixels wide, and that twice where it does a bit of both.
  expect([sheet(1), sheet(0), sheet(0.5)].map((html) => count(html, "<path"))).toEqual([
    50, 50, 100,
  ]);
  const beam = drawn((pen) => pen.beam([0, 9], [90, 9], { ink: INK, thick: 2, glow: 12 }));
  // Its light is the same way again and again, each time a bit thinner.
  expect([count(beam, adds), count(beam, "<path"), count(beam, "<use")]).toEqual([1, 2, 12]);
});
