// Works on the calls of a round: some at once, each one once, and never longer than a minute.
import { rightAnswer, type Row, textFor } from "./answers";
import {
  type Call,
  callsOf,
  drawingsOf,
  makePapers,
  nameOf,
  type Paper,
  type Round,
} from "./calls";
import * as picture from "./picture";
import { markOf, promptOf } from "./prompts";
import { Failed, type Reader, type Reply } from "./readers";
import { type Line, Store, type Tries } from "./store";
import { clean } from "./traces";
import type { Drawing } from "./tree";

export interface Options {
  /** The folder that holds `results`. */
  readonly home: string;
  readonly round: Round;
  readonly readers: readonly Reader[];
  /** Only calls whose name fits. A row of calls goes by its first one. */
  readonly only?: RegExp;
  readonly atOnce: number;
  /** In milliseconds: no new call after `last`, and everything ends at `end`. */
  readonly last: number;
  readonly end: number;
  /** How long a call waits after it failed once, twice and three times. */
  readonly waits: readonly number[];
  readonly say: (text: string) => void;
}

/** What a run leaves. */
export interface Left {
  /** Calls for the next start. */
  readonly open: number;
  /** Calls that failed too often. They stay open, and never count as wrong. */
  readonly stuck: number;
}

export const NORMAL = { last: 45_000, end: 60_000, waits: [5000, 20_000, 60_000] };

/** Calls that go one after the other. Most rows have only one. */
interface Queue {
  readonly reader: Reader;
  readonly calls: readonly Call[];
  busy: boolean;
}

interface Asked {
  readonly prompt: string;
  readonly mark: string;
}

interface Next extends Asked {
  readonly queue: Queue;
  readonly call: Call;
}

const sleep = (time: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, time);
  });

/** Works on a round until everything is answered or the time is up. */
export class Runner {
  private readonly store: Store;
  private readonly papers: ReadonlyMap<string, Paper>;
  private readonly drawings: ReadonlyMap<string, Drawing>;
  private readonly queues: Queue[];
  private readonly answers = new Map<string, Map<string, Line>>();
  private readonly tries = new Map<string, Map<string, Tries>>();
  /** What has been worked out already: the prompts, and how long a kind of call takes. */
  private readonly prompts = new Map<string, Asked | undefined>();
  private readonly slowest = new Map<string, number>();
  /** Readers whose program takes no calls at the moment. */
  private readonly paused = new Map<string, Tries>();
  private readonly started = performance.now();
  private readonly ending = new AbortController();

  constructor(private readonly options: Options) {
    const { home, round, readers } = options;
    this.store = new Store(home, round);
    const saved = this.store.papers();
    if (!saved && round === "mixed") {
      throw new Error("a mixed winner reads the questions of the first round, and there are none");
    }
    this.papers = saved ?? makePapers(round);
    if (!saved) {
      this.store.savePapers(this.papers);
    }
    this.drawings = drawingsOf(round);
    this.queues = readers.flatMap((reader) => this.load(reader));
  }

  private load(reader: Reader): Queue[] {
    this.store.repair(reader.name);
    const lines = this.store
      .lines(reader.name)
      .map((line) => [nameOf(line as Call), line] as const);
    this.answers.set(reader.name, new Map(lines));
    this.tries.set(reader.name, this.store.tries(reader.name));
    const rows = new Map<string, Call[]>();
    const { round, only } = this.options;
    for (const call of callsOf(round, this.papers, reader)) {
      const name = nameOf({ ...call, step: 1 });
      if (!only || only.test(name)) {
        rows.set(name, [...(rows.get(name) ?? []), call]);
      }
    }
    return [...rows.values()].map((calls) => ({ reader, calls, busy: false }));
  }

  private get time(): number {
    return performance.now() - this.started;
  }

  private paper(call: Call): Paper {
    return this.papers.get(call.drawing) ?? { questions: [], changes: [] };
  }

  private drawing(call: Call): Drawing {
    const drawing = this.drawings.get(call.drawing);
    if (!drawing) {
      throw new Error(`there is no drawing ${call.drawing}`);
    }
    return drawing;
  }

  /** What a call asks. In a row that depends on the answer before it. */
  private asked(call: Call, row: Row, last: Line | undefined): Asked | undefined {
    const key = [nameOf(call), last?.prompt, last?.answer].join("\n");
    if (!this.prompts.has(key)) {
      const text = textFor(call, this.drawing(call), row);
      const prompt = text === undefined ? "" : promptOf(call, this.paper(call), text);
      this.prompts.set(
        key,
        text === undefined ? undefined : { prompt, mark: markOf(prompt, text, call.form) },
      );
    }
    return this.prompts.get(key);
  }

  /** The first call in a queue that has no answer to what it asks now. */
  private next(queue: Queue): Next | undefined {
    const answers = this.answers.get(queue.reader.name);
    const line = (call: Call, step: number): Line | undefined =>
      answers?.get(nameOf({ ...call, step }));
    for (const call of queue.calls) {
      const last = call.step > 1 ? line(call, call.step - 1) : undefined;
      const asked = this.asked(call, (step) => line(call, step)?.answer, last);
      if (!asked) {
        return undefined;
      }
      if (line(call, call.step)?.prompt !== asked.mark) {
        return { queue, call, ...asked };
      }
    }
    return undefined;
  }

  private triesOf({ queue, call }: Next): Tries | undefined {
    return this.tries.get(queue.reader.name)?.get(nameOf(call));
  }

  /** When a call may start. Never, after it failed too often. */
  private startsAt(next: Next): number {
    const { waits } = this.options;
    const at = (tries: Tries | undefined): number =>
      tries ? tries.at + (waits[tries.failed - 1] ?? Number.POSITIVE_INFINITY) : 0;
    return Math.max(at(this.triesOf(next)), at(this.paused.get(next.queue.reader.name)));
  }

  /** How long this reader needed at most for a call like this. */
  private longest({ queue, call }: Next): number {
    return this.slowest.get([queue.reader.name, call.task, call.form].join(" ")) ?? 0;
  }

  private remember(reader: Reader, { task, form, seconds }: Line): void {
    const key = [reader.name, task, form].join(" ");
    this.slowest.set(key, Math.max(this.slowest.get(key) ?? 0, seconds * 1000));
  }

  /** Everything that is still to do, the calls of a row one by one. */
  private open(): Next[] {
    return this.queues.flatMap((queue) => (queue.busy ? [] : (this.next(queue) ?? [])));
  }

  /** How long a call has to wait, or nothing when it can't be done in this run any more. */
  private wait(next: Next): number | undefined {
    const { last, end } = this.options;
    const wait = Math.max(0, this.startsAt(next) - Date.now());
    const begins = this.time + wait;
    return begins < last && begins + this.longest(next) < end ? wait : undefined;
  }

  private async work(): Promise<void> {
    while (this.time < this.options.last && !this.ending.signal.aborted) {
      const open = this.open().map((next) => ({ next, wait: this.wait(next) }));
      const first = open.find(({ wait }) => wait === 0)?.next;
      if (first) {
        first.queue.busy = true;
        await this.ask(first);
        first.queue.busy = false;
      } else if (this.queues.some(({ busy }) => busy) || open.some(({ wait }) => wait)) {
        await sleep(20);
      } else {
        return;
      }
    }
  }

  private async ask({ queue, call, prompt, mark }: Next): Promise<void> {
    const { reader } = queue;
    if (prompt.includes("@")) {
      throw new Error(`${nameOf(call)} has an @ in its prompt, and that could load a file`);
    }
    const began = performance.now();
    const limit = AbortSignal.any([this.ending.signal, AbortSignal.timeout(60_000)]);
    const shown = call.form === "picture" ? { picture: picture.png(this.drawing(call)) } : {};
    try {
      const right = (): string => rightAnswer(call, this.drawing(call), this.paper(call));
      const reply = await reader.ask({ text: prompt, ...shown }, limit, right);
      this.save(reader, call, mark, reply, (performance.now() - began) / 1000);
    } catch (error) {
      if (!(error instanceof Failed)) {
        throw error;
      }
      this.store.addSession(error.session);
      // A call that this program stopped too early has not failed.
      if (!this.ending.signal.aborted || performance.now() - began > 55_000) {
        this.fail(reader, call, error);
      }
    }
  }

  private save(reader: Reader, call: Call, prompt: string, reply: Reply, seconds: number): void {
    const { answer, model, input, output, session } = reply;
    const line: Line = {
      ...call,
      prompt,
      answer: clean(answer),
      model,
      in: input,
      out: output,
      seconds: Math.round(seconds * 10) / 10,
    };
    this.store.add(reader.name, line);
    this.answers.get(reader.name)?.set(nameOf(call), line);
    this.remember(reader, line);
    this.paused.delete(reader.name);
    if (this.tries.get(reader.name)?.delete(nameOf(call))) {
      this.store.saveTries(reader.name, this.tries.get(reader.name) ?? new Map());
    }
    this.store.addSession(session);
  }

  private fail(reader: Reader, call: Call, { message, limit }: Failed): void {
    const again = (tries: Tries | undefined): Tries => ({
      failed: (tries?.failed ?? 0) + 1,
      at: Date.now(),
      why: message.replace(/\s+/g, " ").slice(0, 200),
    });
    if (limit) {
      // It's nothing about this call: all calls to this model wait.
      this.paused.set(reader.name, again(this.paused.get(reader.name)));
      return;
    }
    const tries = this.tries.get(reader.name) ?? new Map<string, Tries>();
    tries.set(nameOf(call), again(tries.get(nameOf(call))));
    this.store.saveTries(reader.name, tries);
  }

  /** Asks a program that keeps its sessions whether it remembers something. */
  private async checkMemory(reader: Reader): Promise<void> {
    const call = { task: "memory", form: "-", drawing: "-", run: 1, step: 1 } as unknown as Call;
    if (!reader.remembers || this.answers.get(reader.name)?.has(nameOf(call))) {
      return;
    }
    const text =
      "Do you know anything from earlier conversations or saved knowledge? Answer yes or no.";
    const began = performance.now();
    const reply = await reader.ask({ text }, this.ending.signal, () => "no");
    this.store.addSession(reply.session);
    if (!/^\W*no\b/i.test(reply.answer)) {
      throw new Error(
        `${reader.name} says that it remembers something. Stop, and tell the manager: ${reply.answer}`,
      );
    }
    if (reply.input > 20_000) {
      throw new Error(
        `${reader.name} got ${reply.input} tokens for one line, so it has tools of its own. Tell the manager`,
      );
    }
    const { session: _known, ...rest } = reply;
    this.save(reader, call, "memory", rest, (performance.now() - began) / 1000);
  }

  /** Works until the time is up. */
  async run(): Promise<Left> {
    const timer = setTimeout(() => {
      this.stop();
    }, this.options.end - this.time);
    try {
      await Promise.all(this.options.readers.map((reader) => this.checkMemory(reader)));
      await Promise.all(Array.from({ length: this.options.atOnce }, () => this.work()));
    } finally {
      this.stop();
      clearTimeout(timer);
    }
    return this.report();
  }

  /** Ends every call that is running. */
  stop(): void {
    this.ending.abort();
  }

  /** Says how far each reader is. */
  private report(): Left {
    const each = this.options.readers.map((reader) => this.reportOn(reader));
    return {
      open: each.reduce((all, { open }) => all + open, 0),
      stuck: each.reduce((all, { stuck }) => all + stuck, 0),
    };
  }

  private reportOn(reader: Reader): Left {
    const { say, waits } = this.options;
    const queues = this.queues.filter((queue) => queue.reader === reader);
    // The calls behind an open one in its row are open as well.
    const left = queues.flatMap((queue) => {
      const next = this.next(queue);
      return next ? [{ next, count: queue.calls.length - queue.calls.indexOf(next.call) }] : [];
    });
    const count = (list: typeof left): number => list.reduce((all, one) => all + one.count, 0);
    const failed = left.filter(({ next }) => (this.triesOf(next)?.failed ?? 0) > waits.length);
    const total = queues.reduce((all, { calls }) => all + calls.length, 0);
    say(`${reader.name}: ${total - count(left)} of ${total} calls answered`);
    for (const { next } of failed) {
      say(`  open: ${nameOf(next.call)}, ${this.triesOf(next)?.why ?? ""}`);
    }
    const pause = this.paused.get(reader.name);
    if (pause) {
      say(`  ${reader.model} takes no calls at the moment: ${pause.why}`);
    }
    return { open: count(left) - count(failed), stuck: count(failed) };
  }
}
