// How long `Copy` takes to hear incoming strokes on a 4,750-box board with 20 waiting strokes, and
// to send and confirm 200 waiting strokes on a 200-box board. And how long `Room` takes for one stroke
// with 500 changes on a page with 2,000 boxes. Run by hand while nothing else runs:
// node scripts/speed-board.ts
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import type { Sent, Stroke, Who } from "#board/wire";
import type { Change } from "#bones/act";
import { writeText } from "#bones/text";
import { type Box, entries, type Tree } from "#bones/tree";

const ADA: Who = { id: "a", name: "Ada" };
const BEN: Who = { id: "b", name: "Ben" };

const at = (list: readonly number[], part: number): string =>
  `${([...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * part)] ?? 0).toFixed(2)} ms`;

function make4750Board(): Tree {
  const pages: Box[] = Array.from({ length: 50 }, (_p, p) => ({
    name: `Page${p + 1}`,
    kind: "screen",
    wide: 1280,
    high: 800,
    inside: [
      ...Array.from({ length: 6 }, (_g, g) => ({
        name: `Group${g + 1}`,
        inside: Array.from({ length: 14 }, (_b, b) => ({ name: `Item${b + 1}`, wide: 100 })),
      })),
      ...Array.from({ length: 4 }, (_f, f) => ({ name: `Foot${f + 1}`, high: 40 })),
    ],
  }));
  return { boxes: pages, arrows: [] };
}

function queue20Waiting(ada: Copy): void {
  for (let i = 0; i < 4; i++) {
    ada.make([{ do: "rename", box: `Page1.Group${i + 1}`, name: `RowGroup${i + 1}` }]);
    for (let j = 0; j < 4; j++) {
      ada.make([
        {
          do: "add",
          into: `Page1.RowGroup${i + 1}`,
          box: { name: `Draft${i * 4 + j + 1}`, wide: 80 },
        },
      ]);
    }
  }
}

function timeIncomingHear(
  tree: Tree,
  count: number,
  buildChange: (k: number) => Change,
): readonly number[] {
  const room = new Room({ n: 0, text: writeText(tree), beside: {} }, Date.now);
  const ada = new Copy("p-ada", room.start());
  queue20Waiting(ada);
  const strokes: Stroke[] = [];
  for (let k = 0; k < count + 20; k++) {
    const res = room.take(
      { id: `ben:${k + 1}`, page: "p-ben", at: room.n, changes: [buildChange(k)] },
      BEN,
    );
    if (res.stroke) {
      strokes.push(res.stroke);
    }
  }
  for (let k = 0; k < 20; k++) {
    ada.hear(strokes[k] as Stroke);
  }
  const times: number[] = [];
  for (let k = 20; k < strokes.length; k++) {
    const start = performance.now();
    ada.hear(strokes[k] as Stroke);
    times.push(performance.now() - start);
  }
  return times;
}

function make200Board(): Tree {
  const groups: Box[] = Array.from({ length: 19 }, (_g, g) => ({
    name: `Group${g + 1}`,
    inside: Array.from({ length: 9 }, (_b, b) => ({ name: `Item${b + 1}`, wide: 100 })),
  }));
  const extras: Box[] = Array.from({ length: 9 }, (_e, e) => ({ name: `Extra${e + 1}`, wide: 80 }));
  return {
    boxes: [
      { name: "Home", kind: "screen", wide: 1280, high: 800, inside: [...groups, ...extras] },
    ],
    arrows: [],
  };
}

function queue200Waiting(ada: Copy): void {
  for (let i = 0; i < 200; i++) {
    const g = (i % 19) + 1;
    const b = (i % 9) + 1;
    if (i % 4 === 0) {
      ada.make([{ do: "add", into: `Home.Group${g}`, box: { name: `Note${i + 1}`, high: 24 } }]);
    } else if (i % 4 === 1) {
      ada.make([{ do: "set", box: `Home.Group${g}.Item${b}`, facts: { wide: 110 + i } }]);
    } else if (i % 4 === 2) {
      ada.make([{ do: "set", box: `Home.Extra${(i % 9) + 1}`, facts: { high: 40 + (i % 30) } }]);
    } else {
      ada.make([{ do: "add", into: "Home", box: { name: `Chip${i + 1}`, wide: 60 } }]);
    }
  }
}

function time200Drain(startText: string): { readonly copyMs: number; readonly totalMs: number } {
  const room = new Room({ n: 0, text: startText, beside: {} }, Date.now);
  const ada = new Copy("p-ada", room.start());
  queue200Waiting(ada);
  let copyMs = 0;
  const startAll = performance.now();
  while (ada.mine.length > 0) {
    const c0 = performance.now();
    const sent = ada.next() as Sent;
    copyMs += performance.now() - c0;
    const res = room.take(sent, ADA);
    const stroke = res.stroke as Stroke;
    const c1 = performance.now();
    ada.hear(stroke);
    ada.ack(sent.id, { n: stroke.n, wrong: [] });
    copyMs += performance.now() - c1;
  }
  return { copyMs, totalMs: performance.now() - startAll };
}

/** The largest page there can be: all in one row, or in groups of ten. */
function make2000Page(isInRow: boolean): Tree {
  const item = (k: number): Box => ({ name: `Item${k}`, kind: "text", words: "Hello" });
  const inside: readonly Box[] = isInRow
    ? Array.from({ length: 1999 }, (_, k) => item(k))
    : Array.from({ length: 199 }, (_g, g) => ({
        name: `Group${g}`,
        inside: Array.from({ length: 9 }, (_b, b) => item(b)),
      }));
  return { boxes: [{ name: "Home", kind: "screen", inside }], arrows: [] };
}

function time500Changes(tree: Tree): number {
  const room = new Room({ n: 0, text: writeText(tree), beside: {} }, () => 0);
  const paths = entries(tree).flatMap(({ path, box }) => (box.kind === "text" ? [path] : []));
  const changes = Array.from({ length: 500 }, (_, k): Change => {
    const box = paths[(k * 3) % paths.length] as string;
    return { do: "set", box, facts: { wide: 100 + k } };
  });
  const start = performance.now();
  const { wrong } = room.take({ id: "much", page: "p-ben", at: 0, changes }, BEN);
  const time = performance.now() - start;
  if (wrong.length > 0) {
    throw new Error(wrong.join());
  }
  return time;
}

const board4750 = make4750Board();
const otherPage = timeIncomingHear(board4750, 200, (k) => ({
  do: "set",
  box: `Page${(k % 49) + 2}.Group1.Item1`,
  facts: { wide: 100 + (k % 80) },
}));
const samePageDisjoint = timeIncomingHear(board4750, 200, (k) =>
  k % 2 === 0
    ? { do: "set", box: "Page1.Group6.Item1", facts: { wide: 100 + (k % 80) } }
    : { do: "set", box: "Page1.Group5.Item2", facts: { high: 40 + (k % 50) } },
);
const samePageCollide = timeIncomingHear(board4750, 120, (k) =>
  k % 2 === 0
    ? { do: "move", box: "Page1.Group1", into: "Page1.Group5" }
    : { do: "move", box: "Page1.Group5.Group1", into: "Page1" },
);

const board200 = make200Board();
const text200 = writeText(board200);
for (let warm = 0; warm < 5; warm++) {
  time200Drain(text200);
}
const drains = Array.from({ length: 25 }, () => time200Drain(text200));
const copyDrains = drains.map((d) => d.copyMs);
const totalDrains = drains.map((d) => d.totalMs);

const [inRow, inGroups] = [true, false].map((isInRow) => {
  const page = make2000Page(isInRow);
  return Array.from({ length: 9 }, () => time500Changes(page));
}) as [number[], number[]];

console.log(`${entries(board4750).length} boxes on the board, 20 waiting strokes on Page1`);
console.log(
  `another page: ${at(otherPage, 0.5)}, the slowest 5% ${at(otherPage, 0.95)}. The limit is 5 ms`,
);
console.log(
  `same page, other boxes: ${at(samePageDisjoint, 0.5)}, the slowest 5% ${at(samePageDisjoint, 0.95)}. The limit is 5 ms`,
);
console.log(
  `same page, moving edited container (20 strokes replayed): ${at(samePageCollide, 0.5)}, the slowest 5% ${at(samePageCollide, 0.95)}. The limit is 5 ms`,
);
console.log(
  `${entries(board200).length} boxes on the board, 200 waiting strokes sent and confirmed`,
);
console.log(
  `Copy work: ${at(copyDrains, 0.5)}, the slowest 5% ${at(copyDrains, 0.95)}. The limit is 500 ms`,
);
console.log(`Copy + Room.take: ${at(totalDrains, 0.5)}, the slowest 5% ${at(totalDrains, 0.95)}`);
console.log(
  `one stroke with 500 changes on a page with 2,000 boxes: ${at(inRow, 0.5)} when all are in one row, ${at(inGroups, 0.5)} in groups. A room takes ${new Room(undefined, () => 0).patience} ms at most`,
);
