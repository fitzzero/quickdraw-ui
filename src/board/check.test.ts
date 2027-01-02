import { describe, expect, it } from "vitest";
import {
  knownHand,
  MAX_CHANGES,
  MAX_COORD,
  MAX_DOES,
  MAX_LINES,
  MAX_NAME,
  MAX_NAMED,
  MAX_NOTES,
  MAX_PLACES,
  MAX_STROKE_BOXES,
  MAX_WORDS,
  wrongHand,
  wrongSent,
} from "#board/check";
import { Copy } from "#board/copy";
import { MAX_BOARD_LETTERS, MAX_PAGE_BOXES } from "#board/limits";
import { Room } from "#board/room";
import type { Hand, Sent, Stroke, Who } from "#board/wire";
import type { Change } from "#bones/act";
import type { Where } from "#bones/edit";
import { MAX_SIZE } from "#bones/resolve";
import { readText } from "#bones/text";
import { type Box, entries, equal, type Facts, isSame, KINDS, PLACES, SIDES } from "#bones/tree";

const ADA: Who = { id: "ada", name: "Ada" };

function baseSent(changes: readonly Change[] = [], extra: Partial<Sent> = {}): Sent {
  return {
    id: "s-1",
    page: "p-ada",
    at: 0,
    changes,
    ...extra,
  };
}

function mulberry(seed: number) {
  let state = seed | 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n: number): number => 1 + Math.floor(next() * n);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const chance = (p: number): boolean => next() < p;
  return { next, upTo, pick, chance };
}
type Rng = ReturnType<typeof mulberry>;

describe("wrongSent and wrongHand on crooked inputs", () => {
  it("never throws on primitives, exotic objects, circular trees, or throwing getters", () => {
    const circularBox: Record<string, unknown> = { name: "Loop" };
    circularBox["inside"] = [circularBox];
    const circularSent = {
      id: "s1",
      page: "p1",
      at: 0,
      changes: [{ do: "add", box: circularBox }],
    };

    const booby = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error("boom");
        },
      },
    );
    const getterBomb = {};
    Object.defineProperty(getterBomb, "id", {
      enumerable: true,
      get() {
        throw new RangeError("getter boom");
      },
    });

    const symbolSmuggled: Record<string | symbol, unknown> = {
      ...baseSent(),
      [Symbol("secret")]: 1,
    };

    const sparseChanges: unknown[] = [];
    sparseChanges[1] = { do: "remove", box: "Home" };

    const cases: readonly unknown[] = [
      undefined,
      null,
      false,
      0,
      NaN,
      "hello",
      12n,
      Symbol("x"),
      () => undefined,
      [],
      new Date(),
      new Map(),
      /re/,
      circularSent,
      booby,
      symbolSmuggled,
      { id: "s1", page: "p1", at: 0, changes: sparseChanges },
    ];

    for (const bad of cases) {
      expect(typeof wrongSent(bad)).toBe("string");
      expect(typeof wrongHand(bad)).toBe("string");
    }
    expect(typeof wrongSent(getterBomb)).toBe("string");
    // Nothing in there is of a hand, so nobody reads it.
    expect(wrongHand(getterBomb)).toBeUndefined();
    expect(knownHand(getterBomb)).toEqual({ does: "looks" });
  });

  it("refuses unknown keys and prototype keys everywhere so nothing uninvited travels to others", () => {
    const withProto = JSON.parse(
      '{"id":"s1","page":"p1","at":0,"changes":[],"__proto":{"evil":1}}',
    ) as unknown;
    const realProto = JSON.parse(
      '{"id":"s1","page":"p1","at":0,"changes":[],"__proto__":{"evil":1}}',
    ) as unknown;

    const unknownPlaces: readonly unknown[] = [
      withProto,
      realProto,
      { ...baseSent(), extra: 1 },
      baseSent([{ do: "add", box: { name: "Home" }, extra: 1 } as unknown as Change]),
      baseSent([{ do: "add", box: { name: "Home", extra: 1 } as unknown as Box }]),
      baseSent([{ do: "set", box: "Home", facts: { extra: 1 } as unknown as Facts }]),
      baseSent([
        {
          do: "set",
          box: "Home",
          facts: { near: [{ side: "above", to: "Other", extra: 1 }] } as unknown as Facts,
        },
      ]),
      baseSent([{ do: "set", box: "Home", facts: {}, not: ["name" as keyof Facts] }]),
      baseSent([{ do: "set", box: "Home", facts: {}, not: ["inside" as keyof Facts] }]),
      baseSent([{ do: "move", box: "Home", place: { after: "A", before: "B" } as Where }]),
      baseSent([{ do: "move", box: "Home", place: {} as Where }]),
      baseSent([{ do: "rename", box: "Home", name: "Next", extra: true } as unknown as Change]),
      baseSent([{ do: "remove", box: "Home", extra: true } as unknown as Change]),
      baseSent([
        {
          do: "connect",
          arrow: { from: "A", to: "B", does: "", extra: 1 },
        } as unknown as Change,
      ]),
      baseSent([], { beside: { extra: 1 } as unknown as Sent["beside"] }),
      baseSent([], {
        beside: { notes: [{ id: "n1", says: "hi", extra: 1 }] } as unknown as Sent["beside"],
      }),
      baseSent([], {
        beside: {
          places: JSON.parse('{"__proto__":[10,20]}') as Record<string, readonly [number, number]>,
        },
      }),
    ];

    for (const bad of unknownPlaces) {
      expect(wrongSent(bad)).toBeDefined();
    }
  });

  it("drops what it doesn't know of a hand, and the rest of it counts", () => {
    const room = new Room({ n: 0, text: "Home\n  Title\n", beside: {} }, () => 0);
    const remove = (id: string): readonly string[] =>
      room.take({ ...baseSent([{ do: "remove", box: "Home.Title" }]), id, page: "p-ben" }, ADA)
        .wrong;
    const hold = (hand: object): Hand | undefined => room.hold(hand, ADA, "p-ada");
    // A newer page says more than this version knows. It still holds the box.
    const newer = { at: [10, 20], box: "Home.Title", does: "types", mood: "good", tool: { n: 1 } };
    expect(wrongHand(newer)).toBeUndefined();
    expect(hold(newer)).toEqual({ at: [10, 20], box: "Home.Title", does: "types" });
    expect(remove("s1")).toEqual(["Ada is typing in Title right now"]);
    // What isn't a hand at all still changes nothing.
    for (const bad of [{ does: 5 }, { at: [10], does: "looks" }, { box: "" }, [], null]) {
      expect(wrongHand(bad)).toBeDefined();
      expect(hold(bad as object)).toBeUndefined();
    }
    expect(remove("s2")).toEqual(["Ada is typing in Title right now"]);
    // Whoever does something new doesn't type any more.
    expect(hold({ box: "Home.Title", does: "paints" })).toEqual({ box: "Home.Title" });
    // And a hand of which nothing is known is still there. With nothing in it, its page would have gone.
    expect(hold({ mood: "good" })).toEqual({ does: "looks" });
    expect(hold({ does: "paints" })).toEqual({ does: "looks" });
    expect(hold(JSON.parse('{"__proto__":{"does":"types"}}') as object)).toEqual({ does: "looks" });
    expect(hold({})).toEqual({});
    expect(remove("s3")).toEqual([]);
  });

  it("hears on which box a hand points, or that it's on the board itself", () => {
    const room = new Room({ n: 0, text: "Home\n  Title\n", beside: {} }, () => 0);
    for (const on of ["", "Home", "Home.Title"]) {
      const hand: Hand = { at: [10, 20], on, does: "looks" };
      expect(wrongHand(hand)).toBeUndefined();
      expect(room.hold(hand, ADA, "p-ada")).toEqual(hand);
    }
    for (const on of [5, null, ["Home"], "Bad..Name", "a\0b", '"one', "Home.Title -> Home"]) {
      const bad = { at: [10, 20], on, does: "looks" };
      expect(wrongHand(bad), String(on)).toBeDefined();
      expect(room.hold(bad as unknown as Hand, ADA, "p-ada")).toBeUndefined();
    }
  });

  it("knows a stroke that is all or nothing, and does none of it when a part can't be done", () => {
    expect(wrongSent({ ...baseSent(), whole: true })).toBeUndefined();
    expect(wrongSent({ ...baseSent(), whole: false })).toBe("whole can only be true");
    const changes = [
      { do: "add", into: "Home", box: { name: "One" } },
      { do: "remove", box: "Home.Nobody" },
    ] as const;
    for (const whole of [true, undefined]) {
      const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
      const sent = { id: "s1", page: "p1", at: 0, changes, ...(whole && { whole }) };
      const { stroke, wrong } = room.take(sent, { id: "ada", name: "Ada" });
      expect(wrong).toEqual(['no box is called "Home.Nobody"']);
      expect(stroke === undefined).toBe(whole === true);
      expect(room.n).toBe(whole ? 0 : 1);
    }
  });

  it("refuses all 28+ crooked fact, address, hole, and limit shapes", () => {
    const crooked: readonly unknown[] = [
      // Missing or invalid top-level fields
      { page: "p1", at: 0, changes: [] },
      { id: "", page: "p1", at: 0, changes: [] },
      { id: "a\nb", page: "p1", at: 0, changes: [] },
      { id: "s1", page: "p1", at: -1, changes: [] },
      { id: "s1", page: "p1", at: 1.5, changes: [] },
      { id: "s1", page: "p1", at: Number.MAX_SAFE_INTEGER + 1, changes: [] },
      { id: "s1", page: "p1", at: 0, changes: "none" },
      { id: "s1", page: "p1", at: 0, changes: [], beside: undefined },
      // Unknown change verb & malformed addresses
      baseSent([{ do: "explode", box: "Home" } as unknown as Change]),
      baseSent([{ do: "remove", box: "" }]),
      baseSent([{ do: "remove", box: "Home..Save" }]),
      baseSent([{ do: "remove", box: ".Home" }]),
      baseSent([{ do: "remove", box: "Home.123" }]),
      baseSent([{ do: "remove", box: "Home.toString" }]),
      baseSent([{ do: "remove", box: "Home", ifEmpty: false as unknown as true }]),
      // Four short-text round-trip holes
      baseSent([{ do: "add", box: { name: "```" } }]),
      baseSent([{ do: "add", box: { name: "```js" } }]),
      baseSent([{ do: "add", box: { name: "Line\u2028Break" } }]),
      baseSent([{ do: "add", box: { name: "Para\u2029Break" } }]),
      baseSent([{ do: "add", box: { name: "x\\", kind: "button", words: "x\\" } }]),
      baseSent([{ do: "rename", box: "Home", name: "x\\" }]),
      baseSent([{ do: "set", box: "Home", facts: { onlyIn: "bad\u2028state" } }]),
      baseSent([{ do: "set", box: "Home.Save", facts: { onlyIn: ["empty", "full", "empty"] } }]),
      baseSent([{ do: "connect", arrow: { from: "A", to: "B", does: "bad\u2028arrow" } }]),
      baseSent([{ do: "set", box: "Home", facts: { wide: 1e21 } }]),
      baseSent([{ do: "set", box: "Home", facts: { high: MAX_SIZE + 1 } }]),
      baseSent([{ do: "set", box: "Home", facts: { thick: 0 } }]),
      baseSent([{ do: "set", box: "Home", facts: { turned: 0 } }]),
      baseSent([{ do: "set", box: "Home", facts: { turned: -0 } }]),
      baseSent([{ do: "set", box: "Home", facts: { turned: -1e21 } }]),
      // Wrong fact value types that previously slipped into trees
      baseSent([{ do: "set", box: "Home", facts: { kind: "widget" as Facts["kind"] } }]),
      baseSent([{ do: "set", box: "Home", facts: { at: "center" as Facts["at"] } }]),
      baseSent([{ do: "set", box: "Home", facts: { row: false as unknown as true } }]),
      baseSent([{ do: "set", box: "Home", facts: { rest: 1 as unknown as true } }]),
      baseSent([{ do: "set", box: "Home", facts: { many: "yes" as unknown as true } }]),
      baseSent([{ do: "set", box: "Home", facts: { scrolls: null as unknown as true } }]),
      baseSent([{ do: "set", box: "Home", facts: { scrolls: "from the top" as unknown as true } }]),
      baseSent([{ do: "set", box: "Home", facts: { wide: undefined } as unknown as Facts }]),
      baseSent([
        {
          do: "set",
          box: "Home",
          facts: {
            near: [
              { side: "above", to: "A" },
              { side: "above", to: "B" },
            ],
          },
        },
      ]),
      baseSent([
        {
          do: "set",
          box: "Home",
          facts: { near: [{ side: "diagonal" as "above", to: "A" }] },
        },
      ]),
      baseSent([
        {
          do: "set",
          box: "Home",
          facts: { near: [{ side: "above", to: "A", by: 1e21 }] },
        },
      ]),
      // NUL byte and lone UTF-16 surrogates
      baseSent([{ do: "set", box: "Home", facts: { words: "bad\u0000nul" } }]),
      baseSent([{ do: "set", box: "Home", facts: { words: "lone\ud800high" } }]),
      baseSent([{ do: "set", box: "Home", facts: { words: "lone\udc00low" } }]),
      // Coordinates & notes
      baseSent([], { beside: { places: { Home: [NaN, 0] } } }),
      baseSent([], { beside: { places: { Home: [MAX_COORD + 1, 0] } } }),
      baseSent([], {
        beside: { notes: [{ id: "n1", says: "hi", asks: false as unknown as true }] },
      }),
    ];

    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
    for (const bad of crooked) {
      expect(wrongSent(bad)).toBeDefined();
      const res = room.take(bad as Sent, ADA);
      expect(res.stroke).toBeUndefined();
      expect(res.wrong.length).toBeGreaterThan(0);
    }
    expect(room.n).toBe(0);
  });

  it("enforces server-safety limits on changes (500), total boxes, depth, strings, and beside", () => {
    const ok500 = baseSent(
      Array.from({ length: MAX_CHANGES }, (_, k) => ({
        do: "remove" as const,
        box: `Box${k + 1}`,
      })),
    );
    expect(wrongSent(ok500)).toBeUndefined();

    const tooMany501 = baseSent(
      Array.from({ length: MAX_CHANGES + 1 }, (_, k) => ({
        do: "remove" as const,
        box: `Box${k + 1}`,
      })),
    );
    expect(wrongSent(tooMany501)).toMatch(/at most 500 changes/);

    // 101 nested boxes (> 100 levels deep)
    let deep: Box = { name: "Leaf" };
    for (let i = 0; i < 100; i++) {
      deep = { name: `L${i}`, inside: [deep] };
    }
    expect(wrongSent(baseSent([{ do: "add", box: deep }]))).toMatch(/100 levels deep/);

    // Depth across `into` + `box.inside`
    const into99 = Array.from({ length: 99 }, (_, i) => `P${i}`).join(".");
    expect(
      wrongSent(
        baseSent([
          { do: "add", into: into99, box: { name: "Edge", inside: [{ name: "TooDeep" }] } },
        ]),
      ),
    ).toMatch(/100 levels deep/);

    // Total added boxes > MAX_STROKE_BOXES across changes
    const batchBox: Box = {
      name: "Group",
      inside: Array.from({ length: 49 }, (_, i) => ({ name: `Item${i}` })),
    };
    const boxBomb = baseSent(
      Array.from({ length: Math.ceil((MAX_STROKE_BOXES + 1) / 50) }, () => ({
        do: "add" as const,
        box: batchBox,
      })),
    );
    expect(wrongSent(boxBomb)).toMatch(/at most 10000 boxes/);

    // String length caps
    expect(
      wrongSent(baseSent([{ do: "add", box: { name: "A".repeat(MAX_NAME + 1) } }])),
    ).toBeDefined();
    expect(
      wrongSent(
        baseSent([{ do: "set", box: "Home", facts: { words: "w".repeat(MAX_WORDS + 1) } }]),
      ),
    ).toBeDefined();
    expect(
      wrongSent(
        baseSent([
          { do: "connect", arrow: { from: "A", to: "B", does: "d".repeat(MAX_DOES + 1) } },
        ]),
      ),
    ).toBeDefined();

    // Beside count caps
    const hugePlaces = Object.fromEntries(
      Array.from({ length: MAX_PLACES + 1 }, (_, i) => [`Page${i}`, [0, 0] as const]),
    );
    expect(wrongSent(baseSent([], { beside: { places: hugePlaces } }))).toBeDefined();

    const hugeNotes = Array.from({ length: MAX_NOTES + 1 }, (_, i) => ({
      id: `n${i}`,
      says: "hi",
    }));
    expect(wrongSent(baseSent([], { beside: { notes: hugeNotes } }))).toBeDefined();
  });

  it("takes a step with addresses, and refuses one that is something else, too", () => {
    const step = (is: unknown, note: object = {}): string | undefined =>
      wrongSent(
        baseSent([], { beside: { notes: [{ id: "s", says: "Hi", step: is, ...note }] } as never }),
      );
    for (const one of [
      { n: 1 },
      { n: -0.5, shows: [], looks: [""] },
      { n: 2, shows: ["Home", "Home.List.empty", "Home.Save -> Done"], looks: ["Home.List"] },
    ]) {
      expect(step(one), JSON.stringify(one)).toBeUndefined();
    }
    for (const one of [
      ...["one", null, [], {}, { n: "1" }, { n: Number.NaN }, { n: 1, view: [0, 0] }],
      ...[
        { n: 1, shows: "Home" },
        { n: 1, shows: [1] },
        { n: 1, shows: [""] },
      ],
      ...[
        { n: 1, shows: ["A -> B -> C"] },
        { n: 1, shows: ["Home -> "] },
        { n: 1, looks: ["A -> B"] },
      ],
      { n: 1, looks: Array.from({ length: MAX_NAMED + 1 }, () => "Home") },
    ]) {
      expect(step(one), JSON.stringify(one)).toBeDefined();
    }
    // It has no place on the board.
    expect(step({ n: 1 }, { on: "Home" })).toMatch(/at no box/);
    expect(step({ n: 1 }, { at: [0, 0] })).toMatch(/at no place/);
  });

  it("accepts every valid kind, place, side, and an empty Hand {} as page departure", () => {
    for (const kind of KINDS) {
      const facts: Facts =
        kind === "button" || kind === "link" || kind === "field" || kind === "toggle"
          ? { kind, words: "Go" }
          : { kind };
      expect(wrongSent(baseSent([{ do: "set", box: "Home", facts }]))).toBeUndefined();
    }
    for (const at of PLACES) {
      expect(wrongSent(baseSent([{ do: "set", box: "Home", facts: { at } }]))).toBeUndefined();
    }
    for (const side of SIDES) {
      expect(
        wrongSent(
          baseSent([{ do: "set", box: "Home", facts: { near: [{ side, to: "Other", by: 12 }] } }]),
        ),
      ).toBeUndefined();
    }

    // Empty Hand `{}` means the page has gone, and releases any hold on Room.
    expect(wrongSent(baseSent([{ do: "remove", box: "Home", ifEmpty: true }]))).toBeUndefined();
    expect(wrongHand({})).toBeUndefined();
    expect(
      wrongHand({
        at: [120.5, -40],
        box: "Home.Title",
        does: "types",
        draft: [10, 20, 100, 40],
        lines: [
          [0, 0.5, 0, 844],
          [390, 20, 480, 20, "90"],
          [0, 0, 88, 0, ""],
        ],
        words: "Chats",
      }),
    ).toBeUndefined();
    const line = [0, 0, 10, 0] as const;
    expect(wrongHand({ lines: Array.from({ length: MAX_LINES }, () => line) })).toBeUndefined();
    for (const lines of [
      Array.from({ length: MAX_LINES + 1 }, () => line),
      ...[
        [0, 0, 10],
        [0, 0, 10, Number.NaN],
        [0, 0, 10, MAX_COORD + 1],
        [0, 0, 10, 0, 90],
      ],
      ...[
        [0, 0, 10, 0, "one\ntwo"],
        [0, 0, 10, 0, "x".repeat(MAX_NAME + 1)],
        [0, 0, 1, 0, "", 1],
      ],
    ].map((one, k) => (k === 0 ? one : [one]))) {
      expect(wrongHand({ lines }), JSON.stringify(lines)).toBeDefined();
    }
    expect(wrongHand({ draft: [0, 0, -5, 10] })).toBeDefined();
    expect(wrongHand({ at: [10] })).toBeDefined();
    // From which side somebody looks. A page that looks from the front says nothing about that, and so does an older one.
    expect(wrongHand({ does: "looks", turn: [28, -36.5] })).toBeUndefined();
    for (const turn of [28, [28], [28, 36, 0], [28, "36"], [Number.NaN, 0], [0, 1e9], null, {}]) {
      expect(wrongHand({ turn }), JSON.stringify(turn)).toBeDefined();
    }

    const room = new Room({ n: 0, text: "Home\n  Title\n", beside: {} }, () => 0);
    room.hold({ box: "Home.Title", does: "types" }, ADA, "p-ada");
    room.hold({ at: [10] } as never, ADA, "p-ada");
    // Invalid hand was ignored; empty hand `{}` releases the hold cleanly.
    expect(
      room.take(
        { id: "s1", page: "p-ben", at: 0, changes: [{ do: "remove", box: "Home.Title" }] },
        { id: "ben", name: "Ben" },
      ).wrong,
    ).toEqual(["Ada is typing in Title right now"]);

    room.hold({}, ADA, "p-ada");
    expect(
      room.take(
        { id: "s2", page: "p-ben", at: 0, changes: [{ do: "remove", box: "Home.Title" }] },
        { id: "ben", name: "Ben" },
      ).stroke?.n,
    ).toBe(1);
  });

  it("caps each page at 2,000 boxes and the board at 500,000 letters across strokes, while always allowing removals", () => {
    const room = new Room({ n: 0, text: "Home: screen\nShop: screen\n", beside: {} }, () => 0);
    const copy = new Copy("p-ada", room.start());

    // Fill Home to exactly 2,000 boxes (Home + 4 groups * (1 + 498) + 3 = 2,000) across 4 strokes.
    for (let batch = 0; batch < 4; batch++) {
      const startAt = batch * 500;
      const kidCount = batch < 3 ? 499 : 498;
      const inside: Box[] = Array.from({ length: kidCount }, (_, i) => ({
        name: `B${startAt + i + 1}`,
      }));
      const changes: Change[] = [
        { do: "add", into: "Home", box: { name: `G${batch + 1}`, inside } },
      ];
      expect(copy.make(changes).wrong).toEqual([]);
      const sent = copy.next() as Sent;
      const res = room.take(sent, ADA);
      expect(res.wrong).toEqual([]);
      const stroke = res.stroke as Stroke;
      copy.hear(stroke);
      copy.ack(sent.id, { n: stroke.n, wrong: [] });
    }
    expect(entries(room.tree).filter((e) => e.path.startsWith("Home")).length).toBe(MAX_PAGE_BOXES);

    // A 2,001st box on Home is refused locally by Copy.make (no ghost box queued) and by Room.take.
    const overCopy = copy.make([{ do: "add", into: "Home", box: { name: "TooMany" } }]);
    expect(overCopy.wrong).toEqual([
      { line: 1, what: "Home has 2,000 boxes, and that's as many as a page can hold" },
    ]);
    expect(copy.next()).toBeUndefined();
    expect(entries(copy.shown).some((e) => e.box.name === "TooMany")).toBe(false);

    const overRoom = room.take(
      {
        id: "over-1",
        page: "p-ben",
        at: room.n,
        changes: [{ do: "add", into: "Home", box: { name: "TooMany" } }],
      },
      ADA,
    );
    expect(overRoom.stroke).toBeUndefined();
    expect(overRoom.wrong).toEqual(["Home has 2,000 boxes, and that's as many as a page can hold"]);

    // Another page on the same board can still grow, and renaming on a 2,000-box page stays allowed.
    expect(copy.make([{ do: "add", into: "Shop", box: { name: "Cart" } }]).wrong).toEqual([]);
    const shopSent = copy.next() as Sent;
    const shopStroke = room.take(shopSent, ADA).stroke as Stroke;
    copy.hear(shopStroke);
    copy.ack(shopSent.id, { n: shopStroke.n, wrong: [] });

    const renames: Change[] = Array.from({ length: 60 }, (_, i) => ({
      do: "rename",
      box: `Home.G1.B${i + 1}`,
      name: `R${i + 1}`,
    }));
    expect(
      room.take({ id: "ren-60", page: "p-ben", at: room.n, changes: renames }, ADA).wrong,
    ).toEqual([]);

    // An already-over-limit page or board can always take something away, never add more.
    const overText = [
      "Over: screen",
      ...Array.from({ length: 2_005 }, (_, i) => `  K${i + 1}`),
    ].join("\n");
    const fullRoom = new Room({ n: 0, text: `${overText}\n`, beside: {} }, () => 0);
    expect(
      fullRoom.take(
        {
          id: "grow",
          page: "p1",
          at: 0,
          changes: [{ do: "add", into: "Over", box: { name: "More" } }],
        },
        ADA,
      ).wrong,
    ).toEqual(["Over has 2,000 boxes, and that's as many as a page can hold"]);
    expect(
      fullRoom.take(
        { id: "shrink", page: "p1", at: 0, changes: [{ do: "remove", box: "Over.K1" }] },
        ADA,
      ).stroke?.n,
    ).toBe(1);

    // Whole-board 500,000-letter cap (names, words, and arrows) in both Copy.make and Room.take.
    expect(MAX_BOARD_LETTERS).toBe(500_000);
    const wordRoom = new Room({ n: 0, text: "Docs: screen\n", beside: {} }, () => 0);
    const wordCopy = new Copy("p-ada", wordRoom.start());
    const chunk = "w".repeat(MAX_WORDS);
    const fiftyBoxes: Change[] = Array.from({ length: 49 }, (_, i) => ({
      do: "add",
      into: "Docs",
      box: { name: `P${i + 1}`, kind: "text", words: chunk },
    }));
    expect(wordCopy.make(fiftyBoxes).wrong).toEqual([]);
    const fillSent = wordCopy.next() as Sent;
    const fillStroke = wordRoom.take(fillSent, ADA).stroke as Stroke;
    wordCopy.hear(fillStroke);
    wordCopy.ack(fillSent.id, { n: fillStroke.n, wrong: [] });

    const spill = wordCopy.make([
      { do: "add", into: "Docs", box: { name: "Spill", kind: "text", words: chunk } },
    ]);
    expect(spill.wrong).toEqual([
      { line: 1, what: "This board has 500,000 letters, and that's as many as a board can hold" },
    ]);
    expect(wordCopy.next()).toBeUndefined();
    expect(
      wordRoom.take(
        {
          id: "spill-room",
          page: "p-ben",
          at: wordRoom.n,
          changes: [
            { do: "add", into: "Docs", box: { name: "Spill", kind: "text", words: chunk } },
          ],
        },
        ADA,
      ).wrong,
    ).toEqual([` This board has 500,000 letters, and that's as many as a board can hold`.trim()]);

    // Copy.make also checks shape and never queues crooked changes.
    const badMake = wordCopy.make([{ do: "set", box: "Docs", facts: { wide: 1e21 } }]);
    expect(badMake.wrong).toHaveLength(1);
    expect(wordCopy.next()).toBeUndefined();
  });
});

const GOOD_NAMES = [
  "Home",
  "Shop",
  "Save",
  "Chat row",
  "`tick`",
  "back\\slash",
  "A  B",
  "3D model",
  "12 wide",
  "日本",
  "🙂",
];
const TRICKY_NAMES = [
  ...GOOD_NAMES,
  "",
  "123",
  "toString",
  "__proto__",
  "onPress",
  "```",
  "```js",
  "x\\",
  "a\u2028b",
  "a\u2029b",
  "a:b",
  "a->b",
  " space ",
  "nul\u0000x",
  "bad\ud800",
];
const TRICKY_WORDS = [
  "Save",
  "",
  "   ",
  'Say "hi"\nand\ttab',
  "line\u2028sep",
  "x\\",
  "```js",
  "nul\u0000",
  "lone\ud800",
];
const TRICKY_NUMS: readonly unknown[] = [
  1,
  12,
  390,
  MAX_SIZE,
  0,
  -0,
  -20,
  1.5,
  MAX_SIZE + 1,
  1e21,
  NaN,
  Infinity,
  "120",
  null,
];

function randomNearCandidate(
  rng: Rng,
  pool: readonly string[],
  sizes: readonly unknown[],
  crooked: boolean,
): readonly unknown[] {
  const sides = crooked ? [...SIDES, "diagonal"] : SIDES;
  return Array.from({ length: crooked ? 2 : 1 }, () => ({
    side: rng.pick(sides),
    to: rng.pick(pool),
    ...(rng.chance(0.5) && { by: rng.pick(sizes) }),
    ...(crooked && rng.chance(0.15) && { extra: 1 }),
  }));
}

function randomFactsCandidate(
  rng: Rng,
  paths: readonly string[],
  crooked: boolean,
): Record<string, unknown> {
  const pool = crooked ? [...paths, ...TRICKY_NAMES] : [...paths, ...GOOD_NAMES];
  const sizes = crooked ? TRICKY_NUMS : [1, 12, 64, 390, MAX_SIZE];
  const flags = crooked ? [true, false, 1, null] : [true];
  const kinds = crooked ? [...KINDS, "widget", 42] : KINDS;
  const words = crooked ? TRICKY_WORDS : ["Save", 'Say "hi"\nand\ttab', "line\u2028sep", ""];
  const places = crooked ? [...PLACES, "center"] : PLACES;
  const turns = crooked ? [15, -45, 0, -0, 1e21, 2.5] : [15, -45, 180, -MAX_SIZE];
  const states = crooked ? TRICKY_NAMES : [...GOOD_NAMES, "0", "empty"];
  const slots: readonly (readonly [number, () => Record<string, unknown>])[] = [
    [0.4, () => ({ kind: rng.pick(kinds) })],
    [0.35, () => ({ words: rng.pick(words) })],
    [0.15, () => ({ row: rng.pick(flags) })],
    [0.15, () => ({ rest: rng.pick(flags) })],
    [0.15, () => ({ many: rng.pick(flags) })],
    [0.1, () => ({ placed: rng.pick(flags) })],
    [0.15, () => ({ scrolls: rng.pick([...flags, "from the end"]) })],
    [0.25, () => ({ wide: rng.pick(sizes) })],
    [0.25, () => ({ high: rng.pick(sizes) })],
    [0.15, () => ({ thick: rng.pick(sizes) })],
    [0.1, () => ({ kind: "field", lines: rng.pick(sizes) })],
    [0.1, () => ({ kind: "field", lines: { upTo: rng.pick(sizes) } })],
    [0.15, () => ({ at: rng.pick(places) })],
    [0.15, () => ({ over: rng.pick(pool) })],
    [0.12, () => ({ same: rng.pick(pool) })],
    [0.15, () => ({ turned: rng.pick(turns) })],
    [0.15, () => ({ onlyIn: rng.pick(states) })],
    [0.2, () => ({ near: randomNearCandidate(rng, pool, sizes, crooked) })],
    ...(crooked ? ([[0.15, () => ({ unknownFact: "sneaky" })]] as const) : []),
  ];
  return Object.assign(
    {},
    ...slots.flatMap(([part, make]) => (rng.chance(part) ? [make()] : [])),
  ) as Record<string, unknown>;
}

function randomBoxCandidate(
  rng: Rng,
  paths: readonly string[],
  depth: number,
  crooked: boolean,
): unknown {
  if (crooked && rng.chance(0.08)) {
    return rng.pick([null, "box", 123, []]);
  }
  const name = rng.pick(crooked ? TRICKY_NAMES : GOOD_NAMES);
  const facts = randomFactsCandidate(rng, paths, crooked);
  if (rng.chance(0.25) && typeof name === "string" && facts["kind"] !== undefined) {
    facts["words"] = name;
  }
  const out: Record<string, unknown> = { name, ...facts };
  if (depth < 3 && rng.chance(0.35)) {
    out["inside"] = Array.from({ length: rng.upTo(2) }, () =>
      randomBoxCandidate(rng, paths, depth + 1, crooked),
    );
  }
  return out;
}

function randomChangeCandidate(rng: Rng, paths: readonly string[], crooked: boolean): unknown {
  if (crooked && rng.chance(0.08)) {
    return rng.pick([null, 42, "add Home", [], { do: "bad" }]);
  }
  const pool = crooked ? [...paths, ...TRICKY_NAMES] : [...paths, ...GOOD_NAMES];
  const target = (): unknown => rng.pick(pool);
  const into = (): unknown => rng.pick(["", ...pool]);
  const places: readonly unknown[] = [
    "first",
    "last",
    { after: target() },
    { before: target() },
    ...(crooked ? [{ after: "A", before: "B" }] : []),
  ];
  const notPool = crooked
    ? ["wide", "high", "lines", "row", "name", "unknown"]
    : ["wide", "high", "lines", "row", "rest", "over", "near"];
  const doesPool = crooked
    ? ["", "opens", "bad\u2028line", " trim "]
    : ["", "opens", "a -> b: c", 'says "hi"'];
  const makers: readonly (() => unknown)[] = [
    () => ({
      do: "add",
      ...(rng.chance(0.7) && { into: into() }),
      box: randomBoxCandidate(rng, paths, 0, crooked),
      ...(rng.chance(0.4) && { place: rng.pick(places) }),
      ...(crooked && rng.chance(0.1) && { extra: 1 }),
    }),
    () => ({
      do: "set",
      box: target(),
      facts: randomFactsCandidate(rng, paths, crooked),
      ...(rng.chance(0.25) && { not: [rng.pick(notPool)] }),
    }),
    () => ({
      do: "move",
      box: target(),
      ...(rng.chance(0.7) && { into: into() }),
      ...(rng.chance(0.5) && { place: rng.pick(places) }),
    }),
    () => ({
      do: "rename",
      box: target(),
      name: rng.pick(crooked ? TRICKY_NAMES : GOOD_NAMES),
    }),
    () => ({ do: "remove", box: target() }),
    () => ({
      do: rng.pick(["connect", "disconnect"]),
      arrow: { from: target(), to: target(), does: rng.pick(doesPool) },
    }),
  ];
  return rng.pick(makers)();
}

function randomBesideCandidate(rng: Rng, paths: readonly string[], crooked: boolean): unknown {
  const key = String(rng.pick(crooked ? [...paths, ...TRICKY_NAMES] : [...paths, ...GOOD_NAMES]));
  const spots: readonly unknown[] = [
    [rng.upTo(500), -rng.upTo(500)],
    [-0, 0],
    null,
    ...(crooked
      ? [
          [NaN, 0],
          [1e9, 0],
        ]
      : []),
  ];
  const note = {
    id: rng.pick(crooked ? ["n-1", "", "bad\u2028id"] : ["n-1", "asks ada"]),
    says: rng.pick(crooked ? ["Check layout", null, "bad\u0000nul"] : ["Check layout", "", null]),
    ...(rng.chance(0.5) && { on: rng.pick(crooked ? [...paths, ""] : paths) }),
    ...(rng.chance(0.4) && {
      at: rng.pick(
        crooked
          ? [
              [40, 80],
              [Infinity, 0],
            ]
          : [
              [40, 80],
              [-0, 12],
            ],
      ),
    }),
    ...(rng.chance(0.3) && { asks: crooked ? rng.pick([true, false]) : true }),
  };
  return {
    ...(rng.chance(0.6) && { places: { [key]: rng.pick(spots) } }),
    ...(rng.chance(0.6) && { notes: [note] }),
    ...(crooked && rng.chance(0.15) && { extra: true }),
  };
}

function makeCandidate(
  rng: Rng,
  paths: readonly string[],
  at: number,
  id: string,
  crooked: boolean,
): unknown {
  if (crooked && rng.chance(0.08)) {
    return rng.pick([null, 99, "bad", [], { __proto__: { x: 1 } }]);
  }
  const badHead = crooked && rng.chance(0.18);
  return {
    id: badHead ? rng.pick(["", "bad\nid"]) : id,
    page: badHead ? "" : rng.pick(["p-ada", "p-ben"]),
    at: badHead ? rng.pick([-1, 1.5, NaN]) : at,
    changes: Array.from({ length: rng.upTo(3) }, () => randomChangeCandidate(rng, paths, crooked)),
    ...(rng.chance(0.35) && { beside: randomBesideCandidate(rng, paths, crooked) }),
    ...(crooked && rng.chance(0.1) && { extra: "nope" }),
  };
}

describe("fuzz invariant: whatever wrongSent lets through survives new Room(room.start())", () => {
  it("holds across 2,000 random valid and crooked payloads over evolving rooms", () => {
    const rng = mulberry(20261226);
    let accepted = 0;
    let changedBoard = 0;
    let rejected = 0;

    for (let round = 0; round < 40; round++) {
      const room = new Room(
        {
          n: 0,
          text: 'Home: screen, 390 x 844\n  Head: row, 56 high\n    "Chats": title\nShop: screen\n',
          beside: {},
        },
        () => 0,
      );

      for (let step = 0; step < 50; step++) {
        const paths = ["Home", ...entries(room.tree).map(({ path }) => path)];
        const crooked = rng.chance(0.6);
        const candidate = makeCandidate(rng, paths, room.n, `s-${round}-${step}`, crooked);

        const verdict = wrongSent(candidate);
        if (verdict !== undefined) {
          rejected += 1;
          const beforeN = room.n;
          const beforeTree = room.tree;
          const direct = room.take(candidate as Sent, ADA);
          expect(direct.stroke).toBeUndefined();
          expect(room.n).toBe(beforeN);
          expect(room.tree).toBe(beforeTree);
          continue;
        }

        accepted += 1;
        const prevN = room.n;
        const res = room.take(candidate as Sent, ADA);
        if (res.stroke && res.stroke.n > prevN) {
          changedBoard += 1;
        }

        const wireStart = JSON.parse(JSON.stringify(room.start())) as ReturnType<Room["start"]>;
        expect(readText(wireStart.text).wrong).toEqual([]);
        const restarted = new Room(wireStart, () => 0);
        expect(isSame(restarted.tree.boxes, room.tree.boxes)).toBe(true);
        expect(equal(restarted.tree, room.tree)).toBe(true);
        expect(restarted.beside()).toEqual(room.beside());
      }
    }

    expect(accepted).toBeGreaterThan(400);
    expect(changedBoard).toBeGreaterThan(150);
    expect(rejected).toBeGreaterThan(500);
  });
});
