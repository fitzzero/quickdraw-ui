// A second reader, written apart from the questions: it answers them from a single text. Where
// it doesn't agree with a key, the key is wrong or the form doesn't hold what it's asked.
import { questions } from "../ask";
import { load } from "../calls";
import { formOf, type FormName } from "../forms";
import { isRight } from "../judge";
import { fromHtml, fromJson, fromToday, type Sheet, type Thing } from "./seen";
import type { Found } from "./shared";

const names = (list: readonly Thing[]): string => list.map(({ name }) => name).join(", ");
const unique = <T>(list: readonly T[]): T[] => [...new Set(list)];

/** What each kind is, in the words of the question. */
const MEANINGS: Readonly<Record<string, string>> = {
  title: "a heading",
  text: "other words to read",
  picture: "an image",
  button: "something to press",
  link: "a way to another place",
  field: "something to type into",
  switch: "something to turn on and off",
  service: "a program that answers requests",
  database: "a place that keeps data",
  files: "a place that keeps documents and pictures",
  queue: "a line where things wait their turn",
  job: "work that runs in the background",
  external: "something that belongs to somebody else",
};

type Answer = (found: readonly string[], sheet: Sheet) => string;

const one = ({ things }: Sheet, name = ""): Thing =>
  things.find((thing) => thing.name === name) ?? { name: "?", inside: [], onTop: [] };

const outermost = (thing: Thing): Thing => (thing.around ? outermost(thing.around) : thing);

/** Every screen that shows a thing, also where it's used again. */
function shownOn(thing: Thing, { things }: Sheet): Thing[] {
  const around = (part: Thing | undefined): Thing[] => (part ? [part, ...around(part.around)] : []);
  const parts = around(thing);
  const users = things.filter(({ same }) => same !== undefined && parts.includes(same));
  return unique([
    outermost(thing),
    ...users.flatMap((user) => shownOn(user, { things, arrows: [] })),
  ]);
}

const side = ({ around }: Thing): string => (around?.row ? "right" : "below");

const ANSWERS: readonly (readonly [question: RegExp, answer: Answer])[] = [
  [
    /^Which box is (.+) directly inside of\?$/,
    ([name], sheet) => one(sheet, name).around?.name ?? "",
  ],
  [
    /^Two boxes are called (.+)\. Which boxes are they directly inside of/,
    ([name], { things }) =>
      names(things.filter((thing) => thing.name === name).flatMap(({ around }) => around ?? [])),
  ],
  [
    /^Which box comes directly after (.+) in the layout, and does it stand/,
    ([name], sheet) => {
      const thing = one(sheet, name);
      const all = thing.around?.inside ?? [];
      return `${all[all.indexOf(thing) + 1]?.name}, ${side(thing)}`;
    },
  ],
  [
    /^Count the boxes directly inside (.+)\. What/,
    ([name], sheet) => {
      const { inside, grouped } = one(sheet, name);
      return grouped ? "1" : String(inside.length);
    },
  ],
  [
    /^(?:An arrow starts|Arrows start) at (.+)\. At which/,
    ([name], { arrows }) =>
      names(arrows.filter(([from]) => from.name === name).map(([, to]) => to)),
  ],
  [
    /^Which boxes have an arrow that ends at (.+)\? Name/,
    ([name], { arrows }) =>
      names(arrows.filter(([, to]) => to.name === name).map(([from]) => from)),
  ],
  [
    /^Following the arrows, one gets from (.+) to (.+) through exactly/,
    ([from, to], { arrows }) => {
      const first = arrows.filter(([start]) => start.name === from).map(([, end]) => end);
      const last = arrows.filter(([, end]) => end.name === to).map(([start]) => start);
      return names(unique(first.filter((middle) => last.includes(middle))));
    },
  ],
  [
    /^One measure is given for (.+)\. Is it/,
    ([name], sheet) => {
      const { w, h } = one(sheet, name);
      return [w === undefined ? "" : `horizontal, ${w}`, h === undefined ? "" : `vertical, ${h}`]
        .filter(Boolean)
        .join(", ");
    },
  ],
  [
    /^(?:The screen )?(.+) gets 100 (?:wider|taller)\. Which one of the boxes directly inside (.+) gets/,
    ([screen, name], sheet) => {
      const { inside, grouped } = one(sheet, name === "it" ? screen : name);
      return grouped ? "a group without a name" : names(inside.filter(({ grows }) => grows));
    },
  ],
  [/^What is (.+)\? a\) /, ([name], sheet) => MEANINGS[one(sheet, name).kind ?? ""] ?? ""],
  [/^Which words does the screen show on (.+)\?$/, ([name], sheet) => one(sheet, name).words ?? ""],
  [
    /^Which of the boxes directly inside (.+) stand for any number/,
    ([name], sheet) => names(one(sheet, name).inside.filter(({ many }) => many)),
  ],
  [
    /^Which boxes directly inside (.+) can be seen in the case called "(.+)" and in no other/,
    ([name, state], sheet) =>
      names(one(sheet, name).inside.filter((thing) => thing.state === state)),
  ],
  [
    /^Which boxes directly inside (.+) can be seen in the case called "(.+)"\? Name/,
    ([name, state], sheet) =>
      names(one(sheet, name).inside.filter((thing) => (thing.state ?? state) === state)),
  ],
  [
    /^Which of the boxes directly inside (.+) can hold more than fits/,
    ([name], sheet) => names(one(sheet, name).inside.filter(({ scrolls }) => scrolls)),
  ],
  [
    /^The drawing names the box that (.+) covers/,
    ([name], sheet) => one(sheet, name).covers?.name ?? "",
  ],
  [
    /^The (.+) of (.+) gets one more link/,
    ([name, screen], sheet) => {
      const thing = sheet.things.find(
        (each) => each.name === name && outermost(each).name === screen && each.same === undefined,
      );
      return thing ? names(shownOn(thing, sheet)) : "";
    },
  ],
  [
    /^Which box or screen is farther away than (.+)\?$/,
    ([name], { things }) =>
      names(things.filter((thing) => thing.far !== undefined && thing.name !== name)),
  ],
  [
    /^One box or screen doesn't face straight ahead/,
    (_found, { things }) =>
      things
        .filter(({ turned }) => turned)
        .map(({ name, turned }) => `${name}, ${turned}`)
        .join(", "),
  ],
  [/^How much does (.+) measure from its front/, ([name], sheet) => String(one(sheet, name).thick)],
];

/** Answers a question from what somebody sees. */
function solve(text: string, sheet: Sheet): string {
  for (const [question, answer] of ANSWERS) {
    const found = question.exec(text);
    if (found) {
      return answer(found.slice(1), sheet);
    }
  }
  return "nobody knows this question";
}

const SEEN: readonly (readonly [form: FormName, see: (text: string) => Sheet])[] = [
  ["json", fromJson],
  ["html", fromHtml],
  ["today", fromToday],
];

/** Every key holds against a reader that only has the text of one form. */
export function solved(): Found {
  const counts = new Map<string, number>();
  const wrong = [...load()].flatMap(([name, drawing]) => {
    const asked = questions(drawing);
    return SEEN.flatMap(([form, see]) => {
      const { write, asks } = formOf(form);
      const sheet = see(write(drawing));
      const own = asked.filter((question) => asks(question, drawing));
      counts.set(form, (counts.get(form) ?? 0) + own.length);
      return own.flatMap((question) => {
        const answer = solve(question.text, sheet);
        return isRight(question, answer)
          ? []
          : [
              `${name}, ${form}: "${answer}" and not ${question.key.join(", ")} to "${question.text}"`,
            ];
      });
    });
  });
  const list = [...counts].map(([form, count]) => `${count} from ${form}`).join(", ");
  return { said: `a second reader agrees with every key: ${list}`, wrong };
}
