// What an answer comes to: the text that somebody gave back, how much of it is right, and
// what a reader would say who gets everything right.
import { type Question, questions } from "./ask";
import { type Call, isRow, type Item, itemsFor, type Paper } from "./calls";
import { after, type Change, changes, retired, type Step } from "./change";
import { dissolve, isDone, kept, renameBack, type Said, type Share } from "./compare";
import { formOf, type FormName } from "./forms";
import { inWords, isRight, numbered } from "./judge";
import { apply } from "./ops";
import * as ours from "./ours";
import { withoutContext } from "./traces";
import type { Drawing, Facts } from "./tree";

/** The answers of a row by their step. */
export type Row = (step: number) => string | undefined;

/** The drawing out of an answer, without the fence or the tags that somebody put around it. */
export function unwrap(whole: string): string {
  const answer = withoutContext(whole);
  const fence = /^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```/m.exec(answer)?.[1];
  const inside = fence ?? /<drawing>[ \t]*\n?([\s\S]*?)<\/drawing>/.exec(answer)?.[1];
  // Some put a fence around the tags, or tags around the fence.
  return inside === undefined ? `${answer.replace(/^\s*\n/, "").trimEnd()}\n` : unwrap(inside);
}

/** A question about a drawing by its text, or nothing when it isn't asked any more. */
const cache = new WeakMap<Drawing, { asked: Map<string, Question>; made: Map<string, Change> }>();
function known(drawing: Drawing): { asked: Map<string, Question>; made: Map<string, Change> } {
  const found = cache.get(drawing) ?? {
    asked: new Map(questions(drawing).map((one) => [one.text, one])),
    made: new Map([...retired(drawing), ...changes(drawing)].map((one) => [one.there.say, one])),
  };
  cache.set(drawing, found);
  return found;
}

/** Whether the code can still mark everything that a paper asks about a drawing. */
export function knowsAll(paper: Paper, drawing: Drawing): boolean {
  const { asked, made } = known(drawing);
  const { questions: list, changes: three, tens = [] } = paper;
  // Every second one is the opposite of the one before.
  const rows = tens.every(({ text }, at) =>
    at % 2 === 0 ? made.has(text) : made.get(tens[at - 1]?.text ?? "")?.back.say === text,
  );
  return (
    rows && list.every(({ text }) => asked.has(text)) && three.every(({ text }) => made.has(text))
  );
}

const changesFor = (items: readonly Item[], drawing: Drawing): Change[] =>
  items.flatMap(({ text }) => known(drawing).made.get(text) ?? []);

/** The step that a call of a row asks for, and the change it belongs to. */
function stepOf(
  paper: Paper,
  drawing: Drawing,
  step: number,
): { step: Step; change: Change } | undefined {
  const index = step - 1;
  const change = known(drawing).made.get(paper.tens?.[index - (index % 2)]?.text ?? "");
  return change && { step: index % 2 === 0 ? change.there : change.back, change };
}

const tell = (facts: Facts): string => ours.facts(facts, (path) => path).join(", ");

/**
 * The drawing's text as a call gets it. In a row that's the text which the calls before
 * left, or nothing while one of them has no answer.
 */
export function textFor(call: Call, drawing: Drawing, row: Row): string | undefined {
  const { write } = formOf(call.form);
  if (call.step === 1) {
    return write(drawing);
  }
  if (call.task === "ten") {
    const last = row(call.step - 1);
    return last === undefined ? undefined : unwrap(last);
  }
  let now = drawing;
  for (let step = 1; step < call.step; step += 1) {
    const answer = row(step);
    if (answer === undefined) {
      return undefined;
    }
    now = apply(now, unwrap(answer), ours.readFact).drawing;
  }
  return write(now);
}

/** The answer of somebody who gets everything right. */
export function rightAnswer(call: Call, drawing: Drawing, paper: Paper): string {
  const { write } = formOf(call.form);
  const isSmall = call.task === "change-small" || call.task === "ten-small";
  const answer = (steps: readonly Step[], from: Drawing): string =>
    isSmall ? steps.flatMap(({ lines }) => lines(tell)).join("\n") : write(after(from, ...steps));
  if (isRow(call.task)) {
    const now = stepOf(paper, drawing, call.step);
    // Every second step starts from a changed drawing.
    const from = call.step % 2 === 1 || !now ? drawing : after(drawing, now.change.there);
    return now ? answer([now.step], from) : "";
  }
  if (call.task === "change" || call.task === "change-small") {
    const all = changesFor(itemsFor(paper.changes, call.form), drawing);
    return answer(
      all.map(({ there }) => there),
      drawing,
    );
  }
  return itemsFor(paper.questions, call.form)
    .map(({ text }, index) => {
      const question = known(drawing).asked.get(text);
      return `${index + 1}: ${question ? inWords(question) : ""}`;
    })
    .join("\n");
}

export interface Marked {
  readonly question: Question;
  readonly answer: string;
  readonly right: boolean;
}

/** Marks an answer to questions. One that isn't asked any more doesn't count. */
export function markRead(call: Call, drawing: Drawing, paper: Paper, answer: string): Marked[] {
  const items = itemsFor(paper.questions, call.form);
  const answers = numbered(answer, items.length);
  return items.flatMap(({ text }, index) => {
    const question = known(drawing).asked.get(text);
    const given = answers.get(index + 1) ?? "";
    return question ? [{ question, answer: given, right: isRight(question, given) }] : [];
  });
}

export interface Changed {
  /** How many of the changes were made just as asked. */
  readonly done: Share;
  /** How much of what nobody mentioned is still the same. */
  readonly kept: Share;
}

function reading(form: FormName): (text: string) => Said {
  const { read } = formOf(form);
  if (!read) {
    throw new Error(`nobody answers in ${form}`);
  }
  return read;
}

/** What a text said before the changes brought new names and boxes around others. */
const takeBack = (text: Said, made: readonly Change[]): Said =>
  made.reduce((now, { renamed, around }) => {
    const named = renamed ? renameBack(now, ...renamed) : now;
    return around === undefined ? named : dissolve(named, around);
  }, text);

/** Marks an answer that changes a drawing in one call. */
export function markChange(call: Call, drawing: Drawing, paper: Paper, answer: string): Changed {
  const { write } = formOf(call.form);
  const read = reading(call.form);
  const made = changesFor(itemsFor(paper.changes, call.form), drawing);
  const steps = made.map(({ there }) => there);
  const small =
    call.task === "change-small" ? apply(drawing, unwrap(answer), ours.readFact) : undefined;
  const text = small ? write(small.drawing) : unwrap(answer);
  const key = write(after(drawing, ...steps));
  const said = { ...read(text), ...(small ? { lost: small.wrong.length } : {}) };
  const done = made.filter((change) => {
    const others = steps.filter((step) => step !== change.there);
    return isDone(read(key), read(write(after(drawing, ...others))), said, change.touched);
  });
  return {
    done: { same: done.length, of: made.length },
    kept: kept(
      read(write(drawing)),
      takeBack(read(key), made),
      takeBack(said, made),
      new Set(made.flatMap(({ touched }) => touched)),
    ),
  };
}

/**
 * Marks ten changes and their opposites: how many of the twenty were made just as asked,
 * and how much of the drawing is as it was at the start. Where the text already was as a
 * step wants it, because the one before went wrong, nobody has done anything.
 */
export function markRow(call: Call, drawing: Drawing, paper: Paper, row: Row): Changed {
  const { write } = formOf(call.form);
  const read = reading(call.form);
  const total = paper.tens?.length ?? 0;
  const start = read(write(drawing));
  const text = (step: number): string => textFor({ ...call, step: step + 1 }, drawing, row) ?? "";
  const done = Array.from({ length: total }, (_, index) => index + 1).filter((step) => {
    const now = stepOf(paper, drawing, step);
    if (!now) {
      return false;
    }
    const changed = read(write(after(drawing, now.change.there)));
    const [before, key] = step % 2 === 1 ? [start, changed] : [changed, start];
    const [last, next] = [step - 1, step].map((one) =>
      isDone(key, before, read(text(one)), now.change.touched),
    );
    return next === true && last === false;
  });
  return {
    done: { same: done.length, of: total },
    kept: kept(start, start, read(text(total)), new Set()),
  };
}
