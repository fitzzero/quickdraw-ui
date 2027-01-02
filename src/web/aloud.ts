// Whoever can't see a page hears what comes by itself: a note on top of it, and what others write in a chat. A screen reader
// only says what comes into a place that it knows already. So each page has one from the beginning, and nobody sees it. It
// stands in a tree of its own that is closed. So whoever looks for "Saved" on the page, as a test does, only finds the note.
import {
  addedTo,
  besideOf,
  type Come,
  hasReadIn,
  type Held,
  type ListAt,
  mistakesIn,
  newsIn,
  noteRootsIn,
  readsIn,
  sentenceOf,
  type SpokenNote,
  spokenNotesIn,
  type Words,
  wordsIn,
} from "#engine/aloud";
import { handsOf, type Part } from "#engine/given";
import { heardName } from "#engine/heard";
import { type Id, idOf, type List } from "#engine/list";
import type { FieldElement } from "#web/focus";
import type * as Read from "#web/read";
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
/** What Aloud needs of the player stage. */
interface Stage {
  readonly twin: Twin;
  readonly update: () => void;
}

type KnownSpots = WeakMap<Part, Map<number, string>>;
const isKnownSpot = (known: KnownSpots, { part, at, words }: SpokenNote): boolean =>
  known.get(part)?.get(at) === plain(words);
function markKnownSpot(known: KnownSpots, { part, at, words }: SpokenNote): void {
  const spots = known.get(part) ?? new Map<number, string>();
  spots.set(at, plain(words));
  known.set(part, spots);
}
function syncKnown(
  known: KnownSpots,
  prev: readonly SpokenNote[],
  next: readonly SpokenNote[],
  carried: ReadonlySet<string> | undefined,
): void {
  if (carried) {
    next.forEach((note) => carried.has(plain(note.words)) && markKnownSpot(known, note));
    return;
  }
  const active = new Map<Part, Set<number>>();
  for (const { part, at } of next) {
    const spots = active.get(part) ?? new Set<number>();
    spots.add(at);
    active.set(part, spots);
  }
  for (const { part, at } of prev) {
    if (!active.get(part)?.has(at)) {
      known.get(part)?.delete(at);
    }
  }
}

/** Lazy-loaded `onRead` clock module, shared across pages once fetched. */
let readMod: typeof Read | undefined;
let readComing: Promise<typeof Read | undefined> | undefined;
/** Loads `#web/read` once at a time (so Safari never fetches twice) and handles Vite's silent preload failure. */
async function fetchRead(): Promise<typeof Read | undefined> {
  readComing ??= import("#web/read");
  try {
    const loaded = await readComing;
    readMod = loaded?.createReadClock ? loaded : undefined;
  } catch {
    readMod = undefined;
  } finally {
    readComing = undefined;
  }
  return readMod;
}

type ReadSince = ReadonlyMap<HTMLElement, readonly [words: string, at: number]>;

function makeReadState(
  stage: Stage,
  listAt: ListAt,
  seen: (one: Words) => string,
  hasAny: boolean,
  since: ReadSince | undefined,
): Read.ReadState {
  const { twin } = stage;
  const targets: Read.ReadTarget[] = [];
  if (hasAny) {
    for (const spot of readsIn(twin.part, listAt, seen)) {
      const element = twin.elementAt(spot.part, spot.at);
      if (!element) {
        continue;
      }
      const { part, at } = spot;
      const prior = since?.get(element);
      targets.push({
        element,
        words: spot.words,
        time: spot.time,
        isNote: spot.isNote,
        since: prior?.[0] === spot.words ? prior[1] : undefined,
        fire: () => {
          if (stage.twin !== twin || part.number < 0 || part.isThere[at] !== true) {
            return;
          }
          handsOf(stage.twin.givenTo({ part, at })).onRead?.();
          stage.update();
        },
      });
    }
  }
  const noteElements =
    targets.length > 0
      ? [...noteRootsIn(twin.part, listAt)]
          .map(([part, at]) => twin.elementAt(part, at))
          .filter(Boolean)
      : [];
  const frontDialog = twin.dialogs.filter((dialog) => dialog.open && dialog.isConnected).at(-1);
  return { targets, noteElements, frontDialog };
}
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
  private readonly root: HTMLElement;
  private readonly stage: Stage;
  private readonly signal: AbortSignal;
  private twin: Twin;
  /** The notes and transient buttons on the page right now, and what each spot has already said. */
  private notes: readonly SpokenNote[];
  private known = new WeakMap<Part, Map<number, string>>();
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
  private clock: Read.ReadClock | undefined;
  private readSince: Map<HTMLElement, readonly [string, number]> | undefined;
  private readFlags = 0;
  constructor(root: HTMLElement, stage: Stage, signal: AbortSignal) {
    const [{ place }, home] = [this, document.createElement("div")];
    [this.root, this.stage, this.signal, this.twin] = [root, stage, signal, stage.twin];
    this.notes = [...spokenNotesIn(this.twin.part, this.listAt)];
    this.notes.forEach((note) => markKnownSpot(this.known, note));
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
      this.readSince = undefined;
      home.remove();
    });
    this.syncReads();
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
    const { draft, held, listAt } = this;
    const now = performance.now();
    this.sent = this.sent.filter(({ until }) => now < until);
    if (draft?.field.value === "") {
      this.sent = [...this.sent, { words: draft.words, until: now + AWAY }];
      this.draft = undefined;
    }
    const news = newsIn(twin.part, listAt, held);
    const isNewTwin = twin !== this.twin;
    const carried = isNewTwin
      ? new Set(
          this.notes
            .filter((note) => isKnownSpot(this.known, note))
            .map((note) => plain(note.words)),
        )
      : undefined;
    if (isNewTwin) {
      // On another page, nobody has written anything yet.
      [this.twin, this.messages, this.known] = [twin, [], new WeakMap()];
    } else {
      this.hear(news.filter((come) => !this.isMine(come) && !isOwn).map(messageOf));
    }
    const own = this.sent.at(-1);
    if (own && draft?.same && !this.draft) {
      // Now the field is empty. One that has come together with that is their own, and otherwise, it's the one from before.
      this.hear(own.id === undefined ? [] : [draft.same]);
      own.id ??= draft.same.id;
    }
    this.fault();
    const prev = this.notes;
    this.notes = [...spokenNotesIn(this.twin.part, this.listAt)];
    syncKnown(this.known, prev, this.notes, carried);
    this.wait();
    this.syncReads();
  }
  private recordReadSince(): void {
    const { twin } = this.stage;
    const next = new Map<HTMLElement, readonly [string, number]>();
    const now = performance.now();
    for (const spot of readsIn(twin.part, this.listAt, (one) => this.seen(one))) {
      const element = twin.elementAt(spot.part, spot.at);
      if (!element) {
        continue;
      }
      const prior = this.readSince?.get(element);
      next.set(element, prior?.[0] === spot.words ? prior : [spot.words, now]);
    }
    this.readSince = next;
  }
  private syncReads(): void {
    if (this.signal.aborted) {
      return;
    }
    const hasAny = hasReadIn(this.stage.twin.part, this.listAt);
    if (!hasAny && !this.clock) {
      this.readSince = undefined;
      return;
    }
    if (!readMod) {
      this.recordReadSince();
      if ((this.readFlags & 1) === 0) {
        this.readFlags |= 1;
        void fetchRead().then((loaded) => {
          this.readFlags &= ~1;
          if (this.signal.aborted) {
            return;
          }
          if (loaded) {
            this.syncReads();
          } else if ((this.readFlags & 2) === 0) {
            this.readFlags |= 2;
            const retry = (): void => {
              if (!readMod && !document.hidden) {
                this.syncReads();
              }
            };
            window.addEventListener("online", retry, { signal: this.signal });
            document.addEventListener("visibilitychange", retry, { signal: this.signal });
          }
        });
      }
      return;
    }
    this.clock ??= readMod.createReadClock(this.root, this.signal, () => this.stage.update());
    const since = this.readSince;
    this.readSince = undefined;
    this.clock.sync(makeReadState(this.stage, this.listAt, (one) => this.seen(one), hasAny, since));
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
    const { messages, notes, place } = this;
    for (const words of this.left()) {
      const line = document.createElement("div");
      line.textContent = words;
      place.append(line);
      setTimeout(() => line.remove(), STAYS);
    }
    notes.forEach((note) => markKnownSpot(this.known, note));
    for (const message of messages) {
      this.nowIn(message).forEach((one) => message.said.set(one[0], [one[1], typedOf(one)]));
    }
    [this.waiting, this.faults] = ["", []];
  }
  private left(): readonly string[] {
    const notes = this.notes.filter((note) => !isKnownSpot(this.known, note));
    const all = [
      ...this.faults.map((one) => this.aboutFault(one)),
      ...notes.map(({ words }) => words.map((one) => this.seen(one))),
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
