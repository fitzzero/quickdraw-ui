import { describe, expect, it } from "vitest";
import { BOARD_PAGE } from "#board/board-page";
import { wrongSent } from "#board/check";
import { Copy } from "#board/copy";
import { tellBoard } from "#board/lines";
import { common } from "#board/rect";
import { Dice } from "#board/robot";
import { type ActiveNote, Room } from "#board/room";
import { laySpots, type Lies, rowsOf, sayRows, type Size } from "#board/rows";
import { doneOf } from "#board/stroke";
import type { Beside, Sent, Who } from "#board/wire";
import { change } from "#bones/change";
import { PAGE } from "#bones/page";
import { readText, writeText } from "#bones/text";
import { equal } from "#bones/tree";

const AGENT: Who = { id: "agent", name: "Agent", isAgent: true };

const TRIAL_1 = `line up "1 Welcome": Landing, Landing phone, Sign in, Sign in phone
line up "2 Chats": Your chats, Your chats phone, One chat, One chat phone
line up "3 Account": Settings, Settings phone, Admin, Admin phone
write "Everybody starts here": above Landing`;

const TRIAL_2 = `add Search: screen, 390 x 844
  Heading: title "Search"
  Btn: button "Go"
add Results: screen, 390 x 844
  Heading: title "Results"
  Btn: button "Select"
add Seat map: screen, 390 x 844
  Heading: title "Seat map"
  Btn: button "Confirm"
add Fare rules: screen, 390 x 844
  Heading: title "Fare rules"
  Btn: button "Back"
add Passenger: screen, 390 x 844
  Heading: title "Passenger"
  Btn: button "Next"
add Extras: screen, 390 x 844
  Heading: title "Extras"
  Btn: button "Add"
add Payment: screen, 390 x 844
  Heading: title "Payment"
  Btn: button "Pay"
add Ticket ready: screen, 390 x 844
  Heading: title "Ticket ready"
  Btn: button "Done"
add My trips: screen, 390 x 844
  Heading: title "My trips"
  Btn: button "View"
add Live train: screen, 390 x 844
  Heading: title "Live train"
  Btn: button "Track"
add Change seat: screen, 390 x 844
  Heading: title "Change seat"
  Btn: button "Save"
add Help desk: screen, 390 x 844
  Heading: title "Help desk"
  Btn: button "Call"
line up "1 Find a train": Search, Results, Seat map, Fare rules
line up "2 Book": Passenger, Extras, Payment, Ticket ready
line up "3 Travel": My trips, Live train, Change seat, Help desk
write "Apple Pay and card": above Payment`;

const TRIAL_3 = `add Refund: screen, 1280 x 800
  Title: title "Request refund"
  Submit: button "Submit"
add Refund phone: screen, 390 x 844
  Title: title "Request refund"
  Submit: button "Submit"
line up "1 Browse": Catalog, Catalog phone, Product, Product phone
line up "2 Buy": Bag, Bag phone, Checkout, Checkout phone
line up "3 After": Orders, Orders phone, Refund, Refund phone
remove "Draft layout"
write "Needs support approval": above Refund
put Refund phone: below Refund`;

interface Harness {
  readonly room: Room;
  readonly copy: Copy;
  readonly heights: Map<string, number>;
  lies: () => Lies;
  run: (lines: string) => ReturnType<typeof tellBoard> & {
    readonly treeWrong: readonly string[];
    readonly stroked: boolean;
  };
}

function makeBoard(text = "", beside: Beside = {}, heights: Record<string, number> = {}): Harness {
  const room = new Room({ n: 0, text, beside });
  const copy = new Copy("p1");
  copy.open(room.start());
  const tall = new Map(Object.entries(heights));
  let seq = 0;
  const sizeOf = (page: string): Size => {
    const b = copy.shown.boxes.find((one) => one.name === page);
    return { wide: b?.wide ?? 1280, high: tall.get(page) ?? b?.high ?? 800 };
  };
  const lies = (): Lies => ({ tree: copy.shown, places: copy.places, notes: copy.notes, sizeOf });
  const run = (lines: string) => {
    const told = tellBoard(lies(), lines, () => `n${++seq}`);
    const drawn = told.others === "" ? undefined : change(copy.shown, told.others);
    const changes = drawn ? doneOf(drawn) : [];
    const hasBeside = told.beside.places !== undefined || told.beside.notes !== undefined;
    let stroked = false;
    if (changes.length > 0 || hasBeside) {
      copy.make(changes, hasBeside ? told.beside : undefined);
      const sent = copy.next();
      if (sent) {
        stroked = true;
        expect(wrongSent(sent)).toBeUndefined();
        const res = room.take(sent, AGENT);
        expect(res.wrong).toEqual([]);
        if (res.stroke) {
          copy.hear(res.stroke);
        }
      }
    }
    const treeWrong = (drawn?.wrong ?? []).map((w) => `line ${w.line}: ${w.what}`);
    return { ...told, treeWrong, stroked };
  };
  return { room, copy, heights: tall, lies, run };
}

function assertApart(lies: Lies): void {
  const spots = laySpots(lies);
  for (let i = 0; i < spots.length; i++) {
    for (let j = i + 1; j < spots.length; j++) {
      const a = spots[i];
      const b = spots[j];
      if (a && b) {
        expect(common(a, b)).toBe(0);
      }
    }
  }
}

function screenLines(names: readonly string[]): string {
  return names
    .map((n) => `${n}: screen, ${n.endsWith("phone") ? "390 x 844" : "1280 x 800"}`)
    .join("\n");
}

describe("BOARD_PAGE", () => {
  it("explains the board lines below PAGE without asking for pixels", () => {
    const combined = `${PAGE}\n${BOARD_PAGE}`;
    expect(combined).toContain('line up "1 Start"');
    expect(combined).toContain("put Help: below Sign in");
    expect(combined).toContain('write "Everyone starts here": above Sign in');
    expect(combined).toContain('remove "Everyone starts here"');
    expect(BOARD_PAGE).toContain("never in pixels");
  });
});

describe("tellBoard and rowsOf", () => {
  it("lines pages up side by side below what is there, with headings or without", () => {
    const b = makeBoard(
      screenLines([
        "Landing",
        "Sign in",
        "Your chats",
        "Your chats phone",
        "One chat",
        "One chat phone",
        "Scratch",
        "Ideas",
      ]),
    );
    b.run('line up "1 Welcome": Landing, Sign in');
    const second = b.run(
      'line up "2 Chats": Your chats, Your chats phone, One chat, One chat phone',
    );
    expect(second.wrong).toEqual([]);
    const p1 = b.copy.places.get("Landing") ?? [0, 0];
    const yc = b.copy.places.get("Your chats") ?? [0, 0];
    const ycp = b.copy.places.get("Your chats phone") ?? [0, 0];
    const oc = b.copy.places.get("One chat") ?? [0, 0];
    const ocp = b.copy.places.get("One chat phone") ?? [0, 0];
    expect(yc[1]).toBe(p1[1] + 800 + 130);
    expect([yc[1], ycp[1], oc[1], ocp[1]]).toEqual([yc[1], yc[1], yc[1], yc[1]]);
    expect(ycp[0] - (yc[0] + 1280)).toBe(90);
    expect(oc[0] - (ycp[0] + 390)).toBe(90);
    expect(ocp[0] - (oc[0] + 1280)).toBe(90);
    const head = [...b.copy.notes.values()].find((n) => n.says === "2 Chats") as ActiveNote;
    expect(head.at?.[1]).toBe(yc[1]);
    expect(head.at?.[0]).toBeLessThan(yc[0]);

    b.run("line up: Scratch, Ideas");
    expect(sayRows(rowsOf(b.lies()))).toBe(
      [
        '"1 Welcome": Landing, Sign in',
        '"2 Chats": Your chats, Your chats phone, One chat, One chat phone',
        "Scratch, Ideas",
      ].join("\n"),
    );
    assertApart(b.lies());
  });

  it("keeps a row's heading when its first page moves away, unless another page blocks it", () => {
    const b = makeBoard(screenLines(["Help", "Login"]));
    b.run('line up "4 X": Help, Login');
    b.run('line up "5 Y": Help');
    expect(sayRows(rowsOf(b.lies()))).toBe(['"4 X": Login', '"5 Y": Help'].join("\n"));

    // A page standing between a sentence and a farther page blocks the farther page from taking it.
    const blocked = makeBoard(
      "Near: screen, 390 x 200\nFar: screen, 390 x 800",
      {
        places: { Near: [0, 0], Far: [600, 150] },
        notes: [{ id: "h1", says: "Only near", at: [-200, 160] }],
      },
      { Near: 200, Far: 800 },
    );
    expect(rowsOf(blocked.lies())).toEqual([
      { says: "Only near", pages: ["Near"] },
      { pages: ["Far"] },
    ]);

    // Accepts capitalized board verbs without falling through to change.
    const cap = b.run(
      [
        "add Blocker: screen, 390 x 844",
        'Line up "6 Z": Blocker',
        "Put Blocker: Right of Help",
        'Write "Cap note": Above Login',
        'Remove "Cap note"',
      ].join("\n"),
    );
    expect(cap.wrong).toEqual([]);
    expect(cap.treeWrong).toEqual([]);
    assertApart(b.lies());
  });

  it("preserves order, 90 px gaps, and minimal shift across 2,000 random row insertions", () => {
    const base = makeBoard(screenLines(["A phone", "B phone", "C phone", "D phone", "New phone"]));
    base.run('line up "1 Row": A phone, B phone, C phone, D phone');
    base.run("put New phone: right of A phone");
    expect(
      ["A phone", "New phone", "B phone", "C phone", "D phone"].map(
        (n) => base.copy.places.get(n)?.[0],
      ),
    ).toEqual([0, 480, 960, 1440, 1920]);

    const dice = new Dice(20260401);
    for (let trial = 0; trial < 2000; trial++) {
      const len = 2 + dice.below(6);
      const rowNames = Array.from({ length: len }, (_, k) =>
        dice.below(2) === 0 ? `P${k} phone` : `P${k}`,
      );
      const extra = dice.below(2) === 0 ? "Extra phone" : "Extra";
      const b = makeBoard(screenLines([...rowNames, extra]));
      b.run(`line up "Row ${trial}": ${rowNames.join(", ")}`);
      const before = new Map(laySpots(b.lies()).map((s) => [s.key, [s.x, s.y] as const]));
      const anchorAt = dice.below(len);
      const anchor = rowNames[anchorAt] as string;
      const side = dice.pick(["right of", "left of"] as const);
      b.run(`put ${extra}: ${side} ${anchor}`);

      const expected = [...rowNames];
      expected.splice(side === "right of" ? anchorAt + 1 : anchorAt, 0, extra);
      expect(rowsOf(b.lies())).toEqual([{ says: `Row ${trial}`, pages: expected }]);

      const extraWide = extra.endsWith("phone") ? 390 : 1280;
      const maxShift = extraWide + 90;
      for (const name of rowNames) {
        const oldPos = before.get(name) ?? [0, 0];
        const newPos = b.copy.places.get(name) ?? [0, 0];
        expect(newPos[1]).toBe(oldPos[1]);
        expect(Math.abs(newPos[0] - oldPos[0])).toBeLessThanOrEqual(maxShift);
      }
      for (let i = 0; i + 1 < expected.length; i++) {
        const leftName = expected[i] as string;
        const rightName = expected[i + 1] as string;
        const leftX = (b.copy.places.get(leftName) ?? [0, 0])[0];
        const rightX = (b.copy.places.get(rightName) ?? [0, 0])[0];
        const wide = leftName.endsWith("phone") ? 390 : 1280;
        expect(rightX - (leftX + wide)).toBe(90);
      }
    }
  });

  it("reorders an existing heading in place and leaves omitted pages where they were", () => {
    const b = makeBoard(
      screenLines(["Landing", "Sign in", "A", "B", "C", "D", "Settings", "Admin"]),
    );
    b.run(
      [
        'line up "1 Welcome": Landing, Sign in',
        'line up "2 Chats": A, B, C, D',
        'line up "3 Account": Settings, Admin',
      ].join("\n"),
    );
    const oldY = b.copy.places.get("A")?.[1];
    const oldD = b.copy.places.get("D");
    b.run('line up "2 Chats": B, A');
    expect(b.copy.places.get("B")).toEqual([0, oldY]);
    expect(b.copy.places.get("A")).toEqual([1370, oldY]);
    expect(b.copy.places.get("D")).toEqual(oldD);
    assertApart(b.lies());
  });

  it("puts pages in all four directions, beside pages or sentences, shoving obstacles on", () => {
    const b = makeBoard(screenLines(["Landing", "Your chats", "One chat", "Settings", "Help"]));
    b.run(
      [
        'line up "1 Top": Landing',
        'line up "2 Chats": Your chats, One chat',
        'line up "3 Account": Settings',
      ].join("\n"),
    );
    const settingsBefore = b.copy.places.get("Settings") ?? [0, 0];
    b.run("put One chat: below Your chats");
    const yourAt = b.copy.places.get("Your chats") ?? [0, 0];
    const oneAt = b.copy.places.get("One chat") ?? [0, 0];
    const settingsAfter = b.copy.places.get("Settings") ?? [0, 0];
    expect(oneAt[0]).toBe(yourAt[0]);
    expect(oneAt[1]).toBeGreaterThan(yourAt[1] + 800);
    expect(settingsAfter[1]).toBeGreaterThan(settingsBefore[1]);

    b.run(
      [
        'write "Start here": above Landing',
        'put Help: left of "Start here"',
        "put Help: to the right of Landing",
        "put Help: above Landing",
      ].join("\n"),
    );
    const landingAt = b.copy.places.get("Landing") ?? [0, 0];
    const helpAt = b.copy.places.get("Help") ?? [0, 0];
    expect(helpAt[1] + 800).toBeLessThan(landingAt[1]);
    assertApart(b.lies());
  });

  it("writes, moves without duplicating, and removes board sentences", () => {
    const b = makeBoard(screenLines(["Landing", "Sign in"]));
    b.run("line up: Landing, Sign in");
    b.run('write "Everybody starts here": above Landing');
    expect(b.copy.notes.size).toBe(1);
    // A sentence right above an unheaded row becomes its heading.
    expect(sayRows(rowsOf(b.lies()))).toBe('"Everybody starts here": Landing, Sign in');

    // Saying the same words again moves the sentence instead of adding a second one.
    const firstId = [...b.copy.notes.keys()][0];
    b.run('write "Everybody starts here": below Sign in');
    expect(b.copy.notes.size).toBe(1);
    expect([...b.copy.notes.keys()][0]).toBe(firstId);

    b.run('remove "Everybody starts here"');
    expect(b.copy.notes.size).toBe(0);
    expect(sayRows(rowsOf(b.lies()))).toBe("Landing, Sign in");
  });

  it("mixes drawing and board lines in one stroke, keeps line numbers, and undoes in one go", () => {
    const b = makeBoard(screenLines(["Landing", "Sign in"]));
    const beforeTree = b.copy.shown;
    const mixed = [
      "```",
      'write "Welcome row": above Landing',
      "add Reset: screen, 390 x 844",
      '  "Send": button',
      "  put: field",
      'line up "1 Start": Landing, Sign in, Reset',
      "set MissingBox: 200 wide",
      "```",
    ].join("\n");
    const told = tellBoard(b.lies(), mixed, () => "n1");
    expect(told.wrong).toEqual([]);
    const drawn = change(b.copy.shown, told.others);
    // Line 7 in the input is `set MissingBox: 200 wide`; its line number is preserved.
    expect(drawn.wrong.map((w) => w.line)).toEqual([7]);

    b.run(
      [
        "add Reset: screen, 390 x 844",
        '  "Send": button',
        'line up "1 Start": Landing, Sign in, Reset',
        'write "Ask first": above Landing',
      ].join("\n"),
    );
    expect(b.copy.shown.boxes.map((x) => x.name)).toEqual(["Landing", "Sign in", "Reset"]);
    expect(sayRows(rowsOf(b.lies()))).toBe('"1 Start": Landing, Sign in, Reset');
    assertApart(b.lies());

    // One undo takes back the added page, the row places, and both sentences together.
    const undone = b.copy.undo();
    expect(undone.did).toBe(true);
    const undoSent = b.copy.next() as Sent;
    const res = b.room.take(undoSent, AGENT);
    if (res.stroke) {
      b.copy.hear(res.stroke);
    }
    expect(equal(b.copy.shown, beforeTree)).toBe(true);
    expect(b.copy.places.size).toBe(0);
    expect(b.copy.notes.size).toBe(0);
  });

  it("reports every mistake with its line number and nearest name or sentence", () => {
    const b = makeBoard(screenLines(["One chat", "Your chats"]));
    b.run('write "Everybody starts here": above One chat');
    const bad = [
      "line up: ",
      "line up Bad: One chat",
      'line up "": One chat',
      'line up "2 Chats": One chats',
      "put One chat: diagonal Your chats",
      "put One chat: below",
      "put One chat: below One chat",
      "put: below One chat",
      'put One chat: below "Missing quote',
      'put One chat: below "Everybody start here"',
      "write NoQuotes: above One chat",
      'write "Everybody starts here": above "Everybody starts here"',
      'remove "Everybody start here"',
      'remove "Bad',
    ].join("\n");
    const told = tellBoard(b.lies(), bad, () => "n9");
    expect(told.wrong.map((w) => w.line)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(told.wrong[3]).toEqual({
      line: 4,
      what: 'no page is called "One chats". Did you mean "One chat"?',
    });
    expect(told.wrong[9]).toEqual({
      line: 10,
      what: 'no sentence says "Everybody start here". Did you mean "Everybody starts here"?',
    });
    expect(told.wrong[12]?.what).toBe(
      'no sentence says "Everybody start here". Did you mean "Everybody starts here"?',
    );
  });
});

const DIRS = ["right of", "left of", "below", "above"] as const;
type FinalRow = { readonly head: string; readonly pages: readonly string[] };

function randomBatch(
  dice: Dice,
  trial: number,
  allNames: string[],
): readonly [readonly string[], FinalRow | undefined] {
  const cmds: string[] = [];
  if (dice.below(3) === 0) {
    const extra = `Fresh ${trial}`;
    allNames.push(extra);
    cmds.push(`add ${extra}: screen, ${dice.pick([390, 1280])} x ${dice.pick([800, 844])}`);
  }
  const usedHeads: string[] = [];
  let finalRow: FinalRow | undefined;
  const steps = 1 + dice.below(4);
  for (let s = 0; s < steps; s++) {
    [finalRow] = addRandomStep(dice, trial, s, allNames, usedHeads, cmds);
  }
  return [cmds, finalRow];
}

function addRandomStep(
  dice: Dice,
  trial: number,
  step: number,
  allNames: readonly string[],
  usedHeads: string[],
  cmds: string[],
): readonly [FinalRow | undefined] {
  const kind = dice.below(5);
  if (kind <= 1) {
    const pick = dice.shuffle(allNames).slice(0, 1 + dice.below(Math.min(4, allNames.length)));
    if (dice.below(5) === 0) {
      cmds.push(`line up: ${pick.join(", ")}`);
      return [undefined];
    }
    const reuse = usedHeads.length > 0 && dice.below(3) === 0;
    const h = reuse ? dice.pick(usedHeads) : `Row ${trial}_${step}`;
    if (!reuse) {
      usedHeads.push(h);
    }
    cmds.push(`line up "${h}": ${pick.join(", ")}`);
    return [reuse ? undefined : { head: h, pages: pick }];
  }
  if (kind === 2 && allNames.length >= 2) {
    const [a, t] = dice.shuffle(allNames);
    cmds.push(`put ${a}: ${dice.pick(DIRS)} ${t}`);
  } else if (kind === 3) {
    const h = `Note ${trial}_${dice.below(3)}`;
    if (!usedHeads.includes(h)) {
      usedHeads.push(h);
    }
    cmds.push(`write "${h}": ${dice.pick(DIRS)} ${dice.pick(allNames)}`);
  } else if (usedHeads.length > 0) {
    const gone = usedHeads.pop() as string;
    cmds.push(`remove "${gone}"`);
  }
  return [undefined];
}

function checkUndo(
  b: Harness,
  beforeText: string,
  beforePlaces: ReadonlyMap<string, readonly [number, number]>,
  beforeNotes: ReadonlyMap<string, ActiveNote>,
): void {
  const undone = b.copy.undo();
  if (!undone.did) {
    return;
  }
  const sent = b.copy.next() as Sent;
  const back = b.room.take(sent, AGENT);
  if (back.stroke) {
    b.copy.hear(back.stroke);
  }
  expect(equal(b.copy.shown, readText(beforeText).tree)).toBe(true);
  expect(Object.fromEntries(b.copy.places)).toEqual(Object.fromEntries(beforePlaces));
  expect(Object.fromEntries(b.copy.notes)).toEqual(Object.fromEntries(beforeNotes));
}

function rowGaps(lies: Lies, pages: readonly string[]): readonly number[] {
  const byName = new Map(
    laySpots(lies)
      .filter((s) => !s.note)
      .map((s) => [s.key, s]),
  );
  const gaps: number[] = [];
  for (let i = 0; i + 1 < pages.length; i++) {
    const l = byName.get(pages[i] as string);
    const r = byName.get(pages[i + 1] as string);
    if (l && r) {
      gaps.push(r.x - (l.x + l.wide));
    }
  }
  return gaps;
}

function checkRowInsertOnBoard(b: Harness, dice: Dice): void {
  const rows = rowsOf(b.lies());
  const targetRow = rows.find(
    (r) =>
      r.pages.length >= 2 &&
      r.pages.length < b.copy.shown.boxes.length &&
      rowGaps(b.lies(), r.pages).every((g) => g === 90),
  );
  if (!targetRow) {
    return;
  }
  const inRow = new Set(targetRow.pages);
  const outside = b.copy.shown.boxes.map((x) => x.name).find((n) => !inRow.has(n));
  if (outside === undefined) {
    return;
  }
  const before = new Map(laySpots(b.lies()).map((s) => [s.key, [s.x, s.y] as const]));
  const outSpot = laySpots(b.lies()).find((s) => !s.note && s.key === outside);
  const maxShift = (outSpot?.wide ?? 1280) + 90;
  const at = dice.below(targetRow.pages.length);
  const side = dice.pick(["right of", "left of"] as const);
  b.run(`put ${outside}: ${side} ${targetRow.pages[at]}`);
  assertApart(b.lies());
  const expected = [...targetRow.pages];
  expected.splice(side === "right of" ? at + 1 : at, 0, outside);
  expect(rowGaps(b.lies(), expected)).toEqual(
    Array.from({ length: expected.length - 1 }, () => 90),
  );
  for (const name of targetRow.pages) {
    const oldX = (before.get(name) ?? [0, 0])[0];
    const newX = (b.copy.places.get(name) ?? [0, 0])[0];
    expect(Math.abs(newX - oldX)).toBeLessThanOrEqual(maxShift);
  }
}

describe("500 random boards", () => {
  it("keeps everything apart and reports what line up was told across 500 seeded boards", () => {
    const dice = new Dice(20261226);
    for (let trial = 0; trial < 500; trial++) {
      const names = Array.from({ length: 2 + dice.below(8) }, (_, k) => `Page ${k + 1}`);
      const specs = names.map(
        (n) => `${n}: screen, ${dice.pick([390, 768, 1280])} x ${dice.pick([600, 844, 1100])}`,
      );
      const heights = Object.fromEntries(names.map((n) => [n, dice.pick([500, 800, 844, 1350])]));
      const b = makeBoard(specs.join("\n"), {}, heights);
      if (dice.below(2) === 1) {
        const seed = dice.shuffle(names).slice(0, 1 + dice.below(names.length));
        b.run(`line up "Seed ${trial}": ${seed.join(", ")}`);
      }
      const [beforeText, beforePlaces, beforeNotes] = [
        writeText(b.copy.shown),
        new Map(b.copy.places),
        new Map(b.copy.notes),
      ];
      const [cmds, finalRow] = randomBatch(dice, trial, [...names]);
      if (cmds.length === 0) {
        continue;
      }
      const res = b.run(cmds.join("\n"));
      expect(res.wrong).toEqual([]);
      expect(res.treeWrong).toEqual([]);
      assertApart(b.lies());
      if (finalRow) {
        expect(rowsOf(b.lies())).toContainEqual({ says: finalRow.head, pages: finalRow.pages });
        expect(rowGaps(b.lies(), finalRow.pages).every((g) => g === 90)).toBe(true);
      }
      if (res.stroked) {
        checkUndo(b, beforeText, beforePlaces, beforeNotes);
      }
      checkRowInsertOnBoard(b, dice);
    }
  });
});

describe("small-model trials", () => {
  it("executes try 1: 12 existing pages into 3 headed rows with a remark", () => {
    const pages = [
      "Admin phone",
      "One chat",
      "Landing phone",
      "Settings",
      "Sign in phone",
      "Your chats",
      "Landing",
      "Admin",
      "One chat phone",
      "Sign in",
      "Settings phone",
      "Your chats phone",
    ];
    const b = makeBoard(screenLines(pages));
    const res = b.run(TRIAL_1);
    expect(res.wrong).toEqual([]);
    expect(res.treeWrong).toEqual([]);
    expect(sayRows(rowsOf(b.lies()))).toBe(
      [
        '"1 Welcome": Landing, Landing phone, Sign in, Sign in phone',
        '"2 Chats": Your chats, Your chats phone, One chat, One chat phone',
        '"3 Account": Settings, Settings phone, Admin, Admin phone',
      ].join("\n"),
    );
    assertApart(b.lies());
  });

  it("executes try 2: empty board to 12 new screens in 3 headed rows in one stroke", () => {
    const b = makeBoard();
    const res = b.run(TRIAL_2);
    expect(res.wrong).toEqual([]);
    expect(res.treeWrong).toEqual([]);
    expect(b.copy.shown.boxes).toHaveLength(12);
    expect(sayRows(rowsOf(b.lies()))).toBe(
      [
        '"1 Find a train": Search, Results, Seat map, Fare rules',
        '"2 Book": Passenger, Extras, Payment, Ticket ready',
        '"3 Travel": My trips, Live train, Change seat, Help desk',
      ].join("\n"),
    );
    assertApart(b.lies());
  });

  it("executes try 3: add 2 screens, 3 rows, replace sentence, and put phone below desk", () => {
    const existing = [
      "Catalog",
      "Catalog phone",
      "Product",
      "Product phone",
      "Bag",
      "Bag phone",
      "Checkout",
      "Checkout phone",
      "Orders",
      "Orders phone",
    ];
    const b = makeBoard(screenLines(existing), {
      notes: [{ id: "old1", says: "Draft layout", at: [0, -100] }],
    });
    const res = b.run(TRIAL_3);
    expect(res.wrong).toEqual([]);
    expect(res.treeWrong).toEqual([]);
    expect([...b.copy.notes.values()].map((n) => n.says)).not.toContain("Draft layout");
    expect([...b.copy.notes.values()].map((n) => n.says)).toContain("Needs support approval");
    const refundAt = b.copy.places.get("Refund") ?? [0, 0];
    const phoneAt = b.copy.places.get("Refund phone") ?? [0, 0];
    expect(phoneAt[0]).toBe(refundAt[0]);
    expect(phoneAt[1]).toBeGreaterThan(refundAt[1] + 800);
    assertApart(b.lies());
  });
});
