// Beams, sheets and lines, as the painter draws them. A line is one line here, however many points it has and however sharply
// it bends: no beads, no stars and no gaps. On any screen, so each of these counts in pixels of its own.
import { expect, type Page, test } from "playwright/test";
import type { Point, Spot } from "#engine/shape";
import { cameraOf, type Eye, seenAt as inSpace } from "#scene/eye";
import type { App, Drawn, How } from "./light-app";
import { runApp } from "./run-app";

type Shown = Window & { app: App };
type At = readonly [x: number, y: number];
const [WIDE, HIGH] = [420, 300];
const SCALES = [1, 1.5, 2];
const WHITE = 0xffffffff;

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "light-app.ts", [WIDE, HIGH], false);
});
/** How bright each pixel is, by where it is on the page. */
async function draw(page: Page, all: readonly Drawn[], how: How = {}) {
  const light = await page.evaluate(([one, by]) => (window as unknown as Shown).app.draw(one, by), [
    all,
    how,
  ] as const);
  const { scale = 1 } = how;
  const wide = Math.round(WIDE * scale);
  const at = (x: number, y: number): number =>
    light[Math.floor(y * scale) * wide + Math.floor(x * scale)] ?? 0;
  return { light, wide, at };
}
const compare = (page: Page, lines: Parameters<App["compare"]>[0], scale: number) =>
  page.evaluate(([all, by]) => (window as unknown as Shown).app.compare(all, by), [
    lines,
    scale,
  ] as const);
/** How far the brightest and the darkest column of a line are from its middle, as a part of that. */
function unevenIn({ light, wide }: { light: readonly number[]; wide: number }): number {
  const columns = Array<number>(wide).fill(0);
  for (const [k, one] of light.entries()) {
    columns[k % wide] = (columns[k % wide] ?? 0) + one;
  }
  const end = Math.round(wide / 7);
  const own = columns.slice(end, wide - end);
  const middle = own.reduce((sum, one) => sum + one, 0) / own.length;
  return Math.max(...own.map((one) => Math.abs(one - middle))) / middle;
}
/** The same numbers each time. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16_807) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}
/** It goes up and down, as a chart does. */
const curve = (count: number): At[] =>
  Array.from({ length: count }, (_, k) => {
    const part = k / (count - 1);
    const up = 60 * Math.sin(part * 9) + 40 * Math.exp(-(((part - 0.6) / 0.03) ** 2));
    return [20 + part * (WIDE - 40), 170 - up];
  });

for (const scale of SCALES) {
  test(`600 points make one line without beads, with ${scale} pixels for each`, async ({
    page,
  }) => {
    const [ink, wide] = [0xffffff80, WIDE - 40];
    const straight = Array.from({ length: 600 }, (_, k): At => [20 + (k * wide) / 599, 100.3]);
    // Here, all of them stand between two pixels, or right on one.
    const halves = Array.from({ length: 760 }, (_, k): At => [20 + k / 2, 100.5]);
    for (const line of [straight, halves]) {
      const seen = await draw(page, [{ line, how: { ink, thick: 2 } }], { scale });
      expect(unevenIn(seen)).toBeLessThan(0.01);
    }
    const how = { ink: WHITE, thick: 0, glow: 14 };
    const seen = await draw(page, [{ line: straight, how }], { scale });
    expect(unevenIn(seen)).toBeLessThan(0.03);
  });

  test(`a line is where it belongs at every bend, with ${scale} pixels for each point`, async ({
    page,
  }) => {
    test.slow();
    const random = dice(7);
    const some = Array.from({ length: 8 }, (_, k) => {
      const count = 5 + Math.floor(random() * 25);
      const points = Array.from(
        { length: count },
        (): At => [20 + random() * (WIDE - 40), 15 + random() * (HIGH - 30)],
      );
      return [points, 0.75 + k * 0.5] as const;
    });
    expect((await compare(page, some, scale)).share).toBeLessThan(0.02);

    // As busy as a chart can be: up and down again from one pixel to the next.
    const busy = [4, 12, 30, 60].map((far, row) => {
      const points = Array.from(
        { length: 280 },
        (_, k): At => [20 + k * 1.36, 40 + row * 70 + (random() - 0.5) * far],
      );
      return [points, 2] as const;
    });
    expect((await compare(page, busy, scale)).share).toBeLessThan(0.02);

    const peaks = Array.from({ length: 21 }, (_, k): At => [20 + k * 11, k % 2 ? 30 : 280]);
    const back: At[] = [
      ...([
        [280, 60],
        [400, 60],
        [397, 60.3],
        [400, 90],
      ] as const),
      ...([
        [320, 97],
        [323, 100],
        [400, 120],
      ] as const),
    ];
    const spikes = Array.from({ length: 40 }, (_, k): At => {
      const isBack = k % 2 === 1;
      return [280 + Math.floor(k / 2) * 6 + (isBack ? 2 : 0), Math.floor(k / 2) % 2 ? 160 : 280];
    });
    const sharp = [[peaks, 2] as const, [back, 3] as const, [spikes, 2] as const];
    expect((await compare(page, sharp, scale)).share).toBeLessThan(0.01);

    const star = Array.from({ length: 64 }, (_, k) => {
      const turn = (k / 64) * 2 * Math.PI;
      const to = (far: number): At => [210 + Math.cos(turn) * far, 150 + Math.sin(turn) * far];
      return [[to(30), to(140)], 1] as const;
    });
    expect((await compare(page, star, scale)).share).toBeLessThan(0.01);
  });

  test(`the light of a line is that of all its points together, with ${scale} pixels for each`, async ({
    page,
  }) => {
    const [line, glow, shine] = [curve(600), 12, 0.6];
    const { at } = await draw(page, [{ line, how: { ink: WHITE, thick: 0, glow, shine } }], {
      scale,
    });
    const all = curve(12_000);
    const random = dice(3);
    const off = Array.from({ length: 400 }, () => {
      const [x, y] = line[20 + Math.floor(random() * 560)] as At;
      const pixel = [x + (random() - 0.5) * 24, y + (random() - 0.5) * 24].map(
        (one) => (Math.floor(one * scale) + 0.5) / scale,
      ) as [number, number];
      let sum = 0;
      for (const [k, [ax, ay]] of all.entries()) {
        const [bx, by] = all[k + 1] ?? [ax, ay];
        const far = (pixel[0] - ax) ** 2 + (pixel[1] - ay) ** 2;
        sum += Math.max(0, 1 - far / glow ** 2) ** 2 * Math.hypot(bx - ax, by - ay);
      }
      // Along a straight line it's just as bright as `shine` says.
      const wanted = Math.min(255, (255 * shine * sum * 15) / 16 / glow);
      return Math.abs(at(pixel[0], pixel[1]) - wanted);
    });
    // So much of it can be missing by taking fewer pieces, and by rounding.
    expect(Math.max(...off)).toBeLessThan(0.03 * 255);
    expect(off.reduce((sum, one) => sum + one, 0) / off.length).toBeLessThan(1.5);
  });
}

for (const scale of SCALES) {
  test(`a body of many points is one tube, with ${scale} pixels for each`, async ({ page }) => {
    const how = { ink: 0xc0c0c0ff, thick: 12, deep: 1 };
    // Its sides lie on whole pixels. Between two of them, one beam would lie on the soft edge of another.
    const points = Array.from({ length: 200 }, (_, k): At => [20 + (k * (WIDE - 40)) / 199, 100]);
    const at = (k: number): At => points[k] ?? [0, 0];
    const line = await draw(page, [{ line: points, how }], { scale });
    expect(unevenIn(line)).toBeLessThan(0.01);
    // So are several beams, when each goes on where the last one ended.
    const one = await draw(page, [{ from: at(0), to: at(199), how }], { scale });
    const steps = [0, 50, 90, 140, 199];
    const beams = steps.slice(1).map((k, n) => ({ from: at(steps[n] ?? 0), to: at(k), how }));
    const chain = await draw(page, beams, { scale });
    const most = [line, chain].map(({ light }) =>
      light.reduce((far, own, k) => Math.max(far, Math.abs(own - (one.light[k] ?? 0))), 0),
    );
    expect(Math.max(...most)).toBeLessThan(3);
  });
}

for (const scale of SCALES) {
  test(`a shadow is as dark where its pieces meet as between them, with ${scale} pixels for each`, async ({
    page,
  }) => {
    const [y, wide] = [100.5, WIDE - 40];
    const how = { ink: 0x000000ff, thick: 0, glow: 14, shine: 0.7, covers: 1 };
    const pointsOf = (count: number): readonly At[] =>
      Array.from({ length: count }, (_, k): At => [20 + (k * wide) / (count - 1), y]);
    // It bends a bit, or it would be one single piece.
    const line = pointsOf(60).map(([x, own], k): At => [x, own + (k % 2) * 0.6]);
    const ground = 0xffffffff;
    const seen = await draw(page, [{ line, how }], { scale, ground });
    const dark = { ...seen, light: seen.light.map((light) => 255 - light) };
    expect(unevenIn(dark)).toBeLessThan(0.03);
    // Right below it, one sees as much of it as it says. Further away, it gets paler.
    const across = [0, 3, 6, 9, 12, 15].map((far) => 255 - seen.at(210, y + 0.3 + far));
    expect(Math.abs((across[0] ?? 0) - 0.7 * 255)).toBeLessThan(6);
    expect(across).toEqual([...across].sort((one, other) => other - one));
    expect(across.at(-1)).toBe(0);
  });
}

test("light falls on a body from the upper left, however large it is", async ({ page }) => {
  const ink = 0x909090ff;
  const ball = async (thick: number, deep: number): Promise<(x: number, y: number) => number> => {
    const middle = [200, 150] as const;
    const { at } = await draw(page, [{ from: middle, to: middle, how: { ink, thick, deep } }]);
    // So far from the middle, in parts of the radius.
    return (x, y) => at(200 + (x * thick) / 2, 150 + (y * thick) / 2);
  };
  for (const thick of [12, 40, 120]) {
    const seen = await ball(thick, 1);
    expect(seen(-0.36, -0.48)).toBeGreaterThan(200);
    expect(Math.abs(seen(0, 0) - 0x90)).toBeLessThan(25);
    expect(seen(0.55, 0.7)).toBeLessThan(70);
  }
  // To both sides of the way that the light comes, it's the same.
  const large = await ball(120, 1);
  expect(Math.abs(large(0.48, -0.36) - large(-0.48, 0.36))).toBeLessThan(5);
  // Without it, all of a dot has its own color.
  const flat = await ball(40, 0);
  expect([flat(-0.36, -0.48), flat(0, 0), flat(0.55, 0.7)]).toEqual([0x90, 0x90, 0x90]);
});

test("light adds to what is there, and glass covers it", async ({ page }) => {
  const under = 0x203040ff;
  const square = (x: number) => {
    const side = (y: number): At[] => [
      [x, y],
      [x + 40, y],
    ];
    return { upper: side(50), lower: side(90) };
  };
  await draw(
    page,
    [
      { ...square(20), how: { ink: 0x102030ff, covers: 0 } },
      { ...square(80), how: { ink: 0x102030ff } },
      { ...square(140), how: { ink: 0x10203080 } },
      { from: [220, 70], to: [260, 70], how: { ink: 0xff8040ff, thick: 10 } },
      { from: [320, 70], to: [320, 70], how: { ink: 0x804020ff, thick: 0, glow: 30, shine: 1 } },
    ],
    { ground: under },
  );
  const places = [
    [40, 70],
    [100, 70],
    [160, 70],
    [240, 70],
    [320, 70],
    [320, 120],
  ] as const;
  const seen = await page.evaluate((all) => (window as unknown as Shown).app.colorsAt(all), places);
  const near = (color: string, wanted: string): boolean =>
    [1, 3, 5].every((from) => {
      const [one, other] = [color, wanted].map((all) =>
        Number.parseInt(all.slice(from, from + 2), 16),
      );
      return Math.abs((one ?? 0) - (other ?? 0)) <= 2;
    });
  const wanted = ["#305070", "#102030", "#182838", "#ff8040", "#a07060", "#203040"];
  expect(seen.map((color, k) => (near(color, wanted[k] ?? "") ? wanted[k] : color))).toEqual(
    wanted,
  );
});

test("each thing lies where it belongs, between boxes that another program draws", async ({
  page,
}) => {
  const [RED, BLUE] = [0xff0000ff, 0x0000ffff];
  await draw(page, [
    { box: [20, 20, 200, 60], fill: RED },
    { from: [30, 50], to: [210, 50], how: { ink: WHITE, thick: 8 } },
    { box: [60, 30, 40, 40], fill: BLUE },
    {
      line: [
        [70, 40],
        [140, 40],
      ],
      how: { ink: 0x00ff00ff, thick: 4 },
    },
    { box: [120, 30, 40, 40], fill: BLUE },
  ]);
  const places = [
    [40, 50],
    [80, 50],
    [80, 40],
    [110, 40],
    [130, 40],
    [200, 50],
  ] as const;
  const seen = await page.evaluate((all) => (window as unknown as Shown).app.colorsAt(all), places);
  expect(seen).toEqual(["#ffffff", "#0000ff", "#00ff00", "#00ff00", "#0000ff", "#ffffff"]);
});

test("a sheet of any four corners has no crease from one to another", async ({ page }) => {
  const [a, b, c, d]: At[] = [
    [40, 30],
    [380, 90],
    [260, 200],
    [120, 270],
  ];
  const sides = [
    [a, b],
    [b, c],
    [c, d],
    [d, a],
  ] as const;
  /** So far away from all of its edges, nothing is soft. */
  const isInside = (x: number, y: number): boolean =>
    sides.every(([from = [0, 0], to = [0, 0]]) => {
      const [across, down] = [to[0] - from[0], to[1] - from[1]];
      return (across * (y - from[1]) - down * (x - from[0])) / Math.hypot(across, down) > 3;
    });
  const sheet = { upper: [a, b], lower: [d, c], how: { ink: WHITE, until: 0x000000ff } };
  for (const scale of [1, 2]) {
    const { at } = await draw(page, [sheet], { scale });
    // Where its color jumps, it doesn't go on as it did from the two pixels before.
    let [most, count] = [0, 0];
    for (let y = 30; y < 270; y += 1 / scale) {
      for (let x = 40; x < 380; x += 1 / scale) {
        if (isInside(x, y)) {
          const [step, twice] = [1 / scale, 2 * at(x, y)];
          const across = Math.abs(at(x - step, y) + at(x + step, y) - twice);
          const down = Math.abs(at(x, y - step) + at(x, y + step) - twice);
          [most, count] = [Math.max(most, across, down), count + 1];
        }
      }
    }
    expect(count).toBeGreaterThan(30_000);
    expect(most).toBeLessThan(5);
  }
});

test("round corners cut a line off as well, and nothing is beyond a gap", async ({ page }) => {
  const line = Array.from({ length: 30 }, (_, k): At => [40 + k * 10, 60]);
  const clip = [100, 40, 300, 200, 40] as const;
  const { at } = await draw(page, [{ line, how: { ink: WHITE, thick: 30, glow: 40 } }], { clip });
  // It begins at x = 100, and its corner has a radius of 40.
  expect([at(98, 60), at(103, 47), at(140, 47), at(140, 38), at(302, 60)]).toEqual([
    0, 0, 255, 0, 0,
  ]);
  const gone = line.map((point, k) => (k === 12 ? undefined : point));
  const parted = await draw(page, [{ line: gone, how: { ink: WHITE, thick: 4 } }]);
  expect([parted.at(150, 60), parted.at(160, 60), parted.at(170, 60)]).toEqual([255, 0, 255]);
  const lower = gone.map((_, k): At => [40 + k * 10, 120]);
  const area = await draw(page, [{ upper: gone, lower, how: { ink: WHITE } }]);
  expect([area.at(145, 90), area.at(155, 90), area.at(165, 90), area.at(175, 90)]).toEqual([
    ...[255, 0, 0, 255],
  ]);
});

test("all of it goes along with something that leans, and is cut off there", async ({ page }) => {
  const [turn, far] = [0.5, 900];
  const [across, away] = [Math.cos(turn), Math.sin(turn) / far];
  /** Turned around the line at x = 210. */
  const pose = [across, 0, 210 - 210 * across, 0, 1, 0, away, 0, 1 - 210 * away];
  const seenAt = ([x, y]: At): At => {
    const by = away * x + 1 - 210 * away;
    return [(across * x + 210 - 210 * across) / by, y / by];
  };
  const all: Drawn[] = [
    {
      line: [
        [40, 80],
        [200, 80],
        [380, 80],
      ],
      how: { ink: WHITE, thick: 4 },
    },
    {
      upper: [
        [40, 200],
        [380, 200],
      ],
      lower: [
        [40, 260],
        [380, 260],
      ],
      how: { ink: WHITE },
    },
  ];
  const { at } = await draw(page, all, { pose, clip: [0, 0, 300, 300, 0] });
  const lightAt = ([x, y]: At): number => at(...seenAt([x, y]));
  for (const x of [60, 150, 240, 290]) {
    expect([lightAt([x, 80]), lightAt([x, 90]), lightAt([x, 230])]).toEqual([255, 0, 255]);
  }
  expect([lightAt([310, 80]), lightAt([310, 230])]).toEqual([0, 0]);
});

/** From above and from the side, from right in front, and from very near. */
const EYES: readonly Eye[] = [
  { turn: 21, above: 17, far: 900, at: [0, 60, 80], middle: [210, 160] },
  { turn: -48, above: 41, far: 620, at: [10, 0, -30], middle: [190, 140], lens: 700 },
  { turn: 0, above: 0, far: 1100, at: [0, 80, 0], middle: [210, 150] },
  { turn: 12, above: 30, far: 330, at: [0, 20, 0], middle: [210, 150], lens: 300 },
];
test("what stands in space is where our own numbers say, for every point of every shape", async ({
  page,
}) => {
  const roll = dice(77);
  const spot = (): Spot => [roll() * 260 - 130, roll() * 140, roll() * 200 - 60];
  const wave = Array.from({ length: 40 }, (_, k): Spot => {
    const across = (k / 39 - 0.5) * 300;
    return [across, 60 + 40 * Math.sin(k / 4), 90 - k * 3];
  });
  const [one, other, third] = [spot(), spot(), spot()];
  /** The same shapes, with each of their points where `see` says. */
  const drawnBy = (see: (at: Spot) => Spot | Point): readonly Drawn[] => {
    const all = wave.map(see);
    const floor = wave.map(([x, , z]) => see([x, 0, z]));
    return [
      { upper: all, lower: floor, how: { ink: 0x8080c0ff, until: 0x304030ff } },
      { line: all, how: { ink: 0xffffffff, thick: 2, glow: 9, shine: 0.4 } },
      { from: see(one), to: see(other), how: { ink: 0xff8040ff, thick: 3 } },
      { from: see(third), to: see(third), how: { ink: 0x40ff80ff, thick: 9 } },
    ];
  };
  for (const [k, eye] of EYES.entries()) {
    // Each picture is a lot to look through. So every eye has one of the scales, and all of them come up.
    const [camera, scale] = [cameraOf(eye), SCALES[k % SCALES.length] ?? 1];
    const ours = await draw(
      page,
      drawnBy((at) => at),
      { scale, camera },
    );
    const theirs = await draw(
      page,
      drawnBy((at) => inSpace(camera, at)),
      { scale },
    );
    const off = ours.light.map((light, n) => Math.abs(light - (theirs.light[n] ?? 0)));
    expect(theirs.light.filter((light) => light > 30).length).toBeGreaterThan(1500);
    // Depth counts in sixteenths of a pixel. So a soft edge can be a bit lighter or darker.
    expect(off.reduce((most, far) => Math.max(most, far), 0)).toBeLessThan(40);
    expect(off.filter((far) => far > 12).length / off.length).toBeLessThan(0.002);
  }
});

test("a sheet with a back is only there for whoever sees its front, from any side", async ({
  page,
}) => {
  const roll = dice(4242);
  const seen: string[] = [];
  let fronts = 0;
  for (let k = 0; k < 40; k++) {
    const eye: Eye = {
      ...{ turn: roll() * 360 - 180, above: roll() * 80, far: 700 + roll() * 600 },
      ...{ at: [0, 40, 0], middle: [210, 150] },
    };
    const camera = cameraOf(eye);
    // A wall that stands anywhere on the floor. Its first point is on the left for whoever sees its front.
    const [x, z, u, w] = [0, 0, 0, 0].map(() => roll() * 200 - 100) as [
      number,
      number,
      number,
      number,
    ];
    const upper: readonly Spot[] = [
      [x, 80, z],
      [u, 80, w],
    ];
    const lower: readonly Spot[] = [
      [x, 0, z],
      [u, 0, w],
    ];
    // Around its corners, it goes to the right as one sees it. That's its front, wherever the eye stands.
    const around = [...upper, ...[...lower].reverse()].map((spot) => inSpace(camera, spot));
    const area = around.reduce((sum, [left, top], n) => {
      const [right = 0, bottom = 0] = around[(n + 1) % 4] ?? [];
      return sum + (left * bottom - right * top) / 2;
    }, 0);
    // So thin, nobody can say.
    if (Math.abs(area) < 60) {
      continue;
    }
    const isFront = area > 0;
    fronts += isFront ? 1 : 0;
    const how = { ink: WHITE, hasBack: true };
    const { light } = await draw(page, [{ upper, lower, how }], { camera });
    const isThere = light.some((one) => one > 100);
    if (isThere !== isFront) {
      seen.push(`${k}: ${isThere ? "there" : "gone"}, with ${area}`);
    }
  }
  expect(seen).toEqual([]);
  // Both of them came up.
  expect(fronts).toBeGreaterThan(8);
  expect(fronts).toBeLessThan(32);
});
