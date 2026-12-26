// Reads the saved answers of a round and marks them. A mark is never saved, so a mistake in
// the marking can be put right without asking anybody again.
import { type Changed, markChange, markRead, markRow, type Row, textFor } from "./answers";
import type { Question } from "./ask";
import {
  type Call,
  callsOf,
  drawingsOf,
  type Family,
  isRow,
  nameOf,
  type Paper,
  type Round,
  type Task,
} from "./calls";
import type { FormName } from "./forms";
import { markOf, promptOf } from "./prompts";
import { type Reader, READERS } from "./readers";
import { type Line, Store } from "./store";
import type { Drawing } from "./tree";

interface Seen {
  readonly reader: string;
  readonly family: Family;
  readonly task: Task;
  readonly form: FormName;
  readonly drawing: string;
}

/** One question that a reader answered in one form. */
export interface Read extends Seen {
  readonly question: Question;
  /** The share of its runs that were right: two of three are two thirds of an answer. */
  readonly right: number;
  readonly wrong: readonly string[];
}

/** One drawing that a reader changed in one form. */
export interface Rewritten extends Seen, Changed {}

export interface Count {
  readonly reader: string;
  readonly answered: number;
  readonly total: number;
  /** The calls without an answer that counts. */
  readonly open: readonly Call[];
  readonly input: number;
  readonly output: number;
}

export interface Collected {
  readonly reads: readonly Read[];
  readonly changes: readonly Rewritten[];
  /** Ten changes and their opposites, where all twenty calls have an answer. */
  readonly rows: readonly Rewritten[];
  readonly counts: readonly Count[];
}

const NOTHING: Collected = { reads: [], changes: [], rows: [], counts: [] };

class Marker {
  private readonly lines: ReadonlyMap<string, Line>;
  readonly reads = new Map<string, { read: Read; runs: number }>();
  readonly changes: Rewritten[] = [];
  readonly rows: Rewritten[] = [];
  readonly open: Call[] = [];

  constructor(
    private readonly reader: Reader,
    lines: readonly Line[],
  ) {
    this.lines = new Map(lines.map((line) => [nameOf(line as Call), line]));
  }

  /** The answer to a call, if it answers what the call asks now. */
  private answer(call: Call, drawing: Drawing, paper: Paper): string | undefined {
    const row: Row = (step) => this.lines.get(nameOf({ ...call, step }))?.answer;
    const line = this.lines.get(nameOf(call));
    const text = line && textFor(call, drawing, row);
    if (
      text === undefined ||
      markOf(promptOf(call, paper, text), text, call.form) !== line?.prompt
    ) {
      return undefined;
    }
    return line.answer;
  }

  mark(call: Call, drawing: Drawing, paper: Paper): void {
    const answer = this.answer(call, drawing, paper);
    if (answer === undefined) {
      this.open.push(call);
      return;
    }
    const { task, form } = call;
    const seen = {
      reader: this.reader.name,
      family: this.reader.family,
      task,
      form,
      drawing: call.drawing,
    };
    if (isRow(task)) {
      const last = paper.tens?.length ?? 0;
      const row: Row = (step) => this.answer({ ...call, step }, drawing, paper);
      // An answer in the middle counts for nothing without the ones before it.
      if (
        call.step === last &&
        Array.from({ length: last }, (_, at) => row(at + 1)).every((one) => one !== undefined)
      ) {
        this.rows.push({ ...seen, ...markRow(call, drawing, paper, row) });
      }
    } else if (task === "change" || task === "change-small") {
      this.changes.push({ ...seen, ...markChange(call, drawing, paper, answer) });
    } else {
      for (const { question, answer: given, right } of markRead(call, drawing, paper, answer)) {
        this.add({ ...seen, question, right: right ? 1 : 0, wrong: right ? [] : [given] });
      }
    }
  }

  /** Adds one run to a question. */
  private add(read: Read): void {
    const key = [read.task, read.form, read.drawing, read.question.text].join("\n");
    const { read: before, runs } = this.reads.get(key) ?? {
      read: { ...read, right: 0, wrong: [] },
      runs: 0,
    };
    const right = (before.right * runs + read.right) / (runs + 1);
    this.reads.set(key, {
      read: { ...read, right, wrong: [...before.wrong, ...read.wrong] },
      runs: runs + 1,
    });
  }
}

/** All answers of a round, marked. */
export function collect(home: string, round: Round): Collected {
  const store = new Store(home, round);
  const papers = store.papers();
  if (!papers) {
    return NOTHING;
  }
  const drawings = drawingsOf(round);
  const markers = READERS.flatMap((reader) => {
    const lines = store.lines(reader.name);
    if (lines.length === 0) {
      return [];
    }
    const marker = new Marker(reader, lines);
    const calls = callsOf(round, papers, reader);
    for (const call of calls) {
      const [drawing, paper] = [drawings.get(call.drawing), papers.get(call.drawing)];
      if (drawing && paper) {
        marker.mark(call, drawing, paper);
      }
    }
    const sum = (key: "in" | "out"): number => lines.reduce((all, line) => all + line[key], 0);
    const count = {
      reader: reader.name,
      answered: calls.length - marker.open.length,
      total: calls.length,
      open: marker.open,
      input: sum("in"),
      output: sum("out"),
    };
    return [{ marker, count }];
  });
  return {
    reads: markers.flatMap(({ marker }) => [...marker.reads.values()].map(({ read }) => read)),
    changes: markers.flatMap(({ marker }) => marker.changes),
    rows: markers.flatMap(({ marker }) => marker.rows),
    counts: markers.map(({ count }) => count),
  };
}
