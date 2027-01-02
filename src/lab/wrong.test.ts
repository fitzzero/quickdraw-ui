// What is wrong with a field that is a part of its own: it's said beside each place of that part, so each of them has it by itself.
import { expect, it } from "vitest";
import { looksOn } from "#board/library";
import { anyTree } from "#board/drawings";
import { Dice } from "#board/robot";
import { statesNow } from "#board/states";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";
import { readText } from "#bones/text";
import { type Box, entries, isMistake, isPart, type Tree } from "#bones/tree";
import { bringChoices } from "#draw/choice";
import type { Filled } from "#draw/fill";
import { handsOf, newPart, take } from "#engine/given";
import { prepare } from "#engine/page";
import { aloneFor, looksFor } from "#lab/alone";
import { filledFor } from "#lab/filled";
import { statesAsText } from "#lab/index";
import type { Look } from "#lab/looks";
import { appOf, type Piece } from "#lab/pieces";
import { bones } from "#skin/bones";
import { withoutNames } from "#skin/skin";
import { Trial } from "#twin/trial";
import { write } from "#twin/write";

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
/** What each look of a part or a page is called, and the words that one sees in it. */
function looksIn(app: Tree, name: string): Readonly<Record<string, string>> {
  const all = appOf({ app });
  const piece = all.called(name);
  if (!piece) {
    throw new Error(`There is no ${name}`);
  }
  const alone = aloneFor(piece, "desk");
  return Object.fromEntries(
    looksFor(all, piece, alone).map((look) => {
      const { body } = write(filledFor(alone, look, { fields: "empty" }), withoutNames(bones));
      const seen = body.replaceAll(/<(\w+)[^>]* hidden[^>]*>[^<]*(<\/\1>)?/g, "");
      return [look.says, [...new Set(seen.match(/(?<=>)[^<>]+/g))].join(", ")];
    }),
  );
}

const FORM = `Join: screen
  Email: field
  Email mistake: text "That's no address", for Email, only in wrong
  Post: same as Mail
  Post mistake: text "No post gets there", for Post, only in wrong
  Form: same as Form
Form
  Reply: same as Mail
  Reply mistake: text "Nobody can answer that", for Reply, only in wrong
Mail: field, takes email
`;
it("says what is wrong with each field of a page, also with one that is a part", () => {
  const tree = read(FORM);
  const reply = "Nobody can answer that";
  expect(looksIn(tree, "Join")).toEqual({
    "": "",
    wrong: `That's no address, No post gets there, ${reply}`,
  });
  expect(looksIn(tree, "Form")).toEqual({ "": "", wrong: reply });
  // The part itself knows nothing of that.
  expect(looksIn(tree, "Mail")).toEqual({ "": "" });
  expect(looksOn(tree, "Form").map(({ says }) => says)).toEqual(["", "wrong"]);
});

it("has that look also when no other field of the page can be wrong", () => {
  const tree = read(`Join: screen
  Post: same as Mail
  Post mistake: text "No post gets there", for Post, only in wrong
Mail: field, takes email
`);
  expect(looksIn(tree, "Join")).toEqual({ "": "", wrong: "No post gets there" });
  const texts = statesAsText({ app: tree }, "Join");
  expect(texts.map(({ says }) => says)).toEqual(["asks for", "as usual", "wrong"]);
  const line = '  Post mistake: text "No post gets there", for Join.Post';
  expect(
    texts
      .filter(({ says }) => says !== "asks for")
      .map(({ text }) => text.split("\n").includes(line)),
  ).toEqual([false, true]);
});

it("has that look when the repeated field has the same name as its part", () => {
  const tree = read(`Join: screen
  Mail label: text "E-mail", for Mail
  Mail: same as Mail
  Mail mistake: text "No post gets there", for Mail, only in wrong
Mail: field, takes email
`);
  expect(looksIn(tree, "Join")).toEqual({ "": "E-mail", wrong: "E-mail, No post gets there" });
  expect(looksIn(tree, "Mail")).toEqual({ "": "" });
});

it("has it on both pages when one of them shows a field of the other one", () => {
  const tree = read(`Home: screen
  Mail: field, takes email
  Mail mistake: text "No such address", for Mail, only in wrong
Other: screen
  Post: same as Home.Mail
  Post mistake: text "No post gets there", for Post, only in wrong
`);
  expect(looksIn(tree, "Home")).toEqual({ "": "", wrong: "No such address" });
  expect(looksIn(tree, "Other")).toEqual({ "": "", wrong: "No post gets there" });
  expect(looksIn(tree, "Home.Mail")).toEqual({ "": "" });
});

it("keeps switches with states of their own out of wrong in the usual look", () => {
  const tree = read(`Page: screen
  Direct: switch "Direct"
    Direct label: text "Direct label"
    Direct wait: text "Direct saving", only in loading
    Direct slow: text "Direct slow", only in loading, only in slow
  Direct mistake: text "Direct is wrong", for Direct, only in wrong
  Shared: same as Toggle
  Shared mistake: text "Shared is wrong", for Shared, only in wrong
Toggle: switch "Toggle"
  Toggle label: text "Toggle label"
  Toggle wait: text "Toggle saving", only in loading
  Toggle slow: text "Toggle slow", only in loading, only in slow
`);
  const looks = looksIn(tree, "Page");
  expect(looks[""]).not.toContain("Direct is wrong");
  expect(looks[""]).not.toContain("Shared is wrong");
  expect(looks.loading).toContain("Direct saving");
  expect(looks.loading).toContain("Toggle saving");
  expect(looks["loading, slow"]).toContain("Direct slow");
  expect(looks["loading, slow"]).toContain("Toggle slow");
  expect(looks.wrong).toContain("Direct is wrong");
  expect(looks.wrong).toContain("Shared is wrong");
  const usual = statesAsText({ app: tree }, "Page").find(({ says }) => says === "as usual")?.text;
  expect(usual).toBeDefined();
  expect(usual).not.toContain("Direct is wrong");
  expect(usual).not.toContain("Shared is wrong");
});

const PARTS = `Mail: field, takes email
Size: choice "S", "M", row
Loud: slider
Agree: switch
Busy: switch
  Label: text "Busy"
  Wait: text "Saving", only in loading
  Slow: text "Still saving", only in loading, only in slow
Waiter: switch
  Wait: text "Saving", only in loading
  Slow: text "Still saving", only in loading, only in slow
`;
/** Any drawing with six more fields, each with what is wrong with it. They repeat a part, or they are the same field themselves. */
function twinsOf(seed: number): readonly [parts: Tree, fields: Tree] {
  const dice = new Dice(seed);
  const { boxes, arrows } = anyTree(dice, seed);
  const parts = read(PARTS).boxes;
  const start: Box = { name: "Start", kind: "screen" };
  const bare: Tree = { boxes: [start, ...boxes, ...parts], arrows };
  const own = new Set(parts.map(({ name }) => name));
  const places = entries(bare).filter(({ path, box, parent }) => {
    const top = entryAt(bare, path.split(".", 1)[0] ?? "")?.box;
    const isAgain = box.same !== undefined || parent?.box.same !== undefined;
    return !isAgain && !isPart(top?.kind) && !own.has(top?.name ?? "");
  });
  const added = Array.from({ length: 6 }, (_, k) => {
    return { name: `Twin ${k}`, into: dice.pick(places).path, part: dice.pick(parts) };
  });
  const withAll = (boxOf: (name: string, part: Box) => Box): Tree =>
    added.reduce((tree, { name, into, part }) => {
      const mistake: Box = {
        ...{ name: `${name} mistake`, kind: "text", words: `${name} is wrong` },
        ...{ for: `${into}.${name}`, onlyIn: "wrong" },
      };
      return change(tree, [
        { do: "add", into, box: boxOf(name, part) },
        { do: "add", into, box: mistake },
      ]).tree;
    }, bare);
  return [
    withAll((name, { name: same }) => ({ name, same })),
    withAll((name, part) => ({ ...part, name })),
  ];
}
/** Which fields are wrong on a page, and what one reads about that. */
function wrongOn({ drawing, screen, values }: Filled): readonly string[] {
  const part = newPart(prepare(drawing, screen, bones));
  take(part, values);
  const { list, given, isThere, words } = part;
  return list.cells.flatMap(({ at, box }) => {
    const isWrong = isThere[at] && handsOf(given[at]).wrong !== undefined;
    const isSaid = isThere[at] && isMistake(box);
    return [...(isWrong ? [`${at} is wrong`] : []), ...(isSaid ? [`${at}: ${words[at]}`] : [])];
  });
}
it("shows the same for a field that is a part as for the same field without one, in any drawing", () => {
  bringChoices();
  const count = { pieces: 0, looks: 0, wrong: 0, presses: 0 };
  for (let seed = 1; seed <= 60; seed++) {
    const twins = twinsOf(seed).map((app) => ({ app: appOf({ app }) }));
    const keys = twins.map(({ app }) => app.pieces.map(({ key }) => key));
    expect(keys[0], `${seed}`).toEqual(keys[1]);
    for (const [k, key] of (keys[0] ?? []).entries()) {
      const both = twins.map(({ app }) => {
        const piece = app.pieces[k] as Piece;
        const alone = aloneFor(piece, "desk");
        return { alone, looks: looksFor(app, piece, alone) };
      });
      const [one, two] = both.map(({ looks }) => looks.map(({ says, open }) => [says, ...open]));
      expect(one, `${seed}: ${key}`).toEqual(two);
      count.pieces += 1;
      for (const at of (one ?? []).keys()) {
        const where = `${seed}: ${key}, ${one?.[at]?.join(", ")}`;
        const shown = both.map(({ alone, looks }) => {
          const look = looks[at] as Look;
          const { tree, name } = alone;
          const trial = new Trial({
            ...{ tree, page: name, open: look.open },
            stateOf: (path) => statesNow(tree, look.states, path),
            ...{ onChange: () => undefined, onSay: () => undefined },
          });
          return { trial, inLab: wrongOn(filledFor(alone, look, { fields: "empty" })) };
        });
        const [first, second] = shown.map(({ inLab, trial }) => [inLab, wrongOn(trial.filled())]);
        expect(first, where).toEqual(second);
        if (at === 0) {
          expect(first?.[0], where).toEqual([]);
        }
        count.looks += 1;
        count.wrong += Math.min(1, first?.[0]?.length ?? 0);
        count.presses += pressAll(
          shown.map(({ trial }) => trial),
          where,
        );
      }
    }
  }
  // Without these, nothing at all would be the same as nothing.
  expect(count.pieces).toBeGreaterThan(300);
  expect(count.looks).toBeGreaterThan(500);
  expect(count.wrong).toBeGreaterThan(80);
  expect(count.presses).toBeGreaterThan(400);
});
/** Chooses "wrong" and any own states of the same field wherever one can, and says how often. */
function pressAll(trials: readonly Trial[], where: string): number {
  const looksNow = (trial: Trial): readonly unknown[] =>
    trial.looks.map(({ name, all }) => [name, ...all.map(({ says, isOn }) => [says, isOn])]);
  const [first, second] = trials as readonly [Trial, Trial];
  const wrongNames = new Set(
    first.looks.flatMap(({ name, all }) =>
      all.some(({ says }) => says === "wrong") ? [name] : [],
    ),
  );
  const wrong = first.looks.flatMap(({ all }, k) =>
    all.flatMap(({ says }, n) => (says === "wrong" ? [[k, n] as const] : [])),
  );
  const own = first.looks.flatMap(({ name, all }, k) =>
    wrongNames.has(name)
      ? all.flatMap(({ says }, n) => (says === "wrong" ? [] : [[k, n] as const]))
      : [],
  );
  const all = [...wrong, ...own];
  for (const [k, n] of all) {
    for (const trial of trials) {
      trial.looks[k]?.all[n]?.choose();
    }
    expect(looksNow(first), where).toEqual(looksNow(second));
    expect(wrongOn(first.filled()), where).toEqual(wrongOn(second.filled()));
  }
  return all.length;
}
