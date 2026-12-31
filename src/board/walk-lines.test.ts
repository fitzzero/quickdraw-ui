// An agent writes a walk with one line for each step. Whatever such a line says comes back as the same line.
import { describe, expect, it, vi } from "vitest";
import { wrongSent } from "#board/check";
import { Copy } from "#board/copy";
import { asNotes } from "#board/fixture";
import { forAgent } from "#board/for-agent";
import { tellBoard } from "#board/lines";
import { pasted } from "#board/paste";
import { Dice } from "#board/robot";
import { Room } from "#board/room";
import type { Lies } from "#board/rows";
import { ALL, momentAt, type Step, stepsOf } from "#board/walk";
import { isAboutSteps, saysStep, writeSteps } from "#board/walk-lines";
import { WALK_PAGE } from "#board/walk-page";
import type { Note, Who } from "#board/wire";
import { change } from "#bones/lines";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";

vi.setConfig({ testTimeout: 60_000 });

const TEXT = `Home: screen, 390 x 844
  Bar: row, 64 high
    Save: button
    Cancel: button
  List: rest, scrolls
    Row: 60 high, only in filled, many
    Hint: text "Nothing here yet", only in empty
  Sure: 300 wide, over Home, middle
    Confirm: button
Done: screen, 390 x 844
  Head: same as Top
  Cancel: button
Server: row
  Door: service
  Database: database
Top: row, 390 wide
  Menu: button
Save -> Sure: opens
Confirm -> Done: opens, then waits
Home.Bar.Cancel -> Done
Door -> Database: writes it down
`;
const { tree: TREE } = readText(TEXT);
const AGENT: Who = { id: "agent", name: "Agent", isAgent: true };
const sizeOf: Lies["sizeOf"] = () => ({ wide: 390, high: 844 });
const counter = (): (() => string) => {
  let count = 0;
  return () => `n${(count += 1)}`;
};
const on = (tree: Tree, notes: readonly Note[] = []): Lies => ({
  ...{ tree, places: new Map(), notes: notes as Lies["notes"], sizeOf },
});
/** What stands beside the drawing after these notes, as a room keeps it. */
const after = (notes: readonly Note[], next: readonly Note[] = []): readonly Note[] =>
  [...new Map([...notes, ...next].map((note) => [note.id, note])).values()].filter(
    ({ says }) => says !== null,
  );

/** The walk after these lines, and what was wrong with them. */
function tell(lines: string, before: readonly Note[] = [], tree = TREE) {
  const told = tellBoard(on(tree, before), lines, counter());
  const drawn = change(tree, told.others);
  const notes = after(before, told.beside.notes);
  const wrong = [...told.wrong, ...drawn.wrong].map(({ line, what }) => `${line}: ${what}`);
  return { ...told, wrong, notes, tree: drawn.tree, steps: stepsOf(notes) };
}
const only = (lines: string, before?: readonly Note[], tree?: Tree) => {
  const { wrong, steps } = tell(lines, before, tree);
  expect(wrong).toEqual([]);
  return steps.map(({ id: _id, n: _n, ...step }) => step);
};
const FIVE = asNotes(
  ["One", "Two", "Three", "Four", "Five"].map((says, k) => ({ id: `s${k + 1}`, n: k + 1, says })),
);
/** The words of all steps after these lines on a walk with five. */
const order = (lines: string): string =>
  only(lines, FIVE)
    .map(({ says }) => says)
    .join(" ");
const why = (line: string, before = FIVE): string => {
  const { wrong, beside } = tell(line, before);
  expect(beside.notes ?? []).toEqual([]);
  return wrong.join("\n");
};

describe("a line for a step", () => {
  it("has words, what appears, and where to look", () => {
    expect(
      only(`step 1: "Ada presses Save.", show Sure, look at Home
step 2: "And then?", show Save -> Sure, Confirm, look at Bar, Door
step 3: "All of it.", look at everything
step 4: show Hint
step 5: "Nothing new."`),
    ).toEqual([
      { says: "Ada presses Save.", shows: ["Home.Sure"], looks: ["Home"] },
      {
        says: "And then?",
        shows: ["Home.Bar.Save -> Home.Sure", "Home.Sure.Confirm"],
        looks: ["Home.Bar", "Server.Door"],
      },
      { says: "All of it.", looks: [ALL] },
      { says: "", shows: ["Home.List.Hint"] },
      { says: "Nothing new." },
    ]);
  });
  it("can name a state, and what one sees in a part", () => {
    expect(only('step 1: "x", show List.empty, look at Done.Head.Menu, Home.List.filled')).toEqual([
      { says: "x", shows: ["Home.List.empty"], looks: ["Done.Head.Menu", "Home.List.filled"] },
    ]);
  });
  it("takes an arrow with what it does, also with a comma in that", () => {
    const shows = ["Home.Sure.Confirm -> Done"];
    expect(only('step 1: "x", show Confirm -> Done: opens, then waits, look at Done')).toEqual([
      { says: "x", shows, looks: ["Done"] },
    ]);
    expect(only('step 1: "x", show Confirm → Done: goes on')).toEqual([{ says: "x", shows }]);
    // Two boxes are called Cancel, but only one of them has this arrow.
    expect(only('step 1: "x", show Cancel -> Done')).toEqual([
      { says: "x", shows: ["Home.Bar.Cancel -> Done"] },
    ]);
  });
  it.each([
    ['Step 1: "x", Show Save, Look at Door'],
    ['add step: "x", show Save, look at Door'],
    ['create step 1: "x", shows Save, looks at Door'],
    ['step 1 "x", show: Save, look at Server > Door'],
    ['step 1: show "Save", look at "Door", "x"'],
    ["step 1: “x”, show Save, look at the Door".replace("the ", "")],
    ['- step 1: "x", show Save, look at Door'],
  ])("is understood as well: %s", (line) => {
    expect(only(line)).toEqual([{ says: "x", shows: ["Home.Bar.Save"], looks: ["Server.Door"] }]);
  });
  it("splits two names with an `and` between them, unless a box is called so", () => {
    expect(only('step 1: "x", look at Save and Door')[0]?.looks).toEqual([
      ...["Home.Bar.Save", "Server.Door"],
    ]);
    const { tree } = readText("Save and Door: screen\nSave: screen\nDoor: screen");
    expect(only('step 1: "x", look at Save and Door', [], tree)[0]?.looks).toEqual([
      "Save and Door",
    ]);
  });
  it("names a box that has just come, or has another name now", () => {
    const { steps, wrong } = tell(`step 1: "The log.", show Log, look at Gate
add Server.Log: files
rename Door: Gate
step 2: "By its old name.", look at Server.Door`);
    expect(wrong).toEqual([]);
    expect(steps).toMatchObject([
      { shows: ["Server.Log"], looks: ["Server.Gate"] },
      { looks: ["Server.Gate"] },
    ]);
  });
});

describe("what is wrong with a line", () => {
  it.each([
    ['step 6: "x", show Sav', /no box is called "Sav"\. Did you mean "Save"\?/],
    ['step 6: "x", look at Cancel', /"Cancel" fits 2 boxes/],
    ['step 6: "x", show Save -> Done', /no arrow goes from Save to Done.*`add Save -> Done`/],
    ['step 6: "x", show Sav -> Done', /no box is called "Sav"/],
    ['step 6: "x", 300 high', /no sizes, no places and no times/],
    ['step 6: "x", below Home', /no sizes, no places and no times/],
    ['step 6: "x", hide Save', /I don't know `hide Save`/],
    ["step 6: Ada writes", /words in quotes/],
    ['step 6: "x", show everything', /there from the beginning/],
    ["step 6:", /too little/],
    ["set step 6: look at Save", /no step 6: the walk has 5/],
    ["set step 2: after 5", /`move step 2: after 5`/],
    ["set step 2", /set step 3: look at Save/],
    ["move step 2", /move step 3: after 5/],
    ["move step 2: after 2", /itself/],
    ["move step 2: after 9", /no step 9/],
    ["remove step 9", /no step 9/],
    ['add step 2: "x"', /after 2/],
  ])("%s", (line, says) => {
    expect(why(line)).toMatch(says);
  });
  it("counts only for that line, and says which one", () => {
    const { wrong, steps } = tell(
      'step 1: "a"\nstep 2: "b", show Sav\nadd Bar.Go: button\nstep 3: "c"',
    );
    expect(wrong).toEqual([expect.stringMatching(/^2: /)]);
    expect(steps.map(({ says }) => says)).toEqual(["a", "c"]);
  });
  it("tells an agent that has read no walk how one begins", () => {
    expect(why("remove step 1", [])).toMatch(/nobody has written any yet/);
  });
});

describe("a walk that is there", () => {
  it("gets a step anew, or one more at the end", () => {
    expect(order('step 3: "x"')).toBe("One Two x Four Five");
    expect(order('step 6: "x"\nstep 7: "y"')).toBe("One Two Three Four Five x y");
    // Whoever counts wrong still means the end, and lines can come in any order.
    expect(order('step 9: "y"\nstep 8: "x"')).toBe("One Two Three Four Five x y");
  });
  it("changes only what a line names", () => {
    const steps = asNotes([{ id: "a", n: 1, says: "x", shows: ["Home.Sure"], looks: ["Home"] }]);
    expect(only("set step 1: look at Save", steps)).toEqual([
      { says: "x", shows: ["Home.Sure"], looks: ["Home.Bar.Save"] },
    ]);
    expect(only('set step 1: "y"', steps)).toEqual([
      { says: "y", shows: ["Home.Sure"], looks: ["Home"] },
    ]);
    expect(only('step 1: "y"', steps)).toEqual([{ says: "y" }]);
  });
  it.each([
    ['add step: "x", after 3', "One Two Three x Four Five"],
    ['add step after 3: "x"', "One Two Three x Four Five"],
    ['add step: "x", before step 1', "x One Two Three Four Five"],
    ['add step: "x", first', "x One Two Three Four Five"],
    ['add step: "x"', "One Two Three Four Five x"],
    ['add step: "x", after 3\nadd step: "y", after 3', "One Two Three x y Four Five"],
    ['add step: "x", before 3\nadd step: "y", before 3', "One Two x y Three Four Five"],
    ["move step 3: after 5", "One Two Four Five Three"],
    ["move step 3 before 1", "Three One Two Four Five"],
    ["move step 5: first", "Five One Two Three Four"],
    ["move step 1: to the end", "Two Three Four Five One"],
    ["remove step 3", "One Two Four Five"],
    // A number means the same step in all lines.
    ["remove step 2\nremove step 3\nremove step 4", "One Five"],
    ['remove step 3\nset step 4: "x"', "One Two x Five"],
    ['remove step 3\nadd step: "x", after 3', "One Two x Four Five"],
    ['remove step 3\nstep 3: "x"', "One Two x Four Five"],
    ['step 6: "x"\nmove step 6: after 1', "One x Two Three Four Five"],
  ])("%s", (lines, says) => {
    expect(order(lines)).toBe(says);
  });
  it("only stores the steps that are other ones now", () => {
    const { beside } = tell('add step: "x", after 3', FIVE);
    expect(beside.notes).toEqual([{ id: "n1", says: "x", step: { n: 3.5 } }]);
    expect(tell("remove step 3", FIVE).beside.notes).toEqual([{ id: "s3", says: null }]);
    expect(tell('step 3: "Three"', FIVE).beside.notes ?? []).toEqual([]);
  });
  it("still has room after a hundred steps in one place", () => {
    let notes = FIVE;
    const newId = counter();
    for (let k = 0; k < 100; k++) {
      const { beside } = tellBoard(on(TREE, notes), `add step: "${k}", after 1`, newId);
      notes = after(notes, beside.notes);
    }
    const says = stepsOf(notes).map((step) => step.says);
    expect(says).toEqual([
      ...["One", ...Array.from({ length: 100 }, (_, k) => `${99 - k}`)],
      ...["Two", "Three", "Four", "Five"],
    ]);
  });
  it("says what it has done by the numbers that the steps have now", () => {
    const { did } = tell('move step 1: last\nadd step: "x", after 2\nremove step 3', FIVE);
    expect(did).toEqual(["step 1 is step 5 now", "step 2 is new", "step 3 is gone"]);
  });
  it("leaves a sentence alone, and all lines about the board", () => {
    const words: Note = { id: "w", says: "Everyone starts here", at: [0, -200] };
    const { notes, wrong } = tell(
      'write "Mind the gap": at Save\nstep 1: "x"\nrename "Everyone starts here": "Hello"',
      [words],
    );
    expect(wrong).toEqual([]);
    expect(notes.map(({ says }) => says).sort()).toEqual(["Hello", "Mind the gap", "x"]);
  });
});

describe("a box called Step 1", () => {
  const { tree } = readText(
    "Setup: screen\n  Step 1: 200 high\n  Step 2: 200 high\nstep 3: screen",
  );
  const boxes = new Set(["Step 1", "Step 2", "step 3"]);
  it.each([
    ["set Step 1: 300 high", false],
    ['set Step 1: "New words"', false],
    ["set Step 1: look at Setup", true],
    ["set step 1: look at Setup", true],
    ["remove Step 1", false],
    ["remove step 1", true],
    ["remove step 3", false],
    ["move Step 1: after Step 2", false],
    ["add Step 3: 200 high, after Step 2", false],
    ['add Step 3: "Pay", button, after Step 2', false],
    ["move Step 1: after 2", true],
    ["move Step 5: after Step 6", true],
    ["move step 1: last", true],
    ["rename Step 1: Begin", false],
    ["add Step 4: screen, 390 x 844", false],
    ['add Step 4: text "Choose"', false],
    ['add Step 4: "Choose", 300 wide', false],
    ["add Step 4", false],
    ['add Step 1 title: text "x"', false],
    ["add Step 1.Save: button", false],
    ['Step 1: text "Choose"', false],
    ["Step 1 -> Step 2: next", false],
    ["add Step 1 -> Step 2", false],
    ["Stepper: button", false],
    ['step 1: "x"', true],
    ["step 1:", true],
  ])("%s", (line, is) => {
    expect(isAboutSteps(line, (name) => boxes.has(name))).toBe(is);
  });
  it("is still drawn, changed and named in a step", () => {
    const {
      wrong,
      tree: next,
      steps,
    } = tell(
      `set Step 1: 300 high
add Step 9: screen, 390 x 844
  Save: button
set Step 9: 400 wide
step 1: "Here.", show Step 2, look at Step 1`,
      [],
      tree,
    );
    expect(wrong).toEqual([]);
    expect(next.boxes.at(-1)).toMatchObject({ name: "Step 9", wide: 400 });
    expect(steps).toMatchObject([{ shows: ["Setup.Step 2"], looks: ["Setup.Step 1"] }]);
  });
});

describe("there and back", () => {
  const NAMES = ["Save", "Show more", "Look at me", "Checkout → Paid", "„Hi“", "→", "Ben's"];
  const MORE = ["everything", "Save and Show more", "step 1", "first", "after", "A > B", "“x”"];
  const WORDS = [
    'Say "hi", then go: now',
    "a -> b",
    "One\nTwo",
    "“Curly”, 'too'",
    "\\",
    "x, show y",
  ];

  it("says each step just as it was, whatever its boxes are called", () => {
    const all = [...NAMES, ...MORE];
    for (let seed = 1; seed <= 400; seed++) {
      const dice = new Dice(seed);
      const some = (from: readonly string[]): string[] => [
        ...new Set(Array.from({ length: dice.below(4) }, () => dice.pick(from))),
      ];
      const inside = (): { name: string; onlyIn?: string }[] =>
        some(all).map((name) => ({ name, ...(dice.next() < 0.2 && { onlyIn: "empty" }) }));
      const boxes = ["Home", ...some(all)].map((name) => ({ name, inside: inside() }));
      const paths = boxes.flatMap(({ name, inside: own }) => [
        name,
        ...own.map((one) => `${name}.${one.name}`),
      ]);
      const arrows = [1, 2, 3].map(() => ({
        ...{ from: dice.pick(paths), to: dice.pick(paths) },
        does: dice.pick(["", "opens", "a, b"]),
      }));
      const tree: Tree = {
        boxes,
        arrows: arrows.filter(
          ({ from, to }, k) => arrows.findIndex((one) => one.from === from && one.to === to) === k,
        ),
      };
      const states = boxes.flatMap(({ name, inside: own }) =>
        own.some(({ onlyIn }) => onlyIn) ? [`${name}.empty`] : [],
      );
      const shown = [...paths, ...states, ...tree.arrows.map(({ from, to }) => `${from} -> ${to}`)];
      const steps = Array.from({ length: 4 }, (_, k): Step => {
        const [shows, looks] = [some(shown), some([...paths, ...states])];
        return {
          ...{ id: `n${k + 1}`, n: k + 1, says: dice.pick(WORDS) },
          ...(shows.length > 0 && { shows }),
          ...(looks.length > 0 ? { looks } : dice.next() < 0.3 && { looks: [ALL] }),
        };
      });
      const text = writeSteps(tree, steps);
      const told = tellBoard(on(tree), text, counter());
      expect(told.wrong, `${seed}: ${text}`).toEqual([]);
      expect(stepsOf(told.beside.notes ?? []), `${seed}: ${text}`).toEqual(steps);
    }
  });
  it("leaves out what isn't on the board any more", () => {
    const steps = [
      { id: "a", n: 1, says: "x", shows: ["Home.Gone", "Home.Sure"], looks: ["Gone"] },
    ];
    expect(writeSteps(TREE, steps)).toBe('step 1: "x", show Sure\n');
  });
});

describe("a step that an agent has written", () => {
  /** A room, a person at it, and what an agent sends. */
  function table() {
    const room = new Room({ n: 0, text: TEXT, beside: {} }, () => 0);
    const ada = new Copy("ada", room.start());
    let count = 0;
    const lines = (text: string, at = room.n): void => {
      const lies = { tree: room.tree, places: room.places, notes: room.notes, sizeOf };
      const { beside, others, wrong } = tellBoard(lies, text, () => `id${(count += 1)}`);
      expect(wrong).toEqual([]);
      const changes = change(room.tree, others).did.map(({ done }) => done);
      const sent = { id: `a${(count += 1)}`, page: "agent", at, changes, beside };
      const { stroke, wrong: refused } = room.take(JSON.parse(JSON.stringify(sent)), AGENT);
      expect(refused).toEqual([]);
      if (stroke) {
        ada.hear(stroke);
      }
    };
    const both = (): void => {
      for (let sent = ada.next(); sent; sent = ada.next()) {
        const { stroke, wrong } = room.take(JSON.parse(JSON.stringify(sent)), {
          ...{ id: "ada", name: "Ada" },
        });
        if (stroke) {
          ada.hear(stroke);
        }
        ada.ack(sent.id, { ...(stroke && { n: stroke.n }), wrong });
      }
      expect(stepsOf(ada.notes.values())).toEqual(stepsOf(room.notes.values()));
    };
    const walk = (): string => writeSteps(room.tree, stepsOf(room.notes.values()));
    return { room, ada, lines, both, walk };
  }
  it("follows its box through a new name, an undo and a restart", () => {
    const { room, ada, lines, both, walk } = table();
    lines('step 1: "At the door.", show Door -> Database, look at Door');
    lines('rename Door: Gate\nset step 1: "At the gate."');
    both();
    expect(walk()).toBe('step 1: "At the gate.", show Gate -> Database, look at Gate\n');
    ada.make([{ do: "rename", box: "Server.Gate", name: "Entry" }]);
    both();
    expect(walk()).toBe('step 1: "At the gate.", show Entry -> Database, look at Entry\n');
    ada.undo();
    both();
    expect(walk()).toBe('step 1: "At the gate.", show Gate -> Database, look at Gate\n');
    const again = new Room(JSON.parse(JSON.stringify(room.start())), () => 0);
    expect(writeSteps(again.tree, stepsOf(again.notes.values()))).toBe(walk());
  });
  it("means the same box when somebody renames it in the same moment", () => {
    const { ada, lines, both, walk } = table();
    ada.make([{ do: "rename", box: "Server.Door", name: "Gate" }]);
    lines('step 1: "At the door.", look at Door');
    both();
    expect(walk()).toBe('step 1: "At the door.", look at Gate\n');
  });
  it("is one that a walk shows", () => {
    const { room, lines } = table();
    lines(
      'step 1: "All.", look at everything\nstep 2: "Sure?", show Sure\nstep 3: "In.", show Database, look at Door',
    );
    const steps = stepsOf(room.notes.values());
    expect([0, 1, 2].map((k) => momentAt(room.tree, steps, k)).map(({ marks }) => marks)).toEqual([
      ...[undefined, undefined, "Server.Door"],
    ]);
    expect([...momentAt(room.tree, steps, 0).later]).toContain("Server.Database");
  });
});

describe("what an agent reads", () => {
  it("shows only lines that work, in the page about walks", () => {
    const { tree } = readText(
      "Home: screen\n  Toolbar: row\n    Save: button\n  Confirm: button\nSave -> Confirm",
    );
    const [example = ""] = /^step 1: .+$/m.exec(WALK_PAGE) ?? [];
    expect(only(example, [], tree)).toEqual([
      { says: "What you say there", shows: ["Home.Toolbar.Save"], looks: ["Home.Toolbar"] },
    ]);
    const own = WALK_PAGE.split("\n")
      .flatMap(
        (line) =>
          line.match(/(?:(?:set|add|remove|move) )?step(?: \d)?(?:: \S+(?: \S+)*)?(?= {2}|$)/g) ??
          [],
      )
      .filter((line) => /^(?:set|remove|move|add) /.test(line));
    expect(own).toHaveLength(4);
    for (const line of own) {
      expect(tell(line.replace("...", '"x"'), FIVE, tree).wrong, line).toEqual([]);
    }
  });
  it("ends with the walk that is there, and without one says nothing of it", () => {
    const plain = forAgent(on(TREE));
    expect(plain).toContain(WALK_PAGE);
    expect(plain).not.toContain("The walk through it");
    const steps = tell('step 1: "Ada saves.", show Save -> Sure, look at Bar').notes;
    const text = forAgent(on(TREE, steps));
    expect(text).toBe(
      `${plain}\nThe walk through it:\n\nstep 1: "Ada saves.", show Save -> Sure, look at Bar\n`,
    );
  });
});

it("never breaks, whatever is in such lines, and a room takes what comes of them", () => {
  const texts = [
    WALK_PAGE,
    writeSteps(TREE, stepsOf(FIVE)),
    WALK_PAGE.replaceAll("...", '"x", show Save'),
  ];
  for (let seed = 1; seed <= 1500; seed++) {
    const dice = new Dice(seed);
    const lines = dice.pick(texts).split("\n");
    for (let k = 0; k < 8; k++) {
      const [at, line] = [dice.below(lines.length), dice.pick(lines)];
      const cut = dice.below(line.length + 1);
      lines[at] = dice.pick([
        line,
        line.slice(cut),
        line.slice(0, cut),
        `${line.slice(0, cut)}${dice.pick([...'"“`:.,>1 \\'])}${line.slice(cut)}`,
        `${dice.pick(["add", "set", "move", "remove", "rename"])} step ${dice.below(9)}${line.slice(cut)}`,
        `step ${dice.below(9)}: ${dice.pick(['"x"', "show Door", "look at everything"])}`,
      ]);
    }
    const text = lines.join("\n");
    const { beside } = tellBoard(on(TREE, FIVE), text, counter());
    const sent = { ...{ id: "a", page: "p", at: 0, changes: [] }, beside };
    expect(wrongSent(sent), `${seed}: ${text}`).toBeUndefined();
    const steps = stepsOf(after(FIVE, beside.notes));
    expect(new Set(steps.map(({ n }) => n)).size, `${seed}: ${text}`).toBe(steps.length);
  }
});

describe("somebody pastes an answer", () => {
  const paste = (text: string, notes: readonly Note[] = []) => {
    const made = pasted(on(TREE, notes), text, { at: [-9000, 0] }, counter());
    const steps = "changes" in made ? stepsOf(after(notes, made.beside.notes)) : [];
    return { ...made, said: steps.map(({ says }) => says) };
  };
  it("with steps alone, or below its boxes, and with words around them", () => {
    expect(
      paste('Here is the walk.\n\nstep 1: "Ada saves."\nstep 2: "Done.", look at Done'),
    ).toMatchObject({
      ...{ changes: [], said: ["Ada saves.", "Done."] },
    });
    const both = paste(
      '```\nadd Server.Log: files\nadd Page: screen, 390 x 844\n  Go: button\nstep 1: "It is kept.", show Log\n```',
    );
    expect(both).toMatchObject({ said: ["It is kept."], changes: [{ do: "add" }, { do: "add" }] });
  });
  it("and selects no step, because one can't see it", () => {
    expect(paste('step 1: "Ada saves."')).not.toHaveProperty("picks");
  });
  it("and boxes with steps are still lines for this board", () => {
    const made = paste('Log: files, 190 wide\nstep 1: "It is kept.", look at Log');
    expect(made).not.toHaveProperty("says");
    expect(made).toMatchObject({ said: ["It is kept."] });
  });
  it("in the order of its lines, also when one of them names a box that only comes later", () => {
    const text = `add step: "A", after 1, show Late.In
add step: "B", after 1
add Late.In: 100 high
add Late: screen`;
    expect(paste(text, FIVE).said).toEqual(["One", "A", "B", "Two", "Three", "Four", "Five"]);
  });
  it("and nothing comes of it when one line is wrong", () => {
    expect(paste('step 1: "a"\nstep 2: "b", show Sav')).toMatchObject({
      says: expect.stringMatching(/line 2.*Did you mean "Save"/),
    });
  });
  it("and what only sounds like it stays a sentence, or a drawing", () => {
    expect(paste("Step 1: open the page").said).toEqual([]);
    expect(paste("Step 1: open the page")).toMatchObject({
      beside: { notes: [{ says: "Step 1: open the page" }] },
    });
    expect(paste("remove step 3")).toMatchObject({
      beside: { notes: [{ says: "remove step 3" }] },
    });
    expect(paste("remove step 3", FIVE).said).toEqual(["One", "Two", "Four", "Five"]);
    const drawn = paste("Step 1: screen, 390 x 844\n  Next: button\nStep 2: screen, 390 x 844");
    expect(drawn).toMatchObject({ changes: [{ do: "add" }, { do: "add" }] });
    expect(saysStep('Step 1: "Save" is what one presses.')).toBe(false);
  });
});
