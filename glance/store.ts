// Where a round keeps what it asked and what came back. Git gets the questions and the
// answers. What only the runner needs stays in `.local`, which git ignores.
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import type { Call, Paper, Round } from "./calls";

/** One answer. Nothing else is kept: what the programs print holds paths, ids and names. */
export interface Line extends Omit<Call, "task" | "form"> {
  readonly task: string;
  readonly form: string;
  /** The mark of the prompt that it answers. */
  readonly prompt: string;
  readonly answer: string;
  readonly model: string;
  readonly in: number;
  readonly out: number;
  readonly seconds: number;
}

/** A call that failed: how often, when last, and why. */
export interface Tries {
  readonly failed: number;
  readonly at: number;
  readonly why: string;
}

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/** Puts a file in the form that the repository's formatter wants, when it's installed. */
export function format(path: string): void {
  const formatter = join(import.meta.dirname, "../node_modules/.bin/oxfmt");
  if (existsSync(formatter)) {
    spawnSync(formatter, [path], { stdio: "ignore" });
  }
}

export class Store {
  private readonly saved: string;
  private readonly local: string;

  constructor(
    readonly home: string,
    readonly round: Round,
  ) {
    this.saved = join(home, "results", round);
    this.local = join(home, ".local", round);
  }

  /** The questions of the round, once somebody has started it. */
  papers(): Map<string, Paper> | undefined {
    // A mixed winner gets the questions of the first round once more.
    const round = this.round === "mixed" ? "1" : this.round;
    const path = join(this.home, "results", round, "asked.json");
    if (!existsSync(path)) {
      return undefined;
    }
    return new Map(Object.entries(JSON.parse(readFileSync(path, "utf8")) as Record<string, Paper>));
  }

  /** What somebody wrote down about the round by hand. It goes on the page with the tables. */
  notes(): string | undefined {
    const path = join(this.saved, "notes.md");
    return existsSync(path) ? readFileSync(path, "utf8").trim() : undefined;
  }

  savePapers(papers: ReadonlyMap<string, Paper>): void {
    const path = join(this.saved, "asked.json");
    write(path, `${JSON.stringify(Object.fromEntries(papers), undefined, 2)}\n`);
    format(path);
  }

  private file(reader: string): string {
    return join(this.saved, `${reader}.jsonl`);
  }

  /** Every answer of a reader. A line that was cut off when somebody stopped it is dropped. */
  lines(reader: string): Line[] {
    const path = this.file(reader);
    if (!existsSync(path)) {
      return [];
    }
    return readFileSync(path, "utf8")
      .split("\n")
      .flatMap((line) => {
        try {
          return line === "" ? [] : [JSON.parse(line) as Line];
        } catch {
          return [];
        }
      });
  }

  /** Takes a line out of the file that was cut off, so that the next one starts clean. */
  repair(reader: string): void {
    const path = this.file(reader);
    const text = existsSync(path) ? readFileSync(path, "utf8") : "";
    const clean = this.lines(reader).map((line) => `${JSON.stringify(line)}\n`);
    if (text !== clean.join("")) {
      write(path, clean.join(""));
    }
  }

  add(reader: string, line: Line): void {
    mkdirSync(this.saved, { recursive: true });
    appendFileSync(this.file(reader), `${JSON.stringify(line)}\n`);
  }

  tries(reader: string): Map<string, Tries> {
    const path = join(this.local, `${reader}.json`);
    const text = existsSync(path) ? readFileSync(path, "utf8") : "{}";
    return new Map(Object.entries(JSON.parse(text) as Record<string, Tries>));
  }

  saveTries(reader: string, tries: ReadonlyMap<string, Tries>): void {
    write(join(this.local, `${reader}.json`), JSON.stringify(Object.fromEntries(tries)));
  }

  /** Remembers a session that a program keeps, if it keeps any. */
  addSession(id: string | undefined): void {
    if (id !== undefined) {
      mkdirSync(this.local, { recursive: true });
      appendFileSync(join(this.local, "sessions.txt"), `${id}\n`);
    }
  }

  /** The sessions of this round that nobody has deleted yet. */
  sessions(): string[] {
    const path = join(this.local, "sessions.txt");
    return existsSync(path) ? readFileSync(path, "utf8").split("\n").filter(Boolean) : [];
  }

  forgetSessions(): void {
    rmSync(join(this.local, "sessions.txt"), { force: true });
  }

  /**
   * Makes sure that only one runner works on a family at a time. Two would ask everything
   * twice. Gives back what opens the lock again.
   */
  lock(family: string): () => void {
    const path = join(this.local, `${family}.pid`);
    const other = existsSync(path) ? Number(readFileSync(path, "utf8")) : 0;
    if (other > 0 && other !== process.pid && isAlive(other)) {
      throw new Error(`a runner for ${family} is at work already, as process ${other}`);
    }
    write(path, String(process.pid));
    return () => {
      rmSync(path, { force: true });
    };
  }
}

function isAlive(id: number): boolean {
  try {
    return process.kill(id, 0);
  } catch {
    return false;
  }
}
