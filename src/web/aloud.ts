// Whoever can't see a page hears what comes by itself: a note on top of it, and what others write in a chat. A screen reader
// only says what comes into a place that it knows already. So each page has one from the beginning, and nobody sees it. It
// stands in a tree of its own that is closed. So whoever looks for "Saved" on the page, as a test does, only finds the note.
import {
  addedTo,
  besideOf,
  type Come,
  type Held,
  type ListAt,
  mistakesIn,
  newsIn,
  notesIn,
  sentenceOf,
  type Words,
  wordsIn,
} from "#engine/aloud";
import type { Part } from "#engine/given";
import { heardName } from "#engine/heard";
import { type Id, idOf, type List } from "#engine/list";
import type { FieldElement } from "#web/focus";
import type { Spot, Twin } from "#web/twin";

/** So long it's quiet before anybody hears something, in milliseconds. A note can go at once, or a message goes on. */
const QUIET = 500;
/** So long a sentence stays there. By then, every screen reader has it. */
const STAYS = 7000;
/** So many messages one hears at most, when a lot of them come at once. Those are the last ones. */
const MOST = 10;
/** So long one's own can be on its way to a server and back. After that, the same words are somebody else's. */
const AWAY = 30_000;

/** Something that somebody else has written. */
interface Message {
  /** Its list, and its item. */
  readonly home: Spot;
  readonly id: Id;
  /** What one has heard of it, by the names of its boxes, and the same as somebody has typed it. */
  readonly said: Map<string, readonly [words: string, typed: string]>;
}
type Note = readonly Words[];
/** Something that is wrong by now, and that nobody has heard yet. */
interface Fault {
  readonly says: Words;
  /** Somebody was in that field when it came. */
  readonly isHere: boolean;
}
/** What somebody has written themselves. */
interface Sent {
  readonly words: string;
  readonly until: number;
  /** The message that this has become. */
  id?: Id;
}
/** Somebody has pressed something, and these words stood in the field that they came from. */
interface Draft {
  readonly field: FieldElement;
  readonly words: string;
  /** This has come with the same words while they still stood there. So it's theirs, or somebody else's. */
  same?: Message;
}

export class Aloud {
  /** What comes in here, one hears as soon as nothing else is said. */
  private readonly place = document.createElement("div");
  private readonly stage: { readonly twin: Twin };
  private twin: Twin;
  /** The notes on the page right now, and those that one has heard already, or that were there from the beginning. */
  private notes: readonly Note[];
  private readonly known: Set<string>;
  private readonly held: Held = new WeakMap();
  private messages: readonly Message[] = [];
  /** All that is wrong right now, by the page or the row that it's in. */
  private wrong: ReadonlyMap<Part, readonly Words[]>;
  private faults: readonly Fault[] = [];
  private draft: Draft | undefined;
  private sent: readonly Sent[] = [];
  /** All that is still to say, as soon as it's quiet. */
  private waiting = "";
  private soon = 0;
  private lastAnnounced = "";
  private announceSoon = 0;
  constructor(root: HTMLElement, stage: { readonly twin: Twin }, signal: AbortSignal) {
    const [{ place }, home] = [this, document.createElement("div")];
    [this.stage, this.twin] = [stage, stage.twin];
    this.notes = [...notesIn(this.twin.part, this.listAt)];
    this.known = new Set(this.notes.map(plain));
    newsIn(this.twin.part, this.listAt, this.held);
    this.wrong = this.wrongNow();
    place.setAttribute("role", "log");
    place.setAttribute("aria-live", "polite");
    place.setAttribute("aria-relevant", "additions");
    // On paper, whatever stands beside the page would get a place there.
    home.style.cssText =
      "position:absolute!important;height:1px!important;width:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
    home.attachShadow({ mode: "closed" }).append(place);
    root.append(home);
    signal.addEventListener("abort", () => {
      clearTimeout(this.soon);
      clearTimeout(this.announceSoon);
      home.remove();
    });
  }
  /** Announces transient combobox status or chip removal in the page's single live region. */
  announce(words: string): void {
    const trimmed = words.trim();
    if (trimmed === "" || trimmed === this.lastAnnounced) {
      return;
    }
    this.lastAnnounced = trimmed;
    clearTimeout(this.announceSoon);
    this.announceSoon = window.setTimeout(() => {
      const line = document.createElement("div");
      line.textContent = trimmed;
      this.place.append(line);
      setTimeout(() => line.remove(), STAYS);
    }, 80);
  }
  private readonly listAt: ListAt = (part, at) => this.twin.listAt(part, at);

  /**
   * Somebody comes from this field and presses something, or without it, they write on. When a press empties the field, its words
   * are away, and nobody has to hear their own when those come back.
   */
  press(field?: FieldElement): void {
    const words = field?.value.trim();
    if (this.draft?.same) {
      // The words from before still stand there. So nobody has sent them, and somebody else has said the same.
      this.hear([this.draft.same]);
      this.wait();
    }
    this.draft = field && words ? { field, words } : undefined;
  }
  /** The page has changed. `isOwn` says that all of it belongs to a press. */
  look(isOwn: boolean): void {
    const { twin } = this.stage;
    const { draft, held, known, listAt } = this;
    const now = performance.now();
    this.sent = this.sent.filter(({ until }) => now < until);
    if (draft?.field.value === "") {
      this.sent = [...this.sent, { words: draft.words, until: now + AWAY }];
      this.draft = undefined;
    }
    const news = newsIn(twin.part, listAt, held);
    if (twin === this.twin) {
      this.hear(news.filter((come) => !this.isMine(come) && !isOwn).map(messageOf));
    } else {
      // On another page, nobody has written anything yet.
      [this.twin, this.messages] = [twin, []];
    }
    const own = this.sent.at(-1);
    if (own && draft?.same && !this.draft) {
      // Now the field is empty. One that has come together with that is their own, and otherwise, it's the one from before.
      this.hear(own.id === undefined ? [] : [draft.same]);
      own.id ??= draft.same.id;
    }
    this.fault();
    this.notes = [...notesIn(twin.part, listAt)];
    const there = new Set(this.notes.map(plain));
    for (const note of known) {
      if (!there.has(note)) {
        known.delete(note);
      }
    }
    this.wait();
  }
  private wrongNow(): ReadonlyMap<Part, readonly Words[]> {
    const { part } = this.twin;
    return new Map(part.list.hasMistakes ? mistakesIn(part, this.listAt) : []);
  }
  /** Finds what has gone wrong since somebody looked last. In a page or a row that has only come now, it was so before. */
  private fault(): void {
    const { wrong } = this;
    this.wrong = this.wrongNow();
    const isIn = (all: readonly Words[] = [], [name, words]: Words): boolean =>
      all.some(([one, said]) => one === name && said === words);
    const news = [...this.wrong].flatMap(([part, all]) => {
      const before = wrong.get(part);
      return before ? all.filter((one) => !isIn(before, one)) : [];
    });
    this.faults = [
      ...this.faults.filter(({ says }) => isIn(this.wrong.get(says[2]), says)),
      ...news.map((says) => ({ says, isHere: this.isIn(says) })),
    ];
  }
  /** Whether somebody is in the field of such a text right now. */
  private isIn([, , part, at]: Words): boolean {
    const { field = -1 } = part.list.cells[at] ?? {};
    return this.twin.elementAt(part, field).matches(":focus-within");
  }
  /** Whoever has gone into that field since then has heard all about it. And whoever was in there knows which one it is. */
  private aboutFault({ says, isHere }: Fault): readonly string[] {
    const [, , part, at] = says;
    const field = part.list.cells[part.list.cells[at]?.field ?? -1];
    if (this.isIn(says)) {
      return isHere ? [this.seen(says)] : [];
    }
    return [field ? heardName(part, field) : "", this.seen(says)];
  }
  private hear(all: readonly Message[]): void {
    this.messages = [...this.messages, ...all].slice(-MOST);
  }
  /** Whether somebody has written this themselves. It may only come once a server has it, and then once more by another id. */
  private isMine(come: Come): boolean {
    const { part, at, list, number } = come;
    const cell = part.list.cells[at];
    const beside = cell ? besideOf(part, this.listAt, cell) : [];
    const isThere = (id?: Id): boolean =>
      id !== undefined && beside.some((one) => one.numberOf(id) >= 0);
    // One hears no marks, and somebody has typed them all the same.
    const says = this.wordsOf(list, number).flatMap((one) => [one[1].trim(), typedOf(one).trim()]);
    const own = this.sent.find(({ words, id }) => says.includes(words) && !isThere(id));
    if (own) {
      own.id = idOf(list.all[number] ?? null);
      return true;
    }
    const { draft } = this;
    if (!draft || draft.same || !says.includes(draft.words)) {
      return false;
    }
    // Some come back before code has emptied the field. Nobody knows that yet.
    draft.same = messageOf(come);
    return true;
  }

  private wait(): void {
    const left = this.left().join("\n");
    if (left !== this.waiting) {
      this.waiting = left;
      clearTimeout(this.soon);
      if (left !== "") {
        this.soon = window.setTimeout(() => this.say(), QUIET);
      }
    }
  }
  private say(): void {
    const { known, messages, notes, place } = this;
    for (const words of this.left()) {
      const line = document.createElement("div");
      line.textContent = words;
      place.append(line);
      setTimeout(() => line.remove(), STAYS);
    }
    notes.forEach((note) => known.add(plain(note)));
    for (const message of messages) {
      this.nowIn(message).forEach((one) => message.said.set(one[0], [one[1], typedOf(one)]));
    }
    [this.waiting, this.faults] = ["", []];
  }
  private left(): readonly string[] {
    const notes = this.notes.filter((note) => !this.known.has(plain(note)));
    const all = [
      ...this.faults.map((one) => this.aboutFault(one)),
      ...notes.map((note) => note.map((one) => this.seen(one))),
      ...this.messages.map((one) => this.restOf(one)),
    ];
    return all.map(sentenceOf).filter((words) => words !== "");
  }
  /** What somebody has added to it since one has heard it. */
  private restOf({ said, ...message }: Message): readonly string[] {
    return this.nowIn(message).flatMap((one) => {
      const [name, words] = one;
      const [before, typed] = said.get(name) ?? ["", ""];
      const added = addedTo(before, words, typedOf(one).startsWith(typed));
      return (added === words ? this.seen(one) : added) || [];
    });
  }
  /** On a page that somebody translates, one hears what a translator has made of these words. */
  private seen([, words, part, at]: Words): string {
    const { twin } = this;
    return (twin.isForeign && twin.elementAt(part, at)?.textContent) || words;
  }
  private nowIn({ home: { part, at }, id }: Pick<Message, "home" | "id">): readonly Words[] {
    const list = this.twin.listAt(part, at);
    return list ? this.wordsOf(list, list.numberOf(id)) : [];
  }
  private wordsOf(list: List, number: number): readonly Words[] {
    try {
      const row = list.rowAt(number);
      return row ? [...wordsIn(row, this.listAt)] : [];
    } catch {
      // An item that nobody expected. The page has said so when it made that row.
      return [];
    }
  }
}
/** The words of a box as somebody has typed them, with their marks. */
const typedOf = ([, words, part, at]: Words): string => part.marks[at]?.typed ?? words;
const messageOf = ({ part, at, list, number }: Come): Message => ({
  home: { part, at },
  id: idOf(list.all[number] ?? null),
  said: new Map(),
});
/** What only counts on is the same note, also with a number such as 0.5 or 1,000. */
const plain = (note: Note): string =>
  sentenceOf(note.map(([, words]) => words)).replaceAll(NUMBER, "0");
const NUMBER = /\p{N}+([.,:’'\u00a0\u202f]\p{N}+)*/gu;
