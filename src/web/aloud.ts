// Whoever can't see a page hears what comes by itself: a note on top of it, and what others write in a chat. A screen reader
// only says what comes into a place that it knows already. So each page has one from the beginning, and nobody sees it.
import {
  addedTo,
  besideOf,
  type Come,
  type ListAt,
  newsIn,
  notesIn,
  sentenceOf,
  type Words,
  wordsIn,
} from "#engine/aloud";
import { type Id, idOf, type List } from "#engine/list";
import type { FieldElement } from "#web/focus";
import type { Spot, Twin } from "#web/twin";

/** So long it's quiet before anybody hears something, in milliseconds. A note can go at once, or a message goes on. */
const QUIET = 500;
/** So long a sentence stays there. By then, every screen reader has it. */
const STAYS = 7000;
/** So many messages one hears at most, when a lot of them come at once. Those are the last ones. */
const MOST = 10;
/** And so many of one's own can be on their way to a server. */
const AWAY = 5;

/** Something that somebody else has written. */
interface Message {
  /** Its list, and its item. */
  readonly home: Spot;
  readonly id: Id;
  /** What one has heard of it, by the names of its boxes. */
  readonly said: Map<string, string>;
}
/** What somebody has written themselves. */
interface Sent {
  readonly field: FieldElement;
  /** What stood in there when they pressed something. */
  readonly words: string;
  /** The message that this has become. */
  id?: Id;
}

export class Aloud {
  /** What comes in here, one hears as soon as nothing else is said. */
  private readonly place = document.createElement("div");
  private readonly stage: { readonly twin: Twin };
  private twin: Twin;
  /** The notes on the page right now, and those that one has heard already, or that were there from the beginning. */
  private notes: readonly string[];
  private readonly known: Set<string>;
  private messages: readonly Message[] = [];
  private sent: readonly Sent[] = [];
  /** All that is still to say, as soon as it's quiet. */
  private waiting = "";
  private soon = 0;
  constructor(root: HTMLElement, stage: { readonly twin: Twin }, signal: AbortSignal) {
    const { place } = this;
    [this.stage, this.twin] = [stage, stage.twin];
    this.notes = [...notesIn(this.twin.part, this.listAt)];
    this.known = new Set(this.notes.map(plain));
    place.setAttribute("role", "log");
    place.setAttribute("aria-live", "polite");
    place.setAttribute("aria-relevant", "additions");
    // On paper, whatever stands beside the page would get a place there.
    place.style.cssText =
      "position:absolute!important;height:1px!important;width:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
    root.append(place);
    signal.addEventListener("abort", () => {
      clearTimeout(this.soon);
      place.remove();
    });
  }
  private readonly listAt: ListAt = (part, at) => this.twin.listAt(part, at);

  /** Somebody comes from this field and presses something. Nobody has to hear their own words when those come back. */
  press(field: FieldElement | undefined): void {
    const words = field?.value.trim();
    if (field && words) {
      this.sent = [...this.sent, { field, words }].slice(-AWAY);
    }
  }
  /** The page has changed. `isOwn` says that all of it belongs to a press. */
  look(isOwn: boolean): void {
    const { twin } = this.stage;
    const { listAt, known } = this;
    if (twin === this.twin) {
      const news = [...newsIn(twin.part, listAt)].filter((come) => !this.isMine(come) && !isOwn);
      const fresh = news.map(({ part, at, list, number }): Message => {
        const id = idOf(list.all[number] ?? number);
        return { home: { part, at }, id, said: new Map() };
      });
      this.messages = [...this.messages, ...fresh].slice(-MOST);
    } else {
      // On another page, nobody has written anything yet.
      [this.twin, this.messages] = [twin, []];
    }
    this.notes = [...notesIn(twin.part, listAt)];
    const now = new Set(this.notes.map(plain));
    for (const note of known) {
      if (!now.has(note)) {
        known.delete(note);
      }
    }
    this.wait();
  }
  /** Whether somebody has written this themselves. It may only come once a server has it, and then once more by another id. */
  private isMine({ part, at, list, number }: Come): boolean {
    const cell = part.list.cells[at];
    const beside = cell ? besideOf(part, this.listAt, cell) : [];
    const isThere = (id?: Id): boolean =>
      id !== undefined && beside.some((one) => one.numberOf(id) >= 0);
    const says = this.wordsOf(list, number).map(([, words]) => words.trim());
    // What still stands in the field, nobody has sent.
    const own = this.sent.find(
      ({ field, words, id }) =>
        says.includes(words) && field.value.trim() !== words && !isThere(id),
    );
    if (own) {
      own.id = idOf(list.all[number] ?? number);
    }
    return own !== undefined;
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
      this.nowIn(message).forEach(([name, words]) => message.said.set(name, words));
    }
    this.waiting = "";
  }
  private left(): readonly string[] {
    const notes = this.notes.filter((note) => !this.known.has(plain(note)));
    const messages = this.messages.map((one) => sentenceOf(this.restOf(one)));
    return [...notes, ...messages].filter((words) => words !== "");
  }
  /** What somebody has added to it since one has heard it. */
  private restOf({ said, ...message }: Message): readonly string[] {
    return this.nowIn(message).flatMap(
      ([name, words]) => addedTo(said.get(name) ?? "", words) || [],
    );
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
/** What only counts on is the same note. */
const plain = (note: string): string => note.replaceAll(/\p{N}+/gu, "0");
