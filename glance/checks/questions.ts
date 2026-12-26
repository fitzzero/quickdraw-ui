// The questions: is every key right, and every other answer wrong?
import { ASKS, type Question, questions } from "../ask";
import { load } from "../calls";
import { changes } from "../change";
import { FORMS } from "../forms";
import { inWords, isRight } from "../judge";
import { type Drawing, find, KINDS, settle, SIDES, spots } from "../tree";
import { PLACES } from "../words";
import type { Found } from "./shared";

export { solved } from "./solve";

const all = (): [name: string, asked: Question[]][] =>
  [...load()].map(([name, drawing]) => [name, questions(drawing)]);

/** Every key is right, and nothing, "yes" and the key of another question are wrong. */
export function keys(): Found {
  let count = 0;
  const wrong = all().flatMap(([name, asked]) =>
    asked.flatMap((question, index) => {
      count += 1;
      const own = inWords(question);
      const other = [...asked.slice(index + 1), ...asked]
        .map(inWords)
        .find((key) => key.toLowerCase() !== own.toLowerCase());
      const bad = ["", "yes", other ?? ""].filter((answer) => isRight(question, answer));
      return [
        ...(isRight(question, own) ? [] : [`${name}: "${own}" is wrong for "${question.text}"`]),
        ...bad.map((answer) => `${name}: "${answer}" is right for "${question.text}"`),
      ];
    }),
  );
  return { said: `${count} questions, right with their key and wrong with everything else`, wrong };
}

export function enough(): Found {
  const asked = all().flatMap(([, list]) => list);
  const counts = ASKS.map((ask) => ({ ask, count: asked.filter((one) => one.ask === ask).length }));
  const least = [...counts].sort((a, b) => a.count - b.count)[0];
  return {
    said: `${ASKS.length} kinds of question, the rarest ${least?.count} times (${least?.ask})`,
    wrong: counts
      .filter(({ count }) => count < 5)
      .map(({ ask, count }) => `${ask} exists ${count} times`),
  };
}

/** Where a box is that lies over another one, no reader can say: the forms differ in it. */
export function nothingOnTop(): Found {
  const drawings = load();
  const wrong = all().flatMap(([name, asked]) => {
    const drawing = drawings.get(name);
    const places = drawing ? spots(drawing) : [];
    return asked
      .filter(({ ask }) => ["inside", "twins", "next", "count"].includes(ask))
      .filter(({ key, needs }) =>
        [...needs, ...key.filter((one) => places.some(({ path }) => path === one))].some(
          (path) => find(places, path).box.over !== undefined,
        ),
      )
      .map(({ text }) => `${name}: "${text}" is about a box that lies over another one`);
  });
  return { said: "no question about the place of a box that lies over another one", wrong };
}

/** A drawing that has everything, with names that are no words. */
export function everything(): Drawing {
  const kinds = KINDS.slice(1).map((kind, at) => ({ name: `Zk${at}`, kind, words: `Zw${at}` }));
  const near = SIDES.flatMap((side) => [
    { side, to: "Za", by: 7 },
    { side, to: "Za.Zlist" },
  ]);
  return settle({
    title: "",
    boxes: [
      {
        ...{ name: "Za", kind: "screen", w: 1, h: 2, row: true },
        kids: [
          ...kinds,
          {
            ...{ name: "Zlist", rest: true, scrolls: true },
            kids: [
              { name: "Zone", h: 3, many: true, state: "Zstate" },
              ...PLACES.map((at, index) => ({ name: `Zp${index}`, at, w: 5 })),
            ],
          },
          { name: "Zthick", w: 1, thick: 4, turned: 5 },
          { name: "Zover", over: "Za.Zlist", at: "middle", w: 1 },
        ],
      },
      {
        ...{ name: "Zb", kind: "screen", w: 1, h: 2, near, turned: -5 },
        kids: [
          { name: "Zlist", same: "Za.Zlist" },
          { name: "Zother", same: "Za.Zlist" },
          // Only one call, with two values, and then the states: the formatter has a way of its own.
          {
            ...{ name: "Zfar", near: [{ side: "behind", to: "Za", by: 3 }] },
            kids: [{ name: "Zin", state: "Zstate" }],
          },
        ],
      },
    ],
    arrows: ["Zk4", "Zk3", "Zk3"].map((from, at) => ({
      from: `Za.${from}`,
      to: at === 2 ? "Za" : "Zb",
      does: "Zdoes",
    })),
  });
}

const wordsOf = (text: string): string[] =>
  text.replace(/([a-z])([A-Z])/g, "$1 $2").match(/[A-Za-z]+/g) ?? [];

/** Every word that a form uses for itself. */
function vocabulary(): Set<string> {
  const drawing = everything();
  const texts = Object.entries(FORMS).filter(([name]) => name !== "picture");
  const words = texts.flatMap(([, { write }]) => wordsOf(write(drawing)));
  return new Set(words.filter((word) => !word.startsWith("Z")).map((word) => word.toLowerCase()));
}

/**
 * Words that a question may share with a form, because no answer hangs on them: the small
 * ones, what boxes and arrows are called, and the two sides that `next` asks for.
 */
const SHARED = new Set([
  ...["a", "as", "at", "b", "d", "from", "in", "it", "of", "the", "to"],
  ...["arrow", "arrows", "box", "data", "drawing", "end", "front", "link", "name", "screen"],
  "side",
  ...["start", "type", "right", "below"],
]);

/** What is left of a sentence without the names and the states in it. */
function bareWords(text: string, names: readonly string[]): string[] {
  const plain = [...names]
    .sort((a, b) => b.length - a.length)
    .reduce((now, name) => now.replaceAll(name, " "), text.replace(/"[^"]*"/g, " "));
  return wordsOf(plain).map((word) => word.toLowerCase());
}

/** Matching words must not be enough to answer, so a question uses none that a form does. */
export function ownWords(): Found {
  const form = vocabulary();
  const wrong = new Set<string>();
  for (const [, asked] of all()) {
    for (const { ask, text, names } of asked) {
      for (const word of bareWords(text, names)) {
        if (form.has(word) && !SHARED.has(word)) {
          wrong.add(`${ask} says "${word}", as a form does`);
        }
      }
    }
  }
  // A change has to name what it adds: a button, a service.
  const kinds = new Set(KINDS.flatMap(wordsOf));
  const fine = new Set([...SHARED, ...kinds, "left"]);
  for (const drawing of load().values()) {
    const names = [
      ...spots(drawing).map(({ box }) => box.name),
      "Print",
      "Sorrel",
      "Sable",
      "Pair",
    ];
    for (const { kind, there, back } of changes(drawing)) {
      for (const word of [there, back].flatMap(({ say }) => bareWords(say, names))) {
        if (form.has(word) && !fine.has(word)) {
          wrong.add(`the change ${kind} says "${word}", as a form does`);
        }
      }
    }
  }
  return {
    said: `no question and no change uses one of the ${form.size} words of the forms`,
    wrong: [...wrong],
  };
}
