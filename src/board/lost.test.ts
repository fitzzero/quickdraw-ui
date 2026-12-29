import { describe, expect, it } from "vitest";
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import type { Sent, Stroke, Who } from "#board/wire";
import type { Change } from "#bones/act";
import { writeText } from "#bones/text";
import { type Box, entries, equal, type Tree } from "#bones/tree";

const LONG = process.env["BOARD_LONG"] === "1";
const LOST_ROUNDS = LONG ? 400 : 40;

const ADA: Who = { id: "a", name: "Ada" };
const BEN: Who = { id: "b", name: "Ben" };
const CLEO: Who = { id: "c", name: "Cleo" };
const WHO: readonly Who[] = [ADA, BEN, CLEO];

interface Rng {
  readonly next: () => number;
  readonly pick: <T>(list: readonly T[]) => T;
}

function mulberry(seed: number): Rng {
  let state = seed | 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  return { next, pick };
}

function allMarked(tree: Tree): { readonly mark: number; readonly path: string }[] {
  const out: { readonly mark: number; readonly path: string }[] = [];
  const walk = (list: readonly Box[], prefix: string): void => {
    for (const box of list) {
      out.push({ mark: box.thick ?? -1, path: prefix + box.name });
      walk(box.inside ?? [], `${prefix + box.name}.`);
    }
  };
  walk(tree.boxes, "");
  return out;
}

type DownMsg =
  | { readonly stroke: Stroke }
  | { readonly reply: string; readonly n?: number; readonly taken: boolean };

interface SimRound {
  room: Room;
  readonly pages: readonly Copy[];
  readonly up: Sent[][];
  readonly down: DownMsg[][];
  readonly made: Set<number>;
  readonly waited: number[];
  readonly isGone: boolean[];
  marks: number;
}

function pickSimChange(rng: Rng, sim: SimRound, page: Copy): Change {
  const list = allMarked(page.shown);
  const inner = list.filter((one) => one.path !== "Home");
  const r = inner.length === 0 ? 0 : rng.next();
  const spot = r < 0.6 ? rng.pick(list) : rng.pick(inner);
  const name = rng.pick(["Box", "Box", "Text", "Row"]);
  if (r < 0.6) {
    sim.marks += 1;
    sim.made.add(sim.marks);
    return { do: "add", into: spot.path, box: { name, thick: sim.marks } };
  }
  if (r < 0.75) {
    return { do: "set", box: spot.path, facts: { wide: 100 + Math.floor(rng.next() * 800) } };
  }
  if (r < 0.9) {
    return { do: "rename", box: spot.path, name: rng.pick(["Box", "Save", "Row"]) };
  }
  return { do: "move", box: spot.path, into: rng.pick(list).path };
}

function simSend(sim: SimRound, k: number): void {
  if (sim.isGone[k]) {
    return;
  }
  const page = sim.pages[k] as Copy;
  const queueUp = sim.up[k] as Sent[];
  const queueDown = sim.down[k] as DownMsg[];
  sim.waited[k] = (sim.waited[k] ?? 0) + 1;
  const canRetry =
    (sim.waited[k] ?? 0) % 7 === 0 &&
    queueUp.length === 0 &&
    !queueDown.some((d) => "reply" in d || d.stroke.page === page.page);
  const sent = page.next() ?? (canRetry ? page.retry() : undefined);
  if (sent) {
    queueUp.push(sent);
  }
}

function simTake(sim: SimRound, k: number): void {
  const sent = (sim.up[k] as Sent[]).shift();
  if (!sent) {
    return;
  }
  const before = sim.room.n;
  const cloned = JSON.parse(JSON.stringify(sent)) as Sent;
  const { stroke, isTaken } = sim.room.take(cloned, WHO[k] as Who);
  if (stroke && stroke.n > before) {
    for (const [j, line] of sim.down.entries()) {
      if (!sim.isGone[j]) {
        line.push({ stroke });
      }
    }
  }
  if (!sim.isGone[k]) {
    (sim.down[k] as DownMsg[]).push({
      reply: sent.id,
      ...(stroke && { n: stroke.n }),
      taken: isTaken === true,
    });
  }
}

function simHear(sim: SimRound, k: number): void {
  const item = (sim.down[k] as DownMsg[]).shift();
  if (!item) {
    return;
  }
  const page = sim.pages[k] as Copy;
  if ("stroke" in item) {
    page.hear(item.stroke);
  } else {
    page.ack(item.reply, {
      ...(item.n !== undefined && { n: item.n }),
      ...(item.taken && { isTaken: true }),
      wrong: [],
    });
  }
}

function simDrop(rng: Rng, sim: SimRound, k: number): void {
  sim.isGone[k] = true;
  (sim.down[k] as DownMsg[]).length = 0;
  if (rng.next() < 0.6) {
    (sim.up[k] as Sent[]).length = 0;
  }
}

function simBack(sim: SimRound, k: number): void {
  if (!sim.isGone[k]) {
    return;
  }
  sim.isGone[k] = false;
  const page = sim.pages[k] as Copy;
  const queueUp = sim.up[k] as Sent[];
  page.open(JSON.parse(JSON.stringify(sim.room.start())) as ReturnType<Room["start"]>);
  const again = page.retry();
  if (again && !queueUp.some((s) => s.id === again.id)) {
    queueUp.push(again);
  }
}

function simStop(rng: Rng, sim: SimRound): void {
  for (const k of [0, 1, 2]) {
    while ((sim.up[k] as Sent[]).length > 0 && rng.next() < 0.5) {
      simTake(sim, k);
    }
    (sim.up[k] as Sent[]).length = 0;
    (sim.down[k] as DownMsg[]).length = 0;
    sim.isGone[k] = true;
  }
  sim.room = new Room(
    JSON.parse(JSON.stringify(sim.room.start())) as ReturnType<Room["start"]>,
    () => 0,
  );
}

function runSimStep(rng: Rng, sim: SimRound, stopsAndDrops: boolean): void {
  const k = Math.floor(rng.next() * 3);
  const r = rng.next();
  if (r < 0.28) {
    const page = sim.pages[k] as Copy;
    const one = pickSimChange(rng, sim, page);
    const did = page.make([one]);
    if (one.do === "add" && did.did.length === 0) {
      sim.made.delete(sim.marks);
    }
    return;
  }
  if (r < 0.31) {
    if (stopsAndDrops) {
      simStop(rng, sim);
    }
    return;
  }
  if (r < 0.34) {
    if (stopsAndDrops) {
      simDrop(rng, sim, k);
    }
    return;
  }
  if (r < 0.42) {
    simBack(sim, k);
    return;
  }
  rng.pick([simSend, simTake, simHear])(sim, k);
}

function runOneNeverLostRound(rng: Rng, startMarks: number, stopsAndDrops: boolean): number {
  const room = new Room(
    {
      n: 0,
      text: "Home: screen, 390 x 844, 1 thick\n  Head: 2 thick\n  List: 3 thick\n",
      beside: {},
    },
    () => 0,
  );
  const sim: SimRound = {
    room,
    pages: WHO.map((who) => new Copy(who.id, room.start())),
    up: [[], [], []],
    down: [[], [], []],
    made: new Set<number>(),
    waited: [0, 0, 0],
    isGone: [false, false, false],
    marks: startMarks,
  };

  for (let i = 0; i < 90; i++) {
    runSimStep(rng, sim, stopsAndDrops);
  }
  for (const k of [0, 1, 2]) {
    simBack(sim, k);
  }
  let turns = 0;
  while (
    turns < 6000 &&
    (sim.pages.some((p) => p.mine.length > 0) ||
      sim.up.some((l) => l.length > 0) ||
      sim.down.some((l) => l.length > 0))
  ) {
    rng.pick([simSend, simTake, simHear])(sim, Math.floor(rng.next() * 3));
    turns += 1;
  }

  expect(turns).toBeLessThan(6000);
  const text = writeText(sim.room.tree);
  for (const page of sim.pages) {
    expect(writeText(page.shown)).toBe(text);
  }
  const present = allMarked(sim.room.tree).map(({ mark }) => mark);
  expect(new Set(present).size).toBe(present.length);
  const lost = [...sim.made].filter((mark) => !present.includes(mark));
  expect(lost).toEqual([]);
  return sim.marks;
}

function runNeverLostSimulation(seed: number, rounds: number, stopsAndDrops: boolean): void {
  const rng = mulberry(seed);
  let marks = 1000;
  for (let round = 0; round < rounds; round++) {
    marks = runOneNeverLostRound(rng, marks, stopsAndDrops);
  }
}

describe("what I draw is never lost", () => {
  it("carries waiting addresses back through prior own strokes, through foreign moves, and forward again", () => {
    const room = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  Head\n  List\n",
        beside: {},
      },
      () => 0,
    );
    const ada = new Copy("p-ada", room.start());
    const ben = new Copy("p-ben", room.start());

    // Ada renames Head -> Row, then draws Save into Home.List while offline/waiting.
    ada.make([{ do: "rename", box: "Home.Head", name: "Row" }]);
    ada.make([
      { do: "add", into: "Home.List", box: { name: "Save", kind: "button", words: "Save" } },
    ]);

    // Meanwhile Ben moves List into Head on the server.
    ben.make([{ do: "move", box: "Home.List", into: "Home.Head" }]);
    const benSent = ben.next() as Sent;
    const benStroke = room.take(benSent, BEN).stroke as Stroke;
    ben.hear(benStroke);
    ben.ack(benSent.id, { n: benStroke.n, wrong: [] });
    ada.hear(benStroke);

    // Ada's waiting strokes now land Save inside Home.Row.List without losing it.
    while (ada.mine.length > 0) {
      const sent = ada.next() as Sent;
      const res = room.take(sent, ADA);
      const stroke = res.stroke as Stroke;
      ada.hear(stroke);
      ben.hear(stroke);
      ada.ack(sent.id, { n: stroke.n, wrong: [] });
    }
    expect(writeText(room.tree).trim()).toBe(
      'Home: screen, 390 x 844\n  Row\n    List\n      "Save": button',
    );
    expect(equal(ada.shown, room.tree)).toBe(true);
    expect(equal(ben.shown, room.tree)).toBe(true);
  });

  it("carries addresses across several changes within one stroke on both Copy and Room.take", () => {
    const room = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  Head\n  List\n",
        beside: {},
      },
      () => 0,
    );
    const benRes = room.take(
      {
        id: "ben:1",
        page: "p-ben",
        at: 0,
        changes: [{ do: "move", box: "Home.List", into: "Home.Head" }],
      },
      BEN,
    );
    expect(benRes.stroke?.n).toBe(1);

    const adaRes = room.take(
      {
        id: "ada:1",
        page: "p-ada",
        at: 0,
        changes: [
          { do: "rename", box: "Home.Head", name: "Row" },
          { do: "add", into: "Home.List", box: { name: "Save", kind: "button", words: "Save" } },
        ],
      },
      ADA,
    );
    expect(adaRes.wrong).toEqual([]);
    expect(writeText(room.tree).trim()).toBe(
      'Home: screen, 390 x 844\n  Row\n    List\n      "Save": button',
    );
  });

  it("rolls later waiting strokes back when an earlier move is refused, and tells in one sentence when a parent was deleted", () => {
    const room = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  Card\n  Footer\n",
        beside: {},
      },
      () => 0,
    );
    const ada = new Copy("p-ada", room.start());

    room.hold({ box: "Home.Card", does: "carries" }, BEN, "p-ben");
    ada.make([{ do: "move", box: "Home.Card", into: "Home.Footer" }]);
    ada.make([
      { do: "add", into: "Home.Footer.Card", box: { name: "Save", kind: "button", words: "Save" } },
    ]);

    const firstSent = ada.next() as Sent;
    const refusedMove = room.take(firstSent, ADA);
    expect(refusedMove.stroke).toBeUndefined();
    ada.ack(firstSent.id, refusedMove);

    const secondSent = ada.next() as Sent;
    const saved = room.take(secondSent, ADA);
    expect(saved.wrong).toEqual([]);
    ada.hear(saved.stroke as Stroke);
    ada.ack(secondSent.id, { n: saved.stroke?.n, wrong: [] });
    expect(writeText(room.tree).trim()).toBe(
      'Home: screen, 390 x 844\n  Card\n    "Save": button\n  Footer',
    );
    expect(equal(ada.shown, room.tree)).toBe(true);

    ada.make([
      { do: "add", into: "Home.Footer", box: { name: "Hint", kind: "text", words: "Hi" } },
    ]);
    const delRes = room.take(
      { id: "ben:del", page: "p-ben", at: room.n, changes: [{ do: "remove", box: "Home.Footer" }] },
      BEN,
    );
    const notice = ada.hear(delRes.stroke as Stroke);
    expect(notice).toBe(
      '"Footer" was deleted by someone else, so what you drew in it was left out.',
    );
    expect(ada.mine).toEqual([]);
    expect(equal(ada.shown, room.tree)).toBe(true);
  });

  it("preserves waiting boxes without a false rollback notice when two servers merge and renumber strokes", () => {
    const baseRoom = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  One\n  Two\n",
        beside: {},
      },
      () => 0,
    );
    baseRoom.take(
      {
        id: "init:1",
        page: "p-cleo",
        at: 0,
        changes: [{ do: "set", box: "Home", facts: { high: 850 } }],
      },
      CLEO,
    );
    const sharedSnapshot = JSON.parse(JSON.stringify(baseRoom.start())) as ReturnType<
      Room["start"]
    >;

    // Old server A and new server B both boot from sharedSnapshot (n = 1).
    const serverA = new Room(sharedSnapshot, () => 0);
    const serverB = new Room(sharedSnapshot, () => 0);
    const ada = new Copy("p-ada", serverA.start());

    // On old server A: Cleo renames Home.Two -> Home.Archive (n = 2), Ada adds Badge into Archive (n = 3).
    const cleoOnA = serverA.take(
      {
        id: "cleo:a2",
        page: "p-cleo",
        at: 1,
        changes: [{ do: "rename", box: "Home.Two", name: "Archive" }],
      },
      CLEO,
    );
    ada.hear(cleoOnA.stroke as Stroke);
    ada.make([{ do: "add", into: "Home.Archive", box: { name: "Badge", wide: 40 } }]);
    const adaCommitted = ada.next() as Sent;
    const adaOnA = serverA.take(adaCommitted, ADA);
    ada.hear(adaOnA.stroke as Stroke);
    ada.ack(adaCommitted.id, { n: adaOnA.stroke?.n, wrong: [] });

    // Ada now queues two more strokes on old server A: m1 gets acked at n = 4 (without WS hear), m2 stays local!
    ada.make([{ do: "add", into: "Home.One", box: { name: "Draft", high: 50 } }]);
    const m1Sent = ada.next() as Sent;
    const m1OnA = serverA.take(m1Sent, ADA);
    ada.ack(m1Sent.id, { n: m1OnA.stroke?.n, wrong: [] }); // confirmedN = 4 on server A!
    ada.make([
      { do: "add", into: "Home.One.Draft", box: { name: "Label", kind: "text", words: "Hi" } },
    ]);

    // Meanwhile on new server B: Ben renames Home.One -> Home.Shop at n = 2!
    serverB.take(
      {
        id: "ben:b2",
        page: "p-ben",
        at: 1,
        changes: [{ do: "rename", box: "Home.One", name: "Shop" }],
      },
      BEN,
    );
    // Server B takes over Server A's board and replays A's strokes (cleo:a2, adaCommitted, m1Sent) on top -> n = 3, 4, 5!
    serverB.take(
      {
        id: "cleo:a2",
        page: "p-cleo",
        at: 1,
        changes: [{ do: "rename", box: "Home.Two", name: "Archive" }],
      },
      CLEO,
    );
    serverB.take({ ...adaCommitted, at: 1 }, ADA);
    serverB.take({ ...m1Sent, at: 1 }, ADA);
    expect(serverB.n).toBe(5);

    // Ada reconnects to Server B: ids match in `done` under new numbers, zero warning, m1 not duplicated, m2 lands in Home.Shop.Draft!
    const handoffNotice = ada.open(
      JSON.parse(JSON.stringify(serverB.start())) as ReturnType<Room["start"]>,
    );
    expect(handoffNotice).toBeUndefined();
    expect(ada.mine).toHaveLength(1);

    const m2Sent = ada.next() as Sent;
    const m2Res = serverB.take(m2Sent, ADA);
    expect(m2Res.wrong).toEqual([]);
    ada.hear(m2Res.stroke as Stroke);
    ada.ack(m2Sent.id, { n: m2Res.stroke?.n, wrong: [] });

    expect(writeText(serverB.tree).trim()).toBe(
      'Home: screen, 390 x 850\n  Shop\n    Draft: 50 high\n      Label: text "Hi"\n  Archive\n    Badge: 40 wide',
    );
    expect(equal(ada.shown, serverB.tree)).toBe(true);
  });

  it("replays zero waiting strokes when sending and confirming 200 waiting strokes that match shown", () => {
    const groups: Box[] = Array.from({ length: 19 }, (_g, g) => ({
      name: `Group${g + 1}`,
      inside: Array.from({ length: 9 }, (_b, b) => ({ name: `Item${b + 1}`, wide: 100 })),
    }));
    const extras: Box[] = Array.from({ length: 9 }, (_e, e) => ({
      name: `Extra${e + 1}`,
      wide: 80,
    }));
    const startTree: Tree = {
      boxes: [
        { name: "Home", kind: "screen", wide: 1280, high: 800, inside: [...groups, ...extras] },
      ],
      arrows: [],
    };
    // 1 + 19 * (1 + 9) + 9 = 200 boxes.
    expect(entries(startTree).length).toBe(200);

    const room = new Room({ n: 0, text: writeText(startTree), beside: {} }, () => 0);
    const ada = new Copy("p-ada", room.start());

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
    expect(ada.mine).toHaveLength(200);

    const before = ada.replayed;
    while (ada.mine.length > 0) {
      const sent = ada.next() as Sent;
      const res = room.take(sent, ADA);
      const stroke = res.stroke as Stroke;
      ada.hear(stroke);
      ada.ack(sent.id, { n: stroke.n, wrong: [] });
    }
    expect(ada.replayed - before).toBe(0);
    expect(ada.mine).toEqual([]);
    expect(equal(ada.shown, room.tree)).toBe(true);
  });

  it("replays zero waiting strokes on a 4,750-box board for commuting foreign strokes, and 20 once on a direct collision", () => {
    // 50 pages * 95 boxes/page (1 screen + 6 groups * (1 + 14 items) + 4 footer items) = 4,750 boxes.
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
    const startTree: Tree = { boxes: pages, arrows: [] };
    expect(entries(startTree).length).toBe(4_750);

    const room = new Room({ n: 0, text: writeText(startTree), beside: {} }, () => 0);
    const ada = new Copy("p-ada", room.start());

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
    expect(ada.mine).toHaveLength(20);

    // 20 foreign strokes (renames, moves, sets on Page1's other groups and on Page2..Page21): 0 waiting strokes re-done.
    const beforeCommuting = ada.replayed;
    for (let i = 0; i < 20; i++) {
      const k = Math.floor(i / 4) + 1;
      const changeInRoom: Change =
        i % 4 === 0
          ? { do: "rename", box: `Page1.Group5.Item${k}`, name: `Renamed${k}` }
          : i % 4 === 1
            ? { do: "move", box: `Page1.Group6.Item${k + 1}`, into: "Page1" }
            : i % 4 === 2
              ? { do: "set", box: "Page1.Group6.Item1", facts: { wide: 120 + i } }
              : { do: "set", box: `Page${i + 2}.Group1.Item1`, facts: { wide: 140 + i } };
      const res = room.take(
        { id: `ben:${i + 1}`, page: "p-ben", at: room.n, changes: [changeInRoom] },
        BEN,
      );
      ada.hear(res.stroke as Stroke);
    }
    expect(ada.replayed - beforeCommuting).toBe(0);

    // A direct foreign move of Page1.Group1 (one of Ada's edited containers) replays the 20 waiting strokes once.
    const beforeCollide = ada.replayed;
    const collide = room.take(
      {
        id: "ben:collide",
        page: "p-ben",
        at: room.n,
        changes: [{ do: "move", box: "Page1.Group1", into: "Page1.Group5" }],
      },
      BEN,
    );
    ada.hear(collide.stroke as Stroke);
    expect(ada.replayed - beforeCollide).toBe(20);
    expect(ada.mine).toHaveLength(20);
  });

  it("loses no drawn box across random 3-page rounds without restarts or drops", () => {
    for (const seed of [1, 2, 3]) {
      runNeverLostSimulation(seed, LOST_ROUNDS, false);
    }
  }, 60_000);

  it("loses no drawn box across random 3-page rounds with mid-flight restarts and connection drops", () => {
    for (const seed of [1, 2, 3]) {
      runNeverLostSimulation(seed, LOST_ROUNDS, true);
    }
  }, 60_000);
});
