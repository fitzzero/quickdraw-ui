// What somebody has drawn is still there, or can come back.
import { describe, expect, it } from "vitest";
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { entries } from "#bones/tree";
import { Copy } from "#board/copy";
import { KEEP, KEEP_DONE, Room } from "#board/room";
import { clone, Way } from "#board/shaky";
import { KNOWS, LEAVE_OPEN, LOAD_AGAIN, whyOld } from "#board/stored";
import { Strokes } from "#board/strokes";
import { AWAY_TOO_LONG } from "#board/sync";
import { rest } from "#board/table";
import type { Sent, Start, Stroke } from "#board/wire";

const ada = { id: "ada", name: "Ada" };
const ben = { id: "ben", name: "Ben" };
const words = (box: string, says: string): readonly Change[] => [
  { do: "set", box, facts: { words: says } },
];
const add = (name: string, into = "Home"): readonly Change[] => [
  { do: "add", into, box: { name } },
];

describe("what waits on a page that is older than its board", () => {
  const BEGIN = 'Home: screen\n  Title: title "Hi"\n  Volume: button "Loud"\n  Panel\n  Drawer\n';
  /** A newer server has made a slider of the button. Only that one knows what this is. */
  const aSlider = (text: string): string => text.replace("Volume: button", "Volume: slider");
  /** And here it has written the name of a box in a way that nobody knew before. So this page doesn't see that box. */
  const unread = (text: string): string => text.replace(/^ {2}(Panel|Side)$/m, "  $1/");
  async function backAt(
    drawn: readonly (readonly Change[])[],
    meanwhile: readonly Change[] = [],
    view = aSlider,
  ) {
    const newer = (one: Room): Start => {
      const { text, ...start } = one.start();
      return { ...start, text: view(text), words: KNOWS + 1 };
    };
    const [room, way] = [new Room({ n: 0, text: BEGIN, beside: {} }, () => 0), new Way("Ada")];
    const signs: (string | undefined)[] = [];
    const page: Strokes = new Strokes(way, {
      say: () => {},
      settle: () => signs.push(whyOld(page.copy)),
    });
    way.follow = (heard) => {
      way.heard = heard;
      if (way.isUp) {
        queueMicrotask(() => heard(clone(newer(room))));
      }
      return () => {};
    };
    page.open();
    way.heard(room.start());
    drawn.forEach((changes) => page.make(changes));
    way.broken.shift()?.();
    await rest();
    room.take({ id: "b1", page: "b", at: 0, changes: meanwhile }, ben);
    way.isUp = true;
    way.heard(clone(newer(room)));
    for (let turn = 0; turn < 20; turn++) {
      const sent = way.there.shift() as Sent | undefined;
      if (sent) {
        const before = room.n;
        const { stroke, ...answer } = room.take(sent, ada);
        if (stroke && stroke.n > before) {
          way.heard(clone(stroke));
        }
        way.tell(sent.id, { n: stroke?.n, ...answer });
        way.back.shift()?.();
      }
      // eslint-disable-next-line no-await-in-loop -- The next one only goes after that.
      await rest();
    }
    return { room, page, signs };
  }

  it.each([
    ["behind another one", [words("Home.Title", "Hello"), words("Home.Volume", "Very loud")]],
    ["the first one", [words("Home.Volume", "Very loud"), words("Home.Title", "Hello")]],
  ])("goes out as it was drawn, also what this page can't do itself: %s", async (_, drawn) => {
    const { room, page, signs } = await backAt([...drawn, add("Mine")]);
    expect(room.start().text).toBe(
      'Home: screen\n  Title: title "Hello"\n  Volume: button "Very loud"\n  Panel\n  Drawer\n  Mine\n',
    );
    expect(page.copy.mine).toEqual([]);
    // Nobody shall load a page again that still has something.
    expect(signs).toContain(LEAVE_OPEN);
    expect(signs.at(-1)).toBe(LOAD_AGAIN);
  });

  it("follows names that others have taken or given meanwhile", async () => {
    const drawn = [add("Mine", "Home.Panel"), add("In it", "Home.Panel.Mine")];
    const { room } = await backAt(
      [...drawn, words("Home.Volume", "Very loud")],
      [...add("Mine", "Home.Panel"), { do: "rename", box: "Home.Panel", name: "Side" }],
    );
    expect(room.start().text).toContain(
      'Volume: button "Very loud"\n  Side\n    Mine\n    Mine 2\n      In it\n  Drawer\n',
    );
  });

  it("follows a box that this page itself has moved, although it doesn't see it any more", async () => {
    const drawn: readonly (readonly Change[])[] = [
      [{ do: "move", box: "Home.Volume", into: "Home.Panel" }],
      [{ do: "rename", box: "Home.Panel.Volume", name: "Sound" }],
      words("Home.Panel.Sound", "Very loud"),
      [{ do: "move", box: "Home.Panel.Sound", into: "Home.Drawer" }],
    ];
    const { room } = await backAt(drawn, [{ do: "rename", box: "Home.Drawer", name: "Side" }]);
    expect(room.start().text).toContain('  Panel\n  Side\n    Sound: button "Very loud"\n');
  });

  it("gives a box the next number where it can't read who has the name", async () => {
    const drawn: readonly (readonly Change[])[] = [
      add("Box", "Home.Panel"),
      [{ do: "set", box: "Home.Panel.Box", facts: { wide: 40 } }],
      [{ do: "move", box: "Home.Title", into: "Home.Panel" }],
      words("Home.Panel.Title", "Hello"),
      [{ do: "move", box: "Home.Panel.Title", into: "Home.Drawer" }],
    ];
    const meanwhile = [
      ...[...add("Box", "Home.Panel"), ...add("Box 2", "Home.Panel")],
      ...[...add("Title", "Home.Panel"), ...add("Title", "Home.Drawer")],
      { do: "rename", box: "Home.Panel", name: "Side" } as const,
    ];
    const { room, page } = await backAt(drawn, meanwhile, unread);
    expect(page.copy.mine).toEqual([]);
    expect(entries(room.tree).map(({ path }) => path)).toEqual([
      ...["Home", "Home.Volume", "Home.Side"],
      ...["Home.Side.Box 3", "Home.Side.Box", "Home.Side.Box 2", "Home.Side.Title"],
      ...["Home.Drawer", "Home.Drawer.Title 2", "Home.Drawer.Title"],
    ]);
    expect(entryAt(room.tree, "Home.Side.Box 3")?.box.wide).toBe(40);
    expect(entryAt(room.tree, "Home.Drawer.Title 2")?.box.words).toBe("Hello");
  });

  it("goes by what the server has done of a stroke, also where this page can't do it", async () => {
    // Somebody has taken the drawer away. So of the first one, only the new box comes, and the title stays where it was.
    const drawn: readonly (readonly Change[])[] = [
      [{ do: "move", box: "Home.Title", into: "Home.Drawer" }, ...add("New", "Home.Volume")],
      [{ do: "move", box: "Home.Panel", into: "Home.Drawer.Title" }],
    ];
    const { room } = await backAt(drawn, [{ do: "remove", box: "Home.Drawer" }], unread);
    expect(entries(room.tree).map(({ path }) => path)).toEqual([
      ...["Home", "Home.Title", "Home.Title.Panel", "Home.Volume", "Home.Volume.New"],
    ]);
  });

  it("never asks a server the same without end", () => {
    const page = new Copy("a", { n: 0, text: BEGIN, beside: {}, words: KNOWS });
    page.make(add("Mine"));
    page.make(add("Yours"));
    page.open({ n: 0, text: BEGIN, beside: {}, words: KNOWS + 1 });
    const names: unknown[] = [];
    let said: string | undefined;
    for (let sent = page.next(); sent && names.length < 200; sent = page.next()) {
      const [one] = sent.changes;
      names.push(one?.do === "add" && one.box.name);
      // This server says so to whatever comes.
      said = page.ack(sent.id, { isTaken: true, wrong: ["that name is there already"] }) ?? said;
    }
    expect(names.slice(0, 3)).toEqual(["Mine", "Mine 2", "Mine 3"]);
    expect([names.length, page.mine.length]).toEqual([200, 1]);
    expect(said).toBe("that name is there already");
  });

  it("shows a newer board whose other things have another shape by then", () => {
    const strange = {
      ...{ n: 4, text: BEGIN, words: KNOWS + 1, moved: { packed: "abc" }, done: 5, runs: "x" },
      beside: {
        places: { Home: { x: 1 }, Panel: [1, 2] },
        notes: [
          ...[{ id: "a", draws: [1], at: [1, 2] }, { id: "b", says: "Hi", mood: "calm" }, 7],
          { id: "c", says: "First", step: { n: 1, looks: ["Home"], turns: "slowly" } },
        ],
      },
    } as unknown as Start;
    const page = new Copy("a", strange);
    expect([page.isOld, [...page.places.keys()], [...page.notes.keys()]]).toEqual([
      ...[true, ["Panel"], ["b", "c"]],
    ]);
    // What this version knows of a step is still a step.
    expect(page.notes.get("c")?.step).toEqual({ n: 1, looks: ["Home"] });
    for (const board of [{ text: { packed: "abc" } }, { beside: "abc" }, { beside: null }]) {
      expect(new Copy("a", { ...strange, ...board } as unknown as Start).isOld).toBe(true);
    }
  });

  it("doesn't take somebody else's stroke for its own there", () => {
    const page = new Copy("a", { n: 0, text: BEGIN, beside: {}, words: KNOWS });
    page.make(add("Mine"));
    const { id } = page.next() as Sent;
    const start = { n: 1, text: BEGIN, beside: {}, since: 0, done: [id], words: KNOWS + 1 };
    page.open({ ...start, from: { 1: "b" } });
    expect(page.mine).toHaveLength(1);
    page.open({ ...start, from: {} });
    expect(page.mine).toEqual([]);
  });
});

describe("what somebody takes back", () => {
  const steps = (count: number): readonly string[] =>
    Array.from({ length: count }, (_, k) => `Flow.Step ${k}`);
  /** A page with so many boxes, and an arrow from each to the next one. */
  function flow(count: number, clock: () => number = () => 0): Room {
    const boxes = steps(count).map((path) => `  ${path.slice(5)}`);
    const arrows = steps(count).map((path, k, all) => `${path} -> ${all[(k + 1) % count]}`);
    const text = ["Flow: screen", ...boxes, "", ...arrows, ""].join("\n");
    return new Room({ n: 0, text, beside: {} }, clock);
  }
  const remove = (paths: readonly string[]): readonly Change[] =>
    paths.map((box) => ({ do: "remove", box }));
  /** Whatever this page has done goes to the room and comes back. */
  function send(page: Copy, room: Room): readonly string[] {
    const sent = page.next() as Sent;
    const { stroke, wrong } = room.take(sent, ada);
    if (stroke) {
      page.hear(clone(stroke));
    }
    page.ack(sent.id, { n: stroke?.n, wrong });
    return wrong;
  }

  it("comes back whole, also when that's far more changes than a stroke can have", () => {
    const room = flow(300);
    const page = new Copy("a", room.start());
    const before = room.tree;
    for (const act of [() => page.make(remove(steps(300))), () => page.undo()]) {
      act();
      expect(send(page, room)).toEqual([]);
    }
    expect(entries(room.tree)).toHaveLength(301);
    expect(new Set(room.tree.arrows)).toEqual(new Set(before.arrows));
    // And once more there and back.
    page.undo(true);
    expect(send(page, room)).toEqual([]);
    expect(entries(room.tree)).toHaveLength(1);
  });

  it("comes back after the server has begun anew as well, when that takes no longer than any stroke", () => {
    const [first, clock] = [flow(300), { time: 0, step: 0 }];
    const page = new Copy("a", first.start());
    page.make(remove(steps(300)));
    expect(send(page, first)).toEqual([]);
    const room = new Room(clone(first.start()), () => (clock.time += clock.step));
    page.open(clone(room.start()));
    clock.step = 10;
    page.undo();
    expect(send(page, room)).toEqual([expect.stringContaining("too much in one go")]);
    clock.step = 0;
    page.undo();
    expect(send(page, room)).toEqual([]);
    expect(entries(room.tree)).toHaveLength(301);
  });

  it("says why when it can't come back", () => {
    // Each box has an arrow to every other one, and all of those go with it.
    const names = Array.from({ length: 72 }, (_, k) => `B${k}`);
    const arrows = names.flatMap((one) =>
      names.flatMap((two) => (one === two ? [] : `Flow.${one} -> Flow.${two}`)),
    );
    const text = ["Flow: screen", ...names.map((name) => `  ${name}`), "", ...arrows, ""].join(
      "\n",
    );
    const page = new Copy("a", { n: 0, text, beside: {} });
    page.make(remove(["Flow"]));
    const why = "Taking that back needs more than 5,000 changes, and that's too much in one go.";
    expect(page.undo()).toEqual({ did: false, stays: [], why });
    expect(page.shown.boxes).toEqual([]);
  });

  it("is never late, and anything else that says `undoes` is a stroke like any other", () => {
    let [time, left] = [0, Infinity];
    const room = flow(20, () => (left-- > 0 ? time : (time += 5000)));
    const take = (changes: readonly Change[], id: string, isLate = true) => {
      left = isLate ? 2 : Infinity;
      return room.take({ id, page: "a", at: room.n, changes, undoes: "a1" }, ada);
    };
    room.take({ id: "a1", page: "a", at: 0, changes: remove(steps(3)) }, ada);
    const { changes } = room.undo("a") as { readonly changes: readonly Change[] };
    const late = { wrong: [expect.stringContaining("too much in one go")] };
    const other = steps(20)
      .slice(5, 15)
      .flatMap((box) => words(box, "x"));
    expect(take([...changes, ...add("More", "Flow")], "a2")).toEqual(late);
    expect(take(other, "a3")).toEqual(late);
    const many = Array.from({ length: 501 }, () => other)
      .flat()
      .slice(0, 501);
    expect(take(many, "a4", false).wrong).toEqual([
      "changes must be a list of at most 500 changes",
    ]);
    expect(take(changes, "a5")).toMatchObject({ stroke: { id: "a5" }, wrong: [] });
    // It's back already.
    expect(take([...changes], "a6")).not.toHaveProperty("stroke");
  });

  it("can be more than a page can have today, but never more than it had", () => {
    const rows = Array.from({ length: 2005 }, (_, k) => `  Row ${k}`);
    const room = new Room({ n: 0, text: ["Home", ...rows, ""].join("\n"), beside: {} }, () => 0);
    const take = (page: string, changes: readonly Change[], undoes?: string) =>
      room.take(
        { id: `${page}${room.n}`, page, at: room.n, changes, ...(undoes && { undoes }) },
        page === "a" ? ada : ben,
      );
    take("a", remove(["Home.Row 1", "Home.Row 2"]));
    // Also when the page has another name by now.
    take("b", [{ do: "rename", box: "Home", name: "Start" }]);
    expect(take("a", room.undo("a")?.changes ?? [], "a0")).toHaveProperty("stroke");
    expect(entries(room.tree)).toHaveLength(2006);
    // Somebody else has filled the place meanwhile.
    take("a", remove(Array.from({ length: 10 }, (_, k) => `Start.Row ${k + 10}`)));
    take("b", Array.from({ length: 4 }, (_, k) => add(`New ${k}`, "Start")).flat());
    const said = take("a", room.undo("a")?.changes ?? [], "a3");
    expect(said).toEqual({ wrong: [expect.stringContaining("Start has 2,000 boxes")] });
  });
});

it("tells whoever writes a remark at once when the board is full, and not only once the server hears of it", () => {
  const board = { n: 0, text: "Home: screen\n", beside: { places: { Home: [0, 0] as const } } };
  const page = new Copy("a", board);
  const remark = (id: number, letters: number) =>
    page.make([], { notes: [{ id: `n${id}`, says: "x".repeat(letters), at: [0, 0] }] });
  for (let k = 0; k < 49; k++) {
    expect(remark(k, 10_000).wrong).toEqual([]);
  }
  const full = [{ line: 1, what: expect.stringContaining("500,000 letters") }];
  expect(remark(49, 10_000).wrong).toEqual(full);
  expect([page.notes.size, page.mine.length]).toEqual([49, 49]);
  expect(remark(50, 9_000).wrong).toEqual([]);
});

it("keeps the board as it came first, also when somebody makes another slip in it", () => {
  const first = { text: "Home: screen, shines\n", beside: {} };
  const { original, ...start } = new Room({ n: 0, ...first }, () => 0).start();
  expect(original).toEqual(first);
  const again = { ...start, original: first, text: `${start.text}Shop: scren\n` };
  const room = new Room(again, () => 0);
  expect(room.wrong).toHaveLength(1);
  expect(room.start().original).toEqual(first);
});

it("is still there when the server has begun anew many times meanwhile, as each deploy does it", () => {
  let room = new Room({ n: 0, text: 'Home: screen\n  Title: title "Hi"\n', beside: {} }, () => 0);
  /** Somebody else draws once. */
  const draws = (): Stroke => {
    const changes = words("Home.Title", `${room.n}`);
    return room.take({ id: `b${room.n}`, page: "b", at: room.n, changes }, ben).stroke as Stroke;
  };
  const beginsAnew = (): void => {
    draws();
    room = new Room(clone(room.start()), () => 0);
  };
  beginsAnew();
  beginsAnew();
  const [page, late] = [new Copy("a", room.start()), new Copy("c", room.start())];
  const third = draws();
  for (const one of [page, late]) {
    one.hear(clone(third));
    one.make(add("Mine"));
  }
  const run = room.runAt(3);
  // More of them than the last strokes whose ids a board says.
  Array.from({ length: KEEP_DONE + 10 }, beginsAnew);
  expect(page.open(clone(room.start()))).toBeUndefined();
  expect(room.take(page.next() as Sent, ada).wrong).toEqual([]);
  expect(entryAt(room.tree, "Home.Mine")).toBeDefined();
  expect(room.runAt(3)).toBe(run);
  // Once nobody knows any more what has changed since then, nobody knows the run either. So no page hears of another one.
  Array.from({ length: KEEP }, draws);
  beginsAnew();
  expect(room.runAt(3)).toBeUndefined();
  expect(late.open(clone(room.start()))).toBe(AWAY_TOO_LONG);
  expect(late.mine).toEqual([]);
});

describe("a board that 2026.12.2 has stored", () => {
  const text = `Checkout → Paid: screen, 400 x 300
  Say “hi”: button "Say “hi” →"
  “: text "x", only in a => b, only in ‘
  Panel: over Say “hi”, only in a => b
    Next →: link "Go on"
    "→": button, below Next →

Next → -> Say “hi”: says “hi” → there
“ -> Panel
`;
  const start = { n: 1, text, beside: {}, runs: [[0, "a"]] as const };

  it("comes back with the names that it had, also with an arrow or curly quotes in them", () => {
    const room = new Room(start, () => 0);
    expect(room.wrong).toEqual([]);
    expect(room.start()).not.toHaveProperty("original");
    const all = new Map(entries(room.tree).map(({ path, box }) => [path, box]));
    const page = "Checkout → Paid";
    expect([...all.keys()]).toEqual([
      ...[page, `${page}.Say “hi”`, `${page}.“`],
      ...[`${page}.Panel`, `${page}.Panel.Next →`, `${page}.Panel.→`],
    ]);
    expect(all.get(`${page}.Say “hi”`)?.words).toBe("Say “hi” →");
    expect(all.get(`${page}.“`)).toMatchObject({ words: "x", onlyIn: ["a => b", "‘"] });
    expect(all.get(`${page}.Panel`)).toMatchObject({ over: `${page}.Say “hi”`, onlyIn: "a => b" });
    expect(all.get(`${page}.Panel.→`)).toMatchObject({
      ...{ words: "→", near: [{ side: "below", to: `${page}.Panel.Next →` }] },
    });
    expect(room.tree.arrows).toEqual([
      ...[
        { from: `${page}.Panel.Next →`, to: `${page}.Say “hi”`, does: "says “hi” → there" },
        { from: `${page}.“`, to: `${page}.Panel`, does: "" },
      ],
    ]);
    expect(new Room(clone(room.start()), () => 0).tree).toEqual(room.tree);
    // A page of this version can still have a server of that one.
    expect(new Copy("a", start).shown).toEqual(room.tree);
  });

  it("isn't meant when somebody has written the text, because an arrow can be any of those signs", () => {
    const byHand = { n: 0, text: "Home: screen\nShop: screen\nHome → Shop: buys\n", beside: {} };
    expect(new Room(byHand, () => 0).tree.arrows).toEqual([
      { from: "Home", to: "Shop", does: "buys" },
    ]);
  });
});
