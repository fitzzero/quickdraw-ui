import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { BOARD_PAGE } from "#board/board-page";
import { wrongSent } from "#board/check";
import { Copy } from "#board/copy";
import { tellBoard } from "#board/lines";
import { common, end } from "#board/rect";
import { Dice } from "#board/robot";
import { type ActiveNote, Room } from "#board/room";
import { clusterRows, laySpots, type Lies, rowsOf, sayRows, type Size } from "#board/rows";
import { arrowGap, arrowGapsOf, BESIDE, isPair, PAIR_GAP, pageGapX } from "#board/settle";
import { firstLine } from "#board/split-lines";
import { doneOf } from "#board/stroke";
import type { Beside, Sent, Who } from "#board/wire";
import { change } from "#bones/lines";
import { saidAs } from "#bones/names";
import { PAGE } from "#bones/page";
import { readText, writeText } from "#bones/text";
import { type Box, equal, type Tree } from "#bones/tree";

// Two thousand random rows take their time on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const AGENT: Who = { id: "agent", name: "Agent", isAgent: true };
const APP_TEXT = readFileSync(new URL("app.txt", import.meta.url), "utf8");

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

const TRIAL_4 = `put "4 Behind it": above "2 Chats"
line up "3 Me": Account, Account phone, Profile, Profile phone
write "Never works": at Account.Danger Zone`;

const TRIAL_5 = `line up "1 Browse\\nPick dishes": Home, Home phone, Menu, Menu phone
line up "2 Order\\nPay and track": Cart, Cart phone, Receipt, Receipt phone
write "Launch draft": above Home
write "Check expired codes": at Cart.Promo`;

const TRIAL_6 = `add Refund: screen, 1280 x 800
  Submit: button "Request refund"
add Refund phone: screen, 390 x 844
  Submit: button "Request refund"
line up "3 After": Orders, Orders phone, Refund, Refund phone
put "3 After": above "2 Buy"
remove "Old note"
write "Needs merchant key": at Checkout.Apple Pay`;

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

const countInside = (box: Box | undefined): number =>
  (box?.inside ?? []).reduce((sum, child) => sum + 1 + countInside(child), 0);

function makeBoard(text = "", beside: Beside = {}, heights: Record<string, number> = {}): Harness {
  const tall = new Map(Object.entries(heights));
  const sizeOf = (page: string, tree: Tree): Size => {
    const b = tree.boxes.find((one) => one.name === page);
    const wide = b?.wide ?? 390;
    const minHigh = b?.high ?? (b?.kind === "screen" ? 844 : 200);
    const contentHigh = countInside(b) > 0 ? 120 + countInside(b) * 80 : 0;
    return { wide, high: tall.get(page) ?? Math.max(minHigh, contentHigh) };
  };
  let startBeside = beside;
  if (!beside.places && text !== "") {
    const notes =
      beside.notes?.flatMap((n) => (n.says === null ? [] : [{ ...n, says: n.says }])) ?? [];
    const seeded = laySpots({ tree: readText(text).tree, places: new Map(), notes, sizeOf });
    startBeside = {
      ...beside,
      places: Object.fromEntries(
        seeded.flatMap((s) => (s.note ? [] : [[s.key, [s.x, s.y] as const]])),
      ),
    };
  }
  const room = new Room({ n: 0, text, beside: startBeside }, () => 0);
  const copy = new Copy("p1");
  copy.open(room.start());
  let seq = 0;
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

describe("BOARD_PAGE", () => {
  it("explains row moves, two-line headings, first-line lookup, and box remarks without pixels", () => {
    const combined = `${PAGE}\n${BOARD_PAGE}`;
    expect(combined).toContain('line up "1 Start"');
    expect(combined).toContain("\\n begins a new line");
    expect(combined).toContain("first line");
    expect(combined).toContain('put "3 Account": above "2 Chats"');
    expect(combined).toContain("set Help: below Sign in");
    expect(combined).toContain("add Reset link: screen, 390 x 844, below Sign in phone");
    expect(combined).toContain('write "Everyone starts here": above Sign in');
    expect(combined).toContain('write "Never works": at Account.Danger Zone');
    expect(combined).toContain('rename "1 Start": "1 Welcome"');
    expect(combined).toContain('remove "Everyone starts here"');
    expect(BOARD_PAGE).toContain("never in pixels");
    expect(BOARD_PAGE).not.toContain("not move");
  });
});

describe("tellBoard and rowsOf", () => {
  it("lines pages up with 60 px pair gaps, 160 px column gaps, and 220 px row gaps", () => {
    const b = makeBoard(
      screenLines([
        "Landing",
        "Landing phone",
        "Sign in",
        "Your chats",
        "Your chats phone",
        "One chat",
        "One chat phone",
        "Scratch",
        "Ideas",
      ]),
    );
    b.run('line up "1 Welcome": Landing, Landing phone, Sign in');
    const second = b.run(
      'line up "2 Chats": Your chats, Your chats phone, One chat, One chat phone',
    );
    expect(second.wrong).toEqual([]);
    const p1 = b.copy.places.get("Landing") ?? [0, 0];
    const p1Phone = b.copy.places.get("Landing phone") ?? [0, 0];
    const sign = b.copy.places.get("Sign in") ?? [0, 0];
    expect(p1Phone[0] - (p1[0] + 1280)).toBe(60);
    expect(sign[0] - (p1Phone[0] + 390)).toBe(160);

    const yc = b.copy.places.get("Your chats") ?? [0, 0];
    const ycp = b.copy.places.get("Your chats phone") ?? [0, 0];
    const oc = b.copy.places.get("One chat") ?? [0, 0];
    const ocp = b.copy.places.get("One chat phone") ?? [0, 0];
    // Landing phone is 844 high, so row 2 sits 220 below it.
    expect(yc[1]).toBe(p1[1] + 844 + 220);
    expect([yc[1], ycp[1], oc[1], ocp[1]]).toEqual([yc[1], yc[1], yc[1], yc[1]]);
    expect(ycp[0] - (yc[0] + 1280)).toBe(60);
    expect(oc[0] - (ycp[0] + 390)).toBe(160);
    expect(ocp[0] - (oc[0] + 1280)).toBe(60);
    const head = [...b.copy.notes.values()].find((n) => n.says === "2 Chats") as ActiveNote;
    expect(head.at?.[1]).toBe(yc[1]);
    expect(head.at?.[0]).toBeLessThan(yc[0]);

    b.run("line up: Scratch, Ideas");
    expect(sayRows(rowsOf(b.lies()))).toBe(
      [
        '"1 Welcome": Landing, Landing phone, Sign in',
        '"2 Chats": Your chats, Your chats phone, One chat, One chat phone',
        "Scratch, Ideas",
      ].join("\n"),
    );
    assertApart(b.lies());
  });

  it("reads the names of pages as it has said them, whatever is in those", () => {
    const names = ["Checkout → Paid", "“Sale”", "The „new“ one"];
    const page = { kind: "screen", wide: 390, high: 844 } as const;
    const boxes = names.map((name): Box => ({ name, ...page }));
    const b = makeBoard(writeText({ boxes, arrows: [] }));
    b.run(`line up "1 Buy": ${names.map(saidAs).join(", ")}`);
    expect(rowsOf(b.lies())).toEqual([{ says: "1 Buy", pages: names }]);
    const said = sayRows(rowsOf(b.lies()));
    b.run(`line up ${said}`);
    expect(sayRows(rowsOf(b.lies()))).toBe(said);
    b.run(`rename ${saidAs("Checkout → Paid")}: Done → home\nset ${saidAs("“Sale”")}: 400 wide`);
    expect(b.copy.shown.boxes.map(({ name, wide }) => [name, wide])).toEqual([
      ["Done → home", 390],
      ["“Sale”", 400],
      ["The „new“ one", 390],
    ]);
  });

  it("keeps a row's heading when its first page moves away, unless another page blocks it", () => {
    const b = makeBoard(screenLines(["Help", "Login"]));
    b.run('line up "4 X": Help, Login');
    b.run('line up "5 Y": Help');
    expect(sayRows(rowsOf(b.lies()))).toBe(['"4 X": Login', '"5 Y": Help'].join("\n"));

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

  it("knows a heading that needs more room than there is beside its row", () => {
    // Whoever put it there has narrower letters. Here it pushes down the page that it would lie on.
    const says = "1 The way in\nLanding, signing in, and what can go wrong";
    const notes = [{ id: "h1", says, at: [-480, 0] as const }];
    for (const names of [["Landing"], ["Landing", "Sign in"]]) {
      const places = Object.fromEntries(names.map((name, k) => [name, [k * 1500, 0] as const]));
      const lies = makeBoard(screenLines(names), { places, notes }).lies();
      const [head, page] = [...laySpots(lies)].sort((one, two) => one.x - two.x);
      expect(head && page && end(head, 0) > page.x && page.y > 0).toBe(true);
      expect(rowsOf(lies)).toEqual([{ says, pages: names }]);
    }
    // One that begins further down there is about something else.
    const low = notes.map((one) => ({ ...one, at: [-480, 860] as const }));
    const places = { Short: [0, 0], Tall: [500, 0] } as const;
    const text = "Short: screen, 390 x 800\nTall: screen, 390 x 1600";
    const lies = makeBoard(text, { places, notes: low }, { Short: 800, Tall: 1600 }).lies();
    expect(rowsOf(lies)).toEqual([{ pages: ["Short", "Tall"] }]);
  });

  it("preserves order, pair and column gaps, and minimal shift across 2,000 random row insertions", () => {
    const base = makeBoard(screenLines(["A phone", "B phone", "C phone", "D phone", "New phone"]));
    base.run('line up "1 Row": A phone, B phone, C phone, D phone');
    base.run("put New phone: right of A phone");
    expect(
      ["A phone", "New phone", "B phone", "C phone", "D phone"].map(
        (n) => base.copy.places.get(n)?.[0],
      ),
    ).toEqual([0, 550, 1100, 1650, 2200]);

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
      const maxShift = extraWide + BESIDE;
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
        expect(rightX - (leftX + wide)).toBe(isPair(leftName, rightName) ? PAIR_GAP : BESIDE);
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
    expect(b.copy.places.get("A")).toEqual([1440, oldY]);
    expect(b.copy.places.get("D")).toEqual(oldD);
    assertApart(b.lies());
  });

  it("routes top-level board sides from add, set, move, and put", () => {
    const b = makeBoard(
      [
        "Plants: screen, 1280 x 800",
        '  Title: title "Plants"',
        '  Save: button "Save"',
        "Refund: screen, 1280 x 800",
        "Refund phone: screen, 1280 x 800",
      ].join("\n"),
    );
    b.run('line up "1 Main": Plants, Refund, Refund phone');

    const t1 = tellBoard(
      b.lies(),
      [
        "add Reminders: screen, 390 x 700, right of Plants",
        '  Head: title "Reminders"',
        '  Done: button "Done", right of Head',
        "set MissingInner: 100 wide",
      ].join("\n"),
      () => "n1",
    );
    expect(t1.others).toBe(
      [
        "add Reminders: screen, 390 x 700",
        '  Head: title "Reminders"',
        '  Done: button "Done", right of Head',
        "set MissingInner: 100 wide",
      ].join("\n"),
    );
    expect(change(b.copy.shown, t1.others).wrong.map((w) => w.line)).toEqual([4]);

    b.run(
      [
        "add Reminders: screen, 390 x 700, right of Plants",
        '  Head: title "Reminders"',
        '  Done: button "Done", right of Head',
      ].join("\n"),
    );
    const remindersBox = b.copy.shown.boxes.find((x) => x.name === "Reminders");
    expect(remindersBox?.near).toBeUndefined();
    expect(remindersBox?.inside?.[1]?.near).toEqual([{ side: "right of", to: "Reminders.Head" }]);
    const [px, py] = b.copy.places.get("Plants") ?? [0, 0];
    expect(b.copy.places.get("Reminders")).toEqual([px + 1280 + 160, py]);

    const t2 = b.run("set Refund phone: below Refund");
    expect(t2.others).toBe("");
    const [rx, ry] = b.copy.places.get("Refund") ?? [0, 0];
    expect(b.copy.places.get("Refund phone")).toEqual([rx, ry + 800 + 220]);

    const t3 = b.run("set Refund phone: 390 x 700, left of Refund");
    expect(t3.others).toBe("set Refund phone: 390 x 700");
    const phoneBox = b.copy.shown.boxes.find((x) => x.name === "Refund phone");
    expect([phoneBox?.wide, phoneBox?.high, phoneBox?.near]).toEqual([390, 700, undefined]);
    const [rx2, ry2] = b.copy.places.get("Refund") ?? [0, 0];
    const [phx] = b.copy.places.get("Refund phone") ?? [0, 0];
    expect(rx2 - (phx + 390)).toBe(160);

    const t4 = b.run("move Refund phone: below Refund");
    expect(t4.others).toBe("");
    expect(b.copy.places.get("Refund phone")).toEqual([rx2, ry2 + 800 + 220]);

    const t5 = b.run("put Refund phone: right of Refund");
    expect(t5.others).toBe("");
    // Refund phone after Refund is a pair, so it stands 60 px beside Refund.
    expect(b.copy.places.get("Refund phone")).toEqual([rx2 + 1280 + 60, ry2]);
  });

  it("leaves 3D depth and inner-box sides in change", () => {
    const b = makeBoard(
      [
        "Plants: screen, 1280 x 800",
        '  Title: title "Plants"',
        '  Save: button "Save"',
        "Refund: screen, 1280 x 800",
      ].join("\n"),
    );
    const inner = b.run(
      [
        "add Slab: 3D model, 200 x 200, 400 behind Plants, in front of Refund",
        "set Save: below Title",
        'add Plants.Cancel: button "Cancel", right of Save',
      ].join("\n"),
    );
    expect(inner.did).toEqual([]);
    expect(inner.beside).toEqual({});
    const slab = b.copy.shown.boxes.find((x) => x.name === "Slab");
    expect(slab?.near).toEqual([
      { side: "behind", to: "Plants", by: 400 },
      { side: "in front of", to: "Refund" },
    ]);
    const plantsBox = b.copy.shown.boxes.find((x) => x.name === "Plants");
    expect(plantsBox?.inside?.[1]?.near).toEqual([{ side: "below", to: "Plants.Title" }]);
    expect(plantsBox?.inside?.[2]?.near).toEqual([{ side: "right of", to: "Plants.Save" }]);
  });

  it("moves an untouched row, its heading, and its remarks together as one unit", () => {
    const b = makeBoard(
      screenLines(["A", "A phone", "B", "B phone", "C", "C phone", "Tall"]),
      {},
      { Tall: 1900 },
    );
    b.run(
      [
        'line up "1 First": A, A phone',
        'line up "2 Second": B, B phone',
        'line up "3 Third": C, C phone',
        'write "Third note": above C',
        'write "Side note": right of C phone',
      ].join("\n"),
    );
    const before = new Map(
      laySpots(b.lies()).map((s) => [s.note?.says ?? s.key, [s.x, s.y] as const]),
    );
    b.run("put Tall: right of B");
    const after = new Map(
      laySpots(b.lies()).map((s) => [s.note?.says ?? s.key, [s.x, s.y] as const]),
    );

    expect(sayRows(rowsOf(b.lies()))).toBe(
      ['"1 First": A, A phone', '"2 Second": B, Tall, B phone', '"3 Third": C, C phone'].join("\n"),
    );
    const cBefore = before.get("C") ?? [0, 0];
    const cAfter = after.get("C") ?? [0, 0];
    const dy = cAfter[1] - cBefore[1];
    expect(dy).toBeGreaterThan(1000);
    for (const member of ["3 Third", "C", "C phone", "Third note", "Side note"]) {
      const oldAt = before.get(member) ?? [0, 0];
      const newAt = after.get(member) ?? [0, 0];
      expect(newAt).toEqual([oldAt[0], oldAt[1] + dy]);
    }
    for (const topMember of ["1 First", "A", "A phone"]) {
      expect(after.get(topMember)).toEqual(before.get(topMember));
    }
    assertApart(b.lies());
  });

  it("lines up the whole 30-page app in six rows, moves the last row to second place, and undoes cleanly", () => {
    const b = makeBoard(APP_TEXT);
    const setup = b.run(
      [
        'line up "1 Entry\\nWhere everybody comes in": Landing, Landing phone, Sign in, Sign in phone, Signing in, Signing in phone, Sign in required, Sign in required phone, Not found, Not found phone',
        'line up "2 Chats\\nTalking together": Your chats, Your chats phone, One chat, One chat phone',
        'line up "3 Me\\nWho I am for the others": Profile, Profile phone, Account, Account phone',
        'line up "4 Game\\nForty pictures a second": Game, Game phone, High scores, High scores phone, Discord, Discord phone',
        'line up "5 Admin\\nEvery table in one place": Services, Services phone, One service, One service phone',
        'line up "6 Behind it\\nHow the server works": Back end, Ada sends a message',
      ].join("\n"),
    );
    expect(setup.wrong).toEqual([]);
    expect(setup.treeWrong).toEqual([]);
    const initialRows = rowsOf(b.lies());
    expect(initialRows).toHaveLength(6);

    // Every desk + phone pair stands 60 px apart across the whole app.
    const landingAt = b.copy.places.get("Landing") ?? [0, 0];
    const landingPhoneAt = b.copy.places.get("Landing phone") ?? [0, 0];
    const signInAt = b.copy.places.get("Sign in") ?? [0, 0];
    expect(landingPhoneAt[0] - (landingAt[0] + 1280)).toBe(60);
    expect(signInAt[0] - (landingPhoneAt[0] + 390)).toBeGreaterThanOrEqual(160);

    const [beforeText, beforePlaces, beforeNotes] = [
      writeText(b.copy.shown),
      new Map(b.copy.places),
      new Map(b.copy.notes),
    ];

    const moved = b.run('put "6 Behind it": above "2 Chats"');
    expect(moved.wrong).toEqual([]);
    expect(moved.treeWrong).toEqual([]);
    assertApart(b.lies());

    const reordered = rowsOf(b.lies());
    expect(reordered).toEqual([
      initialRows[0],
      initialRows[5],
      initialRows[1],
      initialRows[2],
      initialRows[3],
      initialRows[4],
    ]);

    // Undo puts the sixth row and every shifted row back to the exact pixel.
    checkUndo(b, beforeText, beforePlaces, beforeNotes);
    expect(rowsOf(b.lies())).toEqual(initialRows);

    // Moving a row downward with `below` also keeps all six rows whole.
    const down = b.run('put "1 Entry": below "3 Me"');
    expect(down.wrong).toEqual([]);
    expect(rowsOf(b.lies())).toEqual([
      initialRows[1],
      initialRows[2],
      initialRows[0],
      initialRows[3],
      initialRows[4],
      initialRows[5],
    ]);
    assertApart(b.lies());
  });

  it("leaves room for arrow words plus 60 px between five services with ten arrows", () => {
    const services = [
      "Browser: external, 240 x 320",
      "  Session: text",
      "  Chat tab: text",
      "Live line: service, 240 x 320",
      "  Socket: service",
      "Core services: 260 x 360",
      "  Messages: service",
      "  Boards: service",
      "Push worker: service, 240 x 320",
      "  Sender: job",
      "Database: database, 260 x 360",
      "  Message rows: text",
      "  Board rows: text",
      "Browser.Session -> Live line.Socket: opens the live connection",
      "Browser.Chat tab -> Live line.Socket: sends her message right away",
      "Live line.Socket -> Browser.Chat tab: shows every stroke at once",
      "Live line.Socket -> Core services.Messages: hands it on after checking rights",
      "Core services.Messages -> Live line.Socket: tells everybody in the chat",
      "Core services.Messages -> Push worker.Sender: says which members are away",
      "Push worker.Sender -> Core services.Messages: reports expired push endpoints",
      "Push worker.Sender -> Database.Message rows: reads active device keys",
      "Core services.Messages -> Database.Message rows: writes message and last time together",
      "Core services.Boards -> Database.Board rows: saves open boards within five seconds",
    ].join("\n");
    const b = makeBoard(services);
    const res = b.run(
      'line up "Back end": Browser, Live line, Core services, Push worker, Database',
    );
    expect(res.wrong).toEqual([]);
    expect(res.treeWrong).toEqual([]);
    assertApart(b.lies());

    const byName = new Map(
      laySpots(b.lies())
        .filter((s) => !s.note)
        .map((s) => [s.key, s]),
    );
    const order = ["Browser", "Live line", "Core services", "Push worker", "Database"];
    expect(b.copy.shown.arrows).toHaveLength(10);
    for (const arrow of b.copy.shown.arrows) {
      const fromTop = arrow.from.split(".", 1)[0] ?? "";
      const toTop = arrow.to.split(".", 1)[0] ?? "";
      const [i, j] = [order.indexOf(fromTop), order.indexOf(toTop)];
      const left = byName.get(order[Math.min(i, j)] as string);
      const right = byName.get(order[Math.max(i, j)] as string);
      expect(left).toBeDefined();
      expect(right).toBeDefined();
      if (left && right) {
        const crossedRoom = right.x - end(left, 0);
        expect(crossedRoom).toBeGreaterThanOrEqual(arrowGap(arrow.does));
      }
    }

    // Adding an even wider arrow later widens the neighbor gap automatically.
    const beforePushX = (b.copy.places.get("Push worker") ?? [0, 0])[0];
    b.run(
      "add Core services.Boards -> Push worker.Sender: wakes every away device that still has a valid subscription",
    );
    const afterCore = laySpots(b.lies()).find((s) => s.key === "Core services");
    const afterPush = laySpots(b.lies()).find((s) => s.key === "Push worker");
    expect((afterPush?.x ?? 0) - beforePushX).toBeGreaterThan(100);
    if (afterCore && afterPush) {
      expect(afterPush.x - end(afterCore, 0)).toBeGreaterThanOrEqual(
        arrowGap("wakes every away device that still has a valid subscription"),
      );
    }
    assertApart(b.lies());
  });

  it("finds multi-line headings by their first line and renames sentences in place", () => {
    const b = makeBoard(
      [
        "Landing: screen, 1280 x 800",
        "Profile: screen, 1280 x 800",
        "Profile phone: screen, 390 x 844",
        "Account: screen, 1280 x 800",
        "Account phone: screen, 390 x 844",
      ].join("\n"),
    );
    b.run(
      [
        'line up "1 Entry\\nFirst visit": Landing',
        'line up "3 Me\\nWho I am for the others": Profile, Profile phone, Account, Account phone',
      ].join("\n"),
    );
    expect(rowsOf(b.lies()).map((r) => r.says)).toEqual([
      "1 Entry\nFirst visit",
      "3 Me\nWho I am for the others",
    ]);

    // Reordering by first line preserves the full two-line heading.
    b.run('line up "3 Me": Account, Account phone, Profile, Profile phone');
    expect(rowsOf(b.lies())[1]).toEqual({
      says: "3 Me\nWho I am for the others",
      pages: ["Account", "Account phone", "Profile", "Profile phone"],
    });

    // Moving a row by first line above another multi-line heading (also by first line) works.
    b.run('put "3 Me": above "1 Entry"');
    expect(rowsOf(b.lies()).map((r) => r.says)).toEqual([
      "3 Me\nWho I am for the others",
      "1 Entry\nFirst visit",
    ]);

    // `rename` updates words while keeping the heading right beside its row.
    const accountBefore = b.copy.places.get("Account");
    const headIdBefore = [...b.copy.notes.values()].find((n) => n.says.startsWith("3 Me"))?.id;
    const [snapText, snapPlaces, snapNotes] = [
      writeText(b.copy.shown),
      new Map(b.copy.places),
      new Map(b.copy.notes),
    ];
    const renamed = b.run('rename "3 Me": "3 My own"');
    expect(renamed.wrong).toEqual([]);
    expect(b.copy.places.get("Account")).toEqual(accountBefore);
    const headAfter = [...b.copy.notes.values()].find((n) => n.says === "3 My own");
    expect(headAfter?.id).toBe(headIdBefore);
    expect(rowsOf(b.lies())[0]?.says).toBe("3 My own");
    assertApart(b.lies());

    // Undo gives back the old two-line heading and its exact position.
    checkUndo(b, snapText, snapPlaces, snapNotes);
    expect(rowsOf(b.lies())[0]?.says).toBe("3 Me\nWho I am for the others");
  });

  it("leaves remarks at boxes without marking them as questions, and renames, removes, and undoes them", () => {
    const b = makeBoard(
      ["Account: screen, 1280 x 800", "  Danger Zone: 400 wide", '    "Delete": button'].join("\n"),
    );
    const [t0, p0, n0] = [writeText(b.copy.shown), new Map(b.copy.places), new Map(b.copy.notes)];
    const remarkRes = b.run('write "Never works": at Account.Danger Zone');
    expect(remarkRes.wrong).toEqual([]);
    const [remark] = [...b.copy.notes.values()];
    expect(remark).toMatchObject({
      says: "Never works",
      on: "Account.Danger Zone",
      by: "Agent",
    });
    expect(remark?.at).toBeUndefined();
    expect(remark?.asks).toBeUndefined();
    const id = remark?.id ?? "";
    expect(b.room.notes.get(id)?.asks).toBeUndefined();

    checkUndo(b, t0, p0, n0);

    b.run('write "Never works": at Account.Danger Zone');
    const [id2] = [...b.copy.notes.keys()];
    b.run('rename "Never works": "Disabled for now"');
    expect(b.copy.notes.get(id2 ?? "")?.says).toBe("Disabled for now");
    expect(b.copy.notes.get(id2 ?? "")?.on).toBe("Account.Danger Zone");

    b.run('remove "Disabled for now"');
    expect(b.copy.notes.size).toBe(0);
  });

  it("understands under, beneath, next to, beside, and colon-free move lines", () => {
    const b = makeBoard(screenLines(["Home", "Shop", "Pay", "Bag"]));
    b.run('line up "1 Store": Home, Shop');

    // `under` and `beneath` mean `below` on the board (never falling through to `over Home`).
    const r1 = b.run("set Pay: under Home");
    expect(r1.wrong).toEqual([]);
    expect(r1.treeWrong).toEqual([]);
    expect(b.copy.shown.boxes.find((x) => x.name === "Pay")?.over).toBeUndefined();
    const homeAt = b.copy.places.get("Home") ?? [0, 0];
    expect(b.copy.places.get("Pay")).toEqual([homeAt[0], homeAt[1] + 800 + 220]);

    const r2 = b.run("set Bag: beneath Shop");
    expect(r2.wrong).toEqual([]);
    expect(r2.treeWrong).toEqual([]);
    const shopAt = b.copy.places.get("Shop") ?? [0, 0];
    expect(b.copy.places.get("Bag")).toEqual([shopAt[0], shopAt[1] + 800 + 220]);

    // `next to` and `beside` mean `right of`.
    const r3 = b.run("set Pay: next to Shop");
    expect(r3.wrong).toEqual([]);
    expect(b.copy.places.get("Pay")).toEqual([shopAt[0] + 1280 + 160, shopAt[1]]);

    const r4 = b.run("add Help: screen, 390 x 844, beside Pay");
    expect(r4.wrong).toEqual([]);
    expect(r4.treeWrong).toEqual([]);
    const payAt = b.copy.places.get("Pay") ?? [0, 0];
    expect(b.copy.places.get("Help")).toEqual([payAt[0] + 1280 + 160, payAt[1]]);

    // Colon-free `move` (and `put`) works for pages and quoted row headings alike.
    const b2 = makeBoard(screenLines(["Home", "Shop", "About"]));
    b2.run('line up "1 First": Home');
    b2.run('line up "2 Second": About');
    const m1 = b2.run("move Shop to the right of Home");
    expect(m1.wrong).toEqual([]);
    expect(m1.treeWrong).toEqual([]);
    const h2 = b2.copy.places.get("Home") ?? [0, 0];
    expect(b2.copy.places.get("Shop")).toEqual([h2[0] + 1280 + 160, h2[1]]);

    const m2 = b2.run('move "2 Second" above "1 First"');
    expect(m2.wrong).toEqual([]);
    expect(m2.treeWrong).toEqual([]);
    expect(rowsOf(b2.lies()).map((r) => r.says)).toEqual(["2 Second", "1 First"]);

    // Colon-free `write` works both on the board and at a box.
    const w1 = b2.run('write "Ask first" above Shop');
    expect(w1.wrong).toEqual([]);
    expect(
      [...b2.copy.notes.values()].some((n) => n.says === "Ask first" && n.at !== undefined),
    ).toBe(true);
    const w2 = b2.run('write "Check totals" at Shop');
    expect(w2.wrong).toEqual([]);
    expect([...b2.copy.notes.values()].find((n) => n.says === "Check totals")?.on).toBe("Shop");
    assertApart(b2.lies());
  });

  it("keeps desk and phone pairs 60 px apart whatever arrows say between them", () => {
    const b = makeBoard(
      [
        "Services: screen, 1280 x 800",
        '  Card: button "Open"',
        "One service: screen, 1280 x 800",
        "  Details: 400 wide",
        "One service phone: screen, 390 x 844",
        '  Info: button "Info"',
        "Services.Card -> One service: opens the selected service table",
        "One service -> One service phone.Info: on a phone, slides in",
      ].join("\n"),
    );
    b.run('line up "5 Admin": Services, One service, One service phone');
    const servicesAt = b.copy.places.get("Services") ?? [0, 0];
    const deskAt = b.copy.places.get("One service") ?? [0, 0];
    const phoneAt = b.copy.places.get("One service phone") ?? [0, 0];
    expect(deskAt[0] - (servicesAt[0] + 1280)).toBeGreaterThanOrEqual(
      arrowGap("opens the selected service table"),
    );
    expect(phoneAt[0] - (deskAt[0] + 1280)).toBe(60);

    // Adding an even longer arrow between the pair later still leaves the pair 60 px apart.
    b.run(
      "add One service phone.Info -> One service.Details: opens the details drawer over the phone screen",
    );
    const deskAfter = b.copy.places.get("One service") ?? [0, 0];
    const phoneAfter = b.copy.places.get("One service phone") ?? [0, 0];
    expect(phoneAfter[0] - (deskAfter[0] + 1280)).toBe(60);
    assertApart(b.lies());
  });

  it("takes box remarks along when an agent removes a box, its parent, or its page, and restores both on undo", () => {
    const ben: Who = { id: "ben", name: "Ben" };
    const startText = [
      "Home: screen, 1280 x 800",
      "  Sidebar: 280 wide",
      '    Menu: button "Menu"',
      "Shop: screen, 1280 x 800",
    ].join("\n");
    const b = makeBoard(startText);
    const benNote = { id: "asks ben-1", says: "Is that all?", on: "Home.Sidebar.Menu" };
    const benStroke = b.room.take(
      { id: "s-ben", page: "p-ben", at: b.room.n, changes: [], beside: { notes: [benNote] } },
      ben,
    );
    if (benStroke.stroke) {
      b.copy.hear(benStroke.stroke);
    }
    expect(b.copy.notes.get("asks ben-1")).toEqual({ ...benNote, by: "Ben" });

    // Even a note sent by an agent with an id starting with "asks " is a remark unless `asks: true`.
    const agentRemark = b.room.take(
      {
        id: "s-ag",
        page: "p-ag",
        at: b.room.n,
        changes: [],
        beside: { notes: [{ id: "asks 1234", says: "Plain remark", on: "Shop" }] },
      },
      AGENT,
    );
    if (agentRemark.stroke) {
      b.copy.hear(agentRemark.stroke);
    }
    expect(b.copy.notes.get("asks 1234")).toEqual({
      id: "asks 1234",
      says: "Plain remark",
      on: "Shop",
      by: "Agent",
    });

    // Renaming the box keeps Ben's remark attached to the renamed box.
    b.run("rename Home.Sidebar.Menu: Nav");
    expect(b.copy.notes.get("asks ben-1")?.on).toBe("Home.Sidebar.Nav");

    // Removing the box itself takes Ben's remark away in the same stroke (even with no board lines).
    const [t1, p1, n1] = [writeText(b.copy.shown), new Map(b.copy.places), new Map(b.copy.notes)];
    const delBox = b.run("remove Home.Sidebar.Nav");
    expect(delBox.did).toEqual([]);
    expect(b.copy.notes.has("asks ben-1")).toBe(false);

    // Adding a brand-new Nav box does not revive Ben's deleted remark; undoing both restores box + remark.
    b.run('add Home.Sidebar.Nav: button "Nav"');
    expect(b.copy.notes.has("asks ben-1")).toBe(false);
    b.copy.undo();
    b.copy.hear(b.room.take(b.copy.next() as Sent, AGENT).stroke as never);
    checkUndo(b, t1, p1, n1);
    expect(b.copy.notes.get("asks ben-1")).toEqual({
      id: "asks ben-1",
      says: "Is that all?",
      on: "Home.Sidebar.Nav",
      by: "Ben",
    });

    // Removing the box around it (`Home.Sidebar`) also takes the inner remark and restores both on one undo.
    const [t2, p2, n2] = [writeText(b.copy.shown), new Map(b.copy.places), new Map(b.copy.notes)];
    b.run("remove Home.Sidebar");
    expect(b.copy.notes.has("asks ben-1")).toBe(false);
    checkUndo(b, t2, p2, n2);
    expect(b.copy.notes.get("asks ben-1")?.on).toBe("Home.Sidebar.Nav");

    // Removing the whole page (`Home`) takes the remark (also when `places` is empty) and restores both on undo.
    const [t3, p3, n3] = [writeText(b.copy.shown), new Map(b.copy.places), new Map(b.copy.notes)];
    b.run("remove Home");
    expect(b.copy.notes.has("asks ben-1")).toBe(false);
    checkUndo(b, t3, p3, n3);
    expect(b.copy.notes.get("asks ben-1")?.on).toBe("Home.Sidebar.Nav");

    const unplaced = tellBoard(
      {
        tree: readText("Home: screen\n  Menu: button").tree,
        places: new Map(),
        notes: [{ id: "n-raw", says: "Gone too", on: "Home.Menu" }],
        sizeOf: () => ({ wide: 390, high: 844 }),
      },
      "remove Home.Menu",
      () => "n99",
    );
    expect(unplaced.beside).toEqual({ notes: [{ id: "n-raw", says: null }] });
  });

  it("asks sizeOf with the updated drawing for grown pages, sizeless phones, and long new pages", () => {
    const b = makeBoard();
    const thirtyRows = Array.from({ length: 30 }, (_, i) => `  Row${i + 1}: text "Item ${i + 1}"`);
    const first = b.run(
      [
        "add List: screen, 390 x 844",
        ...thirtyRows,
        "add Help: screen",
        "add Next: screen, 390 x 844",
        "add After: screen, 1280 x 800",
        'line up "1 First": List, Help',
        'line up "2 Second": Next, After',
      ].join("\n"),
    );
    expect(first.wrong).toEqual([]);
    expect(first.treeWrong).toEqual([]);

    const listAt = b.copy.places.get("List") ?? [0, 0];
    const helpAt = b.copy.places.get("Help") ?? [0, 0];
    const nextAt = b.copy.places.get("Next") ?? [0, 0];
    const afterAt = b.copy.places.get("After") ?? [0, 0];
    expect(helpAt).toEqual([listAt[0] + 390 + 160, listAt[1]]);
    expect(nextAt[1]).toBe(listAt[1] + 2520 + 220);
    expect(afterAt[1]).toBe(nextAt[1]);
    expect(afterAt[0]).toBe(nextAt[0] + 390 + 160);
    expect(sayRows(rowsOf(b.lies()))).toBe(
      ['"1 First": List, Help', '"2 Second": Next, After'].join("\n"),
    );

    b.run(
      [
        "add Bottom: screen, 1280 x 800",
        "add Bottom phone: screen, 390 x 844",
        'line up "3 Third": Bottom, Bottom phone',
      ].join("\n"),
    );
    const growExisting = [
      ...Array.from({ length: 30 }, (_, i) => `add Next.Item${i + 1}: text "Line ${i + 1}"`),
      'write "Grew in place": above Next',
    ].join("\n");
    const second = b.run(growExisting);
    expect(second.wrong).toEqual([]);
    expect(second.treeWrong).toEqual([]);
    const bottomAt = b.copy.places.get("Bottom") ?? [0, 0];
    const bottomPhoneAt = b.copy.places.get("Bottom phone") ?? [0, 0];
    expect(bottomAt[1]).toBe(nextAt[1] + 2520 + 220);
    expect(bottomPhoneAt[1]).toBe(bottomAt[1]);
    expect(sayRows(rowsOf(b.lies()))).toBe(
      ['"1 First": List, Help', '"2 Second": Next, After', '"3 Third": Bottom, Bottom phone'].join(
        "\n",
      ),
    );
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
    expect(sayRows(rowsOf(b.lies()))).toBe('"Everybody starts here": Landing, Sign in');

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
    const beforePlaces = new Map(b.copy.places);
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
    expect(drawn.wrong.map((w) => w.line)).toEqual([7]);

    b.run(
      [
        "add Reset: screen, 390 x 844",
        '  "Send": button',
        'line up "1 Start": Sign in, Landing, Reset',
        'write "Ask first": above Sign in',
      ].join("\n"),
    );
    expect(b.copy.shown.boxes.map((x) => x.name)).toEqual(["Landing", "Sign in", "Reset"]);
    expect(sayRows(rowsOf(b.lies()))).toBe('"1 Start": Sign in, Landing, Reset');
    assertApart(b.lies());

    const undone = b.copy.undo();
    expect(undone.did).toBe(true);
    const undoSent = b.copy.next() as Sent;
    const res = b.room.take(undoSent, AGENT);
    if (res.stroke) {
      b.copy.hear(res.stroke);
    }
    expect(equal(b.copy.shown, beforeTree)).toBe(true);
    expect(Object.fromEntries(b.copy.places)).toEqual(Object.fromEntries(beforePlaces));
    expect(b.copy.notes.size).toBe(0);
  });

  it("reports every mistake with its line number and nearest heading, sentence, page, or box", () => {
    const b = makeBoard(
      [
        "One chat: screen, 1280 x 800",
        "Your chats: screen, 1280 x 800",
        "Account: screen, 1280 x 800",
        "  Danger Zone: 400 wide",
      ].join("\n"),
    );
    b.run(
      [
        'line up "2 Chats\\nTalking together": Your chats, One chat',
        'line up "3 Me\\nWho I am for the others": Account',
        'write "Everybody starts here": above Your chats',
      ].join("\n"),
    );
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
      'put "3 Ma": above "2 Chats"',
      'put "2 Chats": above Your chats',
      'rename "3 Ma": "3 My own"',
      'rename "3 Me": ""',
      'write "Never works": at Account.Danger Zon',
      'write "Never works": at',
      "set One chat: under Your chat",
      "move One chats to the right of Your chats",
    ].join("\n");
    const told = tellBoard(b.lies(), bad, () => "n9");
    expect(told.wrong.map((w) => w.line)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
    expect(told.wrong[3]).toEqual({
      line: 4,
      what: 'no page is called "One chats". Did you mean "One chat"?',
    });
    expect(told.wrong[9]?.what).toBe(
      'no sentence says "Everybody start here". Did you mean "Everybody starts here"?',
    );
    expect(told.wrong[14]?.what).toBe('no sentence says "3 Ma". Did you mean "3 Me"?');
    expect(told.wrong[15]?.what).toBe('"2 Chats\\nTalking together" cannot stand above itself');
    expect(told.wrong[16]?.what).toBe('no sentence says "3 Ma". Did you mean "3 Me"?');
    expect(told.wrong[17]?.what).toBe('write `rename "Old": "New"`');
    expect(told.wrong[18]?.what).toBe(
      'no box is called "Account.Danger Zon". Did you mean "Account.Danger Zone"?',
    );
    expect(told.wrong[19]?.what).toBe("missing which box it stands at");
    expect(told.wrong[20]?.what).toBe('no page is called "Your chat". Did you mean "Your chats"?');
    expect(told.wrong[21]?.what).toBe('no page is called "One chats". Did you mean "One chat"?');
  });
});

const DIRS = [
  "right of",
  "left of",
  "below",
  "above",
  "under",
  "beneath",
  "next to",
  "beside",
] as const;
type FinalRow = { readonly head: string; readonly pages: readonly string[] };
type MovedRow = {
  readonly movedHead: string;
  readonly targetHead: string;
  readonly above: boolean;
};

interface RandomBatch {
  readonly cmds: readonly string[];
  readonly finalRow: FinalRow | undefined;
  readonly movedRow: MovedRow | undefined;
  readonly namedPages: ReadonlySet<string>;
  readonly namedWords: ReadonlySet<string>;
}

function randomBatch(
  dice: Dice,
  trial: number,
  allNames: string[],
  seededHeads: readonly string[],
): RandomBatch {
  const cmds: string[] = [];
  const namedPages = new Set<string>();
  const namedWords = new Set<string>();
  if (dice.below(3) === 0) {
    const extra = `Fresh ${trial}`;
    allNames.push(extra);
    namedPages.add(extra);
    const sizeSpec = `${dice.pick([390, 1280])} x ${dice.pick([800, 844, 1500])}`;
    if (allNames.length >= 2 && dice.below(2) === 0) {
      const anchor = dice.pick(allNames.filter((n) => n !== extra));
      namedPages.add(anchor);
      cmds.push(`add ${extra}: screen, ${sizeSpec}, ${dice.pick(DIRS)} ${anchor}`);
    } else {
      cmds.push(`add ${extra}: screen, ${sizeSpec}`);
    }
  }
  const usedHeads = [...seededHeads];
  let finalRow: FinalRow | undefined;
  let movedRow: MovedRow | undefined;
  const steps = 1 + dice.below(4);
  for (let s = 0; s < steps; s++) {
    [finalRow, movedRow] = addRandomStep(
      dice,
      trial,
      s,
      allNames,
      usedHeads,
      cmds,
      namedPages,
      namedWords,
    );
  }
  return { cmds, finalRow, movedRow, namedPages, namedWords };
}

function markWord(namedWords: Set<string>, h: string): void {
  namedWords.add(h);
  namedWords.add(firstLine(h));
}

function addRandomLineUpStep(
  dice: Dice,
  trial: number,
  step: number,
  allNames: readonly string[],
  usedHeads: string[],
  cmds: string[],
  namedPages: Set<string>,
  namedWords: Set<string>,
): FinalRow | undefined {
  const pick = dice.shuffle(allNames).slice(0, 1 + dice.below(Math.min(4, allNames.length)));
  for (const p of pick) {
    namedPages.add(p);
  }
  if (dice.below(5) === 0) {
    cmds.push(`line up: ${pick.join(", ")}`);
    return undefined;
  }
  const reuse = usedHeads.length > 0 && dice.below(3) === 0;
  const full = reuse
    ? dice.pick(usedHeads)
    : dice.below(2) === 0
      ? `Row ${trial}_${step}\nDetail ${step}`
      : `Row ${trial}_${step}`;
  if (!reuse) {
    usedHeads.push(full);
  }
  markWord(namedWords, full);
  const ref = reuse && dice.below(2) === 0 ? firstLine(full) : full;
  cmds.push(`line up ${JSON.stringify(ref)}: ${pick.join(", ")}`);
  return reuse ? undefined : { head: full, pages: pick };
}

function addRandomHeadStep(
  kind: number,
  dice: Dice,
  trial: number,
  step: number,
  allNames: readonly string[],
  usedHeads: string[],
  cmds: string[],
  namedPages: Set<string>,
  namedWords: Set<string>,
): MovedRow | undefined {
  if (kind === 4 && usedHeads.length >= 2) {
    const [src, dst] = dice.shuffle(usedHeads) as [string, string];
    markWord(namedWords, src);
    markWord(namedWords, dst);
    const above = dice.below(2) === 0;
    const word = above ? "above" : dice.pick(["below", "under", "beneath"] as const);
    cmds.push(`put ${JSON.stringify(firstLine(src))}: ${word} ${JSON.stringify(firstLine(dst))}`);
    return { movedHead: src, targetHead: dst, above };
  }
  if (kind === 5 && usedHeads.length > 0) {
    const at = dice.below(usedHeads.length);
    const prev = usedHeads[at] as string;
    const next = `Renamed ${trial}_${step}`;
    usedHeads[at] = next;
    markWord(namedWords, prev);
    markWord(namedWords, next);
    cmds.push(`rename ${JSON.stringify(firstLine(prev))}: ${JSON.stringify(next)}`);
    return undefined;
  }
  if (usedHeads.length > 0) {
    const gone = usedHeads.pop() as string;
    markWord(namedWords, gone);
    cmds.push(`remove ${JSON.stringify(firstLine(gone))}`);
    return undefined;
  }
  const [a, t] = dice.shuffle(allNames) as [string, string];
  namedPages.add(a);
  namedPages.add(t);
  cmds.push(`set ${a}: ${dice.pick(DIRS)} ${t}`);
  return undefined;
}

function addRandomStep(
  dice: Dice,
  trial: number,
  step: number,
  allNames: readonly string[],
  usedHeads: string[],
  cmds: string[],
  namedPages: Set<string>,
  namedWords: Set<string>,
): readonly [FinalRow | undefined, MovedRow | undefined] {
  const kind = dice.below(7);
  if (kind <= 1) {
    return [
      addRandomLineUpStep(dice, trial, step, allNames, usedHeads, cmds, namedPages, namedWords),
      undefined,
    ];
  }
  if (kind === 2 && allNames.length >= 2) {
    const [a, t] = dice.shuffle(allNames) as [string, string];
    namedPages.add(a);
    namedPages.add(t);
    const line =
      dice.below(3) === 0
        ? `move ${a} ${dice.pick(["to the right of", "beside", "under", "above"] as const)} ${t}`
        : `${dice.pick(["put", "set", "move"] as const)} ${a}: ${dice.pick(DIRS)} ${t}`;
    cmds.push(line);
    return [undefined, undefined];
  }
  if (kind === 3) {
    const t = dice.pick(allNames);
    if (dice.below(3) === 0) {
      cmds.push(`write "BoxRemark ${trial}_${step}": at ${t}`);
    } else {
      const h = `Note ${trial}_${dice.below(3)}`;
      if (!usedHeads.includes(h)) {
        usedHeads.push(h);
      }
      markWord(namedWords, h);
      namedPages.add(t);
      cmds.push(`write "${h}": ${dice.pick(DIRS)} ${t}`);
    }
    return [undefined, undefined];
  }
  return [
    undefined,
    addRandomHeadStep(kind, dice, trial, step, allNames, usedHeads, cmds, namedPages, namedWords),
  ];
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

function expectedRowGaps(tree: Tree, pages: readonly string[]): readonly number[] {
  const arrows = arrowGapsOf(tree);
  const out: number[] = [];
  for (let i = 0; i + 1 < pages.length; i++) {
    out.push(pageGapX(pages[i] as string, pages[i + 1] as string, arrows));
  }
  return out;
}

function checkRowInsertOnBoard(b: Harness, dice: Dice): void {
  const rows = rowsOf(b.lies());
  const targetRow = rows.find(
    (r) =>
      r.pages.length >= 2 &&
      r.pages.length < b.copy.shown.boxes.length &&
      isSameArray(rowGaps(b.lies(), r.pages), expectedRowGaps(b.copy.shown, r.pages)),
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
  const at = dice.below(targetRow.pages.length);
  const side = dice.pick(["right of", "left of"] as const);
  const splitAt = side === "right of" ? at : at - 1;
  const splitPair =
    splitAt >= 0 &&
    splitAt + 1 < targetRow.pages.length &&
    isPair(targetRow.pages[splitAt] as string, targetRow.pages[splitAt + 1] as string);
  const maxShift = (outSpot?.wide ?? 1280) + BESIDE + (splitPair ? BESIDE - PAIR_GAP : 0);
  b.run(`put ${outside}: ${side} ${targetRow.pages[at]}`);
  assertApart(b.lies());
  const expected = [...targetRow.pages];
  expected.splice(side === "right of" ? at + 1 : at, 0, outside);
  expect(rowGaps(b.lies(), expected)).toEqual(expectedRowGaps(b.copy.shown, expected));
  for (const name of targetRow.pages) {
    const oldX = (before.get(name) ?? [0, 0])[0];
    const newX = (b.copy.places.get(name) ?? [0, 0])[0];
    expect(Math.abs(newX - oldX)).toBeLessThanOrEqual(maxShift);
  }
}

const isSameArray = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

function seedRandomRows(
  b: Harness,
  dice: Dice,
  trial: number,
  names: readonly string[],
): readonly string[] {
  if (dice.below(4) === 0) {
    return [];
  }
  const heads: string[] = [];
  const pool = dice.shuffle(names);
  let i = 0;
  let r = 0;
  while (i < pool.length && r < 3) {
    const take = Math.min(pool.length - i, 1 + dice.below(3));
    const slice = pool.slice(i, i + take);
    let headArg = "";
    if (dice.below(4) !== 0) {
      const full = dice.below(2) === 0 ? `Seed ${trial}_${r}\nSub ${r}` : `Seed ${trial}_${r}`;
      heads.push(full);
      headArg = ` ${JSON.stringify(full)}`;
    }
    b.run(`line up${headArg}: ${slice.join(", ")}`);
    if (dice.below(2) === 0 && slice[0] !== undefined) {
      b.run(`write "Remark ${trial}_${r}": ${dice.pick(DIRS)} ${dice.pick(slice)}`);
    }
    i += take;
    r++;
  }
  return heads;
}

function assertUnnamedRowsIntact(
  beforeSpots: ReturnType<typeof laySpots>,
  afterLies: Lies,
  namedPages: ReadonlySet<string>,
  namedWords: ReadonlySet<string>,
): void {
  const beforeClusters = clusterRows(beforeSpots);
  const afterSpots = laySpots(afterLies);
  const afterByKey = new Map(afterSpots.map((s) => [s.key, s]));
  const afterRows = rowsOf(afterLies);
  for (const c of beforeClusters) {
    const touched =
      c.pages.some((p) => namedPages.has(p.key)) ||
      c.notes.some(
        (n) =>
          n.note !== undefined &&
          (namedWords.has(n.note.says) || namedWords.has(firstLine(n.note.says))),
      );
    if (touched) {
      continue;
    }
    const pageNames = c.pages.map((p) => p.key);
    const expectedRow = c.head?.note
      ? { says: c.head.note.says, pages: pageNames }
      : { pages: pageNames };
    expect(afterRows).toContainEqual(expectedRow);
    const p0Before = c.pages[0];
    const p0After = p0Before ? afterByKey.get(p0Before.key) : undefined;
    if (!p0Before || !p0After) {
      continue;
    }
    const dy = p0After.y - p0Before.y;
    expect(p0After.x).toBe(p0Before.x);
    for (const m of [...c.pages, ...c.notes]) {
      const mAfter = afterByKey.get(m.key);
      expect([mAfter?.x, mAfter?.y]).toEqual([m.x, m.y + dy]);
    }
  }
}

describe("500 random boards", () => {
  it("keeps everything apart, reports new row order, and preserves untouched rows across 500 seeded boards", () => {
    const dice = new Dice(20261226);
    for (let trial = 0; trial < 500; trial++) {
      const baseCount = 2 + dice.below(5);
      const names: string[] = [];
      for (let k = 0; k < baseCount; k++) {
        const base = `Page ${k + 1}`;
        names.push(base);
        if (dice.below(2) === 0) {
          names.push(`${base} phone`);
        }
      }
      const specs = names.map(
        (n) =>
          `${n}: screen, ${n.endsWith("phone") ? 390 : dice.pick([390, 768, 1280])} x ${dice.pick([600, 844, 1100])}`,
      );
      const heights = Object.fromEntries(names.map((n) => [n, dice.pick([500, 800, 844, 1500])]));
      const b = makeBoard(specs.join("\n"), {}, heights);
      const seededHeads = seedRandomRows(b, dice, trial, names);
      const [beforeText, beforePlaces, beforeNotes, beforeSpots] = [
        writeText(b.copy.shown),
        new Map(b.copy.places),
        new Map(b.copy.notes),
        laySpots(b.lies()),
      ];
      const { cmds, finalRow, movedRow, namedPages, namedWords } = randomBatch(
        dice,
        trial,
        [...names],
        seededHeads,
      );
      if (cmds.length === 0) {
        continue;
      }
      const res = b.run(cmds.join("\n"));
      expect(res.wrong).toEqual([]);
      expect(res.treeWrong).toEqual([]);
      assertApart(b.lies());
      assertUnnamedRowsIntact(beforeSpots, b.lies(), namedPages, namedWords);
      if (finalRow) {
        expect(rowsOf(b.lies())).toContainEqual({ says: finalRow.head, pages: finalRow.pages });
        expect(rowGaps(b.lies(), finalRow.pages)).toEqual(
          expectedRowGaps(b.copy.shown, finalRow.pages),
        );
      }
      if (movedRow) {
        const heads = rowsOf(b.lies()).map((r) => r.says);
        const sAt = heads.indexOf(movedRow.movedHead);
        const dAt = heads.indexOf(movedRow.targetHead);
        if (sAt >= 0 && dAt >= 0) {
          expect(movedRow.above ? sAt < dAt : sAt > dAt).toBe(true);
        }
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

  it("executes try 4: move row by first-line heading, reorder multi-line row, and leave box remark", () => {
    const b = makeBoard(
      [
        screenLines([
          "Landing",
          "Landing phone",
          "Sign in",
          "Sign in phone",
          "Your chats",
          "Your chats phone",
          "One chat",
          "One chat phone",
          "Profile",
          "Profile phone",
          "Account phone",
          "Back end",
          "Message flow",
        ]),
        "Account: screen, 1280 x 800",
        "  Danger Zone: 400 wide",
        '    "Delete": button',
      ].join("\n"),
    );
    b.run(
      [
        'line up "1 Entry\\nFirst visit": Landing, Landing phone, Sign in, Sign in phone',
        'line up "2 Chats\\nTalking together": Your chats, Your chats phone, One chat, One chat phone',
        'line up "3 Me\\nWho I am for the others": Profile, Profile phone, Account, Account phone',
        'line up "4 Behind it\\nHow the server works": Back end, Message flow',
      ].join("\n"),
    );
    const res = b.run(TRIAL_4);
    expect(res.wrong).toEqual([]);
    expect(res.treeWrong).toEqual([]);
    expect(rowsOf(b.lies())).toEqual([
      {
        says: "1 Entry\nFirst visit",
        pages: ["Landing", "Landing phone", "Sign in", "Sign in phone"],
      },
      {
        says: "4 Behind it\nHow the server works",
        pages: ["Back end", "Message flow"],
      },
      {
        says: "2 Chats\nTalking together",
        pages: ["Your chats", "Your chats phone", "One chat", "One chat phone"],
      },
      {
        says: "3 Me\nWho I am for the others",
        pages: ["Account", "Account phone", "Profile", "Profile phone"],
      },
    ]);
    const remark = [...b.copy.notes.values()].find((n) => n.says === "Never works");
    expect(remark?.on).toBe("Account.Danger Zone");
    expect(remark?.asks).toBeUndefined();
    assertApart(b.lies());
  });

  it("executes try 5: two-line headings with \\n, desk-phone pairs, board sentence, and box remark", () => {
    const b = makeBoard(
      [
        screenLines([
          "Home",
          "Home phone",
          "Menu",
          "Menu phone",
          "Cart phone",
          "Receipt",
          "Receipt phone",
        ]),
        "Cart: screen, 1280 x 800",
        '  Promo: field "Promo code"',
        '  Pay: button "Pay now"',
      ].join("\n"),
    );
    const res = b.run(TRIAL_5);
    expect(res.wrong).toEqual([]);
    expect(res.treeWrong).toEqual([]);
    expect(rowsOf(b.lies())).toEqual([
      {
        says: "1 Browse\nPick dishes",
        pages: ["Home", "Home phone", "Menu", "Menu phone"],
      },
      {
        says: "2 Order\nPay and track",
        pages: ["Cart", "Cart phone", "Receipt", "Receipt phone"],
      },
    ]);
    expect(
      (b.copy.places.get("Home phone")?.[0] ?? 0) - ((b.copy.places.get("Home")?.[0] ?? 0) + 1280),
    ).toBe(60);
    const promoRemark = [...b.copy.notes.values()].find((n) => n.says === "Check expired codes");
    expect(promoRemark?.on).toBe("Cart.Promo");
    assertApart(b.lies());
  });

  it("executes try 6: add screen pair, extend row by first line, move row above, remove note, and add box remark", () => {
    const b = makeBoard(
      [
        screenLines([
          "Catalog",
          "Catalog phone",
          "Bag",
          "Bag phone",
          "Checkout phone",
          "Orders",
          "Orders phone",
        ]),
        "Checkout: screen, 1280 x 800",
        '  Apple Pay: button "Apple Pay"',
      ].join("\n"),
      { notes: [{ id: "old-n", says: "Old note\nDelete me", at: [0, -140] }] },
    );
    b.run(
      [
        'line up "1 Browse\\nCatalog and search": Catalog, Catalog phone',
        'line up "2 Buy\\nCheckout flow": Bag, Bag phone, Checkout, Checkout phone',
        'line up "3 After\\nOrders and help": Orders, Orders phone',
      ].join("\n"),
    );
    const res = b.run(TRIAL_6);
    expect(res.wrong).toEqual([]);
    expect(res.treeWrong).toEqual([]);
    expect(rowsOf(b.lies())).toEqual([
      { says: "1 Browse\nCatalog and search", pages: ["Catalog", "Catalog phone"] },
      {
        says: "3 After\nOrders and help",
        pages: ["Orders", "Orders phone", "Refund", "Refund phone"],
      },
      {
        says: "2 Buy\nCheckout flow",
        pages: ["Bag", "Bag phone", "Checkout", "Checkout phone"],
      },
    ]);
    expect([...b.copy.notes.values()].some((n) => n.says.startsWith("Old note"))).toBe(false);
    const payRemark = [...b.copy.notes.values()].find((n) => n.says === "Needs merchant key");
    expect(payRemark?.on).toBe("Checkout.Apple Pay");
    assertApart(b.lies());
  });

  it("draws bare, arrow, and connect lines and skips side tasks when a quoted mark name is refused", () => {
    const b = makeBoard(
      [
        "Plants: screen, 1280 x 800",
        '  Save: button "Save"',
        "Refund: screen, 1280 x 800",
        '  Back: button "Back"',
        "Help: screen, 1280 x 800",
      ].join("\n"),
    );
    b.run('line up "1 Main": Plants, Refund, Help');
    const res = b.run(
      [
        "Plants.Save -> Refund: opens the refund request",
        "arrow Refund.Back -> Help: asks",
        "connect Help -> Plants: home",
        'add "Mon–Fri 9:00–18:00": text, below Plants',
      ].join("\n"),
    );
    expect(res.wrong).toEqual([]);
    expect(res.treeWrong).toEqual([
      'line 4: words with . : , / or quotes need a name of their own, like Hint: text "Mon–Fri 9:00–18:00"',
    ]);
    expect(b.copy.shown.arrows).toEqual([
      { from: "Plants.Save", to: "Refund", does: "opens the refund request" },
      { from: "Refund.Back", to: "Help", does: "asks" },
      { from: "Help", to: "Plants", does: "home" },
    ]);
    const plantsX = b.copy.places.get("Plants")?.[0] ?? 0;
    const refundX = b.copy.places.get("Refund")?.[0] ?? 0;
    expect(refundX - (plantsX + 1280)).toBeGreaterThan(BESIDE);
  });
});

describe("a part that an agent takes out of a page", () => {
  const TEXT = `Home: screen, 390 x 844
  Bar: row
    More: button
  Side
    Chats: link
Shop: screen, 390 x 844
Card: 300 x 80
`;
  const places = { Home: [0, 0], Shop: [480, 0], Card: [0, 1100] } as const;
  const LINES = "move Home.Side: to the top level\nadd Home.Side: same as Side, last";
  it("lies below the other parts", () => {
    const notes = [{ id: "a", says: "Our pieces", at: [-240, 1100] as const }];
    const b = makeBoard(`${TEXT}Again: screen, 390 x 844\n  Card: same as Card\n`, {
      places: { ...places, Again: [960, 0] },
      notes,
    });
    const { wrong, treeWrong } = b.run(LINES);
    expect([wrong, treeWrong]).toEqual([[], []]);
    expect(b.copy.places.get("Side")).toEqual([0, 1290]);
    expect(writeText(b.copy.shown)).toContain("\n  Side: same as Side\n");
    expect(b.copy.notes.size).toBe(1);
  });
  it("lies where any other new page does, as long as there is no such row", () => {
    const b = makeBoard(TEXT, { places });
    const { wrong, treeWrong } = b.run(LINES);
    expect([wrong, treeWrong]).toEqual([[], []]);
    expect(b.copy.places.get("Side")).toBeDefined();
    assertApart(b.lies());
    expect(b.copy.notes.size).toBe(0);
  });
});
