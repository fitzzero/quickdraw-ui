// The changes: do they go there and back, and does the marking know right from wrong?
import { load } from "../calls";
import { after, type Change, changes } from "../change";
import { dissolve, isDone, kept, renameBack, type Said } from "../compare";
import { formOf, type FormName } from "../forms";
import { apply } from "../ops";
import * as ours from "../ours";
import { fit, pickThree } from "../pick";
import { type Drawing, equal, spots } from "../tree";
import { type Found, WHOLE } from "./shared";

const tell = (facts: Parameters<typeof ours.facts>[0]): string =>
  ours.facts(facts, (path) => path).join(", ");

/** What is wrong with a change on the tree, in the wordings, and as small changes. */
function onTree(drawing: Drawing, { there, back }: Change): string[] {
  const now = after(drawing, there);
  const to = apply(drawing, there.lines(tell).join("\n"), ours.readFact);
  const from = apply(now, back.lines(tell).join("\n"), ours.readFact);
  const small = to.wrong.length === 0 && equal(to.drawing, now);
  const undone = from.wrong.length === 0 && equal(from.drawing, drawing);
  return [
    ...(equal(now, drawing) ? ["changes nothing"] : []),
    ...(equal(after(now, back), drawing) ? [] : ["isn't undone by its opposite"]),
    ...(small ? [] : ["differs as a small change"]),
    ...(undone ? [] : ["isn't undone by small changes"]),
    ...Object.entries(WHOLE).flatMap(([form, { read, write }]) =>
      equal(read(write(now)), now) ? [] : [`comes back from ${form} as another drawing`],
    ),
  ];
}

/**
 * Whether a change only names a case that a neighbor has, in a box that is always there. With
 * any other one, readers look for the case elsewhere, or let the box around show in it as well.
 */
function asPeopleSay(drawing: Drawing, { kind, there, touched: [name] }: Change): string[] {
  const all = spots(after(drawing, there));
  const spot = all.find(({ box }) => box.name === name);
  if (kind !== "state" || !spot) {
    return [];
  }
  const isShared = spot.list.some((one) => one !== spot.box && one.state === spot.box.state);
  const around = all.filter(({ path }) => spot.path.startsWith(`${path}.`));
  return isShared && around.every(({ box }) => box.state === undefined)
    ? []
    : ["names a case that no neighbor has"];
}

const ANSWERED: readonly FormName[] = ["today", "marks", "blocks", "typed", "html"];

/** Whether the marking takes the key for right, and the old text and an empty one for wrong. */
function asMarked(drawing: Drawing, change: Change): string[] {
  const { renamed, around, touched, there } = change;
  return ANSWERED.flatMap((name) => {
    const { write, read, makes } = formOf(name);
    if (!read || !makes(change, drawing)) {
      return [];
    }
    const text = write(after(drawing, there));
    const [start, key, empty] = [read(write(drawing)), read(text), read("")];
    const named = renamed ? renameBack(key, ...renamed) : key;
    const back = around === undefined ? named : dissolve(named, around);
    const done = (now: Said): boolean => isDone(key, start, now, touched);
    const rest = (now: Said): number => {
      const { same, of } = kept(start, back, now, new Set(touched));
      return same / of;
    };
    return [
      ...(done(key) ? [] : [`isn't done in ${name}, though the text is the key`]),
      ...(done(start) ? [`counts as done in ${name}, though nothing changed`] : []),
      ...(done(empty) ? [`counts as done in ${name}, though the text is empty`] : []),
      ...(rest(back) === 1 && rest(start) === 1 ? [] : [`spoils something else in ${name}`]),
      ...(rest(empty) === 0 ? [] : [`leaves something in ${name}, though the text is empty`]),
    ];
  });
}

export function everyChange(): Found {
  let count = 0;
  const all = [...load()].flatMap(([name, drawing]) =>
    changes(drawing).flatMap((change) => {
      count += 1;
      const wrong = [
        ...[...onTree(drawing, change), ...asPeopleSay(drawing, change)],
        ...asMarked(drawing, change),
      ];
      return wrong.map((what) => `${name}: "${change.there.say}" ${what}`);
    }),
  );
  return {
    said: `${count} changes and their opposites, on the tree and in every form`,
    wrong: all,
  };
}

/** Three changes that go into one call have to give the same drawing in any order. */
export function together(): Found {
  const drawings = load();
  const all = new Map([...drawings].map(([name, drawing]) => [name, changes(drawing)]));
  const picked = [1, 7, 20].flatMap((seed) => [...pickThree(all, seed)]);
  const wrong = picked.flatMap(([name, three]) => {
    const [a, b, c] = three;
    const drawing = drawings.get(name);
    if (!drawing || !a || !b || !c) {
      return [`${name} has only ${three.length} changes that go together`];
    }
    const orders = [
      [a, b, c],
      [a, c, b],
      [b, a, c],
      [b, c, a],
      [c, a, b],
      [c, b, a],
    ];
    const [first, ...others] = orders.map((order) =>
      after(drawing, ...order.map(({ there }) => there)),
    );
    const same = first !== undefined && others.every((other) => equal(first, other));
    const apart = fit(a, b) && fit(b, c) && fit(a, c);
    const kinds = new Set([a.kind, b.kind, c.kind]).size;
    return same && apart && kinds === 3
      ? []
      : [`${name}: ${a.kind}, ${b.kind} and ${c.kind} get in each other's way`];
  });
  return { said: `${picked.length} times three changes that give one drawing in any order`, wrong };
}
