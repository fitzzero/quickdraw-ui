// The seam between a board, a page and a server. Everything here runs without a browser or a
// clock, so a test, a server, a web page and iOS all speak the same words.
import type { Span } from "#board/rect";
import { Room } from "#board/room";
import { isNewer, KNOWS, LOAD_AGAIN, type Newer, shownOf } from "#board/stored";
import { TalkRoom } from "#board/talk-room";
import type { Turn } from "#board/turn";
import type { Change } from "#bones/act";

export interface Who {
  readonly id: string;
  readonly name: string;
  readonly isAgent?: true;
}

/** Places and remarks. `null` takes one away. */
export interface Beside {
  /** By the address of a page. */
  readonly places?: Record<string, readonly [x: number, y: number] | null>;
  readonly notes?: readonly Note[];
}

/**
 * A sentence on the board, or what the drawing itself says at a box, for whoever builds it one day. What people and
 * agents say to each other is in a `Thread`.
 */
export interface Note {
  readonly id: string;
  /** `null` takes it away. */
  readonly says: string | null;
  /** The address of the box that it's about. */
  readonly on?: string;
  /** The place of a sentence on the board itself. */
  readonly at?: readonly [x: number, y: number];
  /**
   * Who says it. A `Room` writes the name of whoever has sent the stroke, whatever a person's page says here. Only an
   * agent's stroke can have another one, such as "Ada, in the chat".
   */
  readonly by?: string;
  /**
   * It's a question, as older boards can have one. It stands at its box until somebody answers. An answer is one stroke:
   * it takes the question away and says something at the same box. When a stroke only takes the question away, nobody has
   * answered. Today, an agent asks with a `Word` in a thread.
   */
  readonly asks?: true;
  /** It's one step of the walk through the drawing. Then it stands at no box and at no place. */
  readonly step?: NoteStep;
}
/** What appears with a step, and what the view looks at. */
export interface NoteStep {
  /** Its place among the others. A new one gets a number between those of its neighbors. */
  readonly n: number;
  /** Boxes, a state such as "Home.List.empty", or an arrow such as "Home.Save -> Done", by whole addresses. */
  readonly shows?: readonly string[];
  /** Boxes. "" is the whole board. */
  readonly looks?: readonly string[];
}

/** What a hand or an agent does in one go, on its way to the server. */
export interface Sent {
  readonly id: string;
  /** Which open page it came from, or which agent. Undo goes by it. */
  readonly page: string;
  /** The last stroke it knew. */
  readonly at: number;
  /** Exact addresses. */
  readonly changes: readonly Change[];
  readonly beside?: Beside;
  readonly undoes?: string;
  /**
   * All of it, or nothing. Without this, what can't be done any more is left out, because somebody else has
   * drawn meanwhile.
   */
  readonly whole?: true;
}

/** The same for everybody, in the server's order and as it was done. */
export interface Stroke extends Omit<Sent, "at" | "whole"> {
  readonly n: number;
  readonly by: Who;
}

/** One kept stroke that renamed or moved a box, so a page coming back can follow what it missed. */
export interface MovedStroke {
  readonly n: number;
  readonly page: string;
  readonly moved: Readonly<Record<string, string>>;
}

/** What the server says to a stroke. */
export interface Answer {
  /** Its place in the order of all. Without it, nothing of the stroke was done, and that's for good. */
  readonly n?: number | undefined;
  /** A name in it was taken. The page draws the box again, with the next free one. */
  readonly isTaken?: true | undefined;
  /** All that's wrong is that a box isn't there any more. One sees that, so nobody has to read it. */
  readonly isGone?: true | undefined;
  /** What couldn't be done, and why. It's for people and agents, and says it in other words one day. */
  readonly wrong: readonly string[];
}

/** The whole board. It comes first, and again after every reconnect. */
export interface Start {
  readonly n: number;
  readonly text: string;
  readonly beside: Beside;
  /**
   * Which words the board can have in it, as a number. An older version that knows fewer leaves it alone. Without one, the
   * board is older than this number, or somebody has written the text.
   */
  readonly words?: number;
  /**
   * The board as it came when a `Room` couldn't read all of it. That isn't in `text` any more, so it stays here until
   * somebody has looked at it and leaves this out.
   */
  readonly original?: Pick<Start, "text" | "beside">;
  /** The stroke from which every rename and move is still in `moved`. */
  readonly since?: number;
  readonly moved?: readonly MovedStroke[];
  /** Ids of the last few dozen strokes, ending at `n`. */
  readonly done?: readonly string[];
  /** Which page one of these is from, by its `n`, when the id itself doesn't begin with that page. */
  readonly from?: Readonly<Record<string, string>>;
  /** Each run of the room, `[n, id]`, so a board that went back after a crash is noticed. */
  readonly runs?: readonly (readonly [at: number, id: string])[];
}

/** What a hand is doing right now. Nobody keeps it. A hand with nothing in it (`{}`) means that this page has gone. */
export interface Hand {
  readonly at?: readonly [x: number, y: number];
  /**
   * On which box `at` is, or "" for the board itself: from the side, one sees that beside a page that floats. Without it,
   * nobody knows, or the page is older than this.
   */
  readonly on?: string;
  readonly box?: string;
  readonly does?: "draws" | "carries" | "types" | "looks" | "thinks" | "waits";
  readonly draft?: readonly [x: number, y: number, wide: number, high: number];
  /**
   * What the draft has clicked into: thin lines from one point of the board to another. One with words says how long it is,
   * such as the distance to the next page.
   */
  readonly lines?: readonly Span[];
  readonly words?: string;
  /** From which side this page looks at the board. Without it, that's the front, or the page is older than this. */
  readonly turn?: Turn;
}

/** One conversation beside the drawing. */
export interface Thread {
  readonly id: string;
  /** Its name, or else its first words. */
  readonly title: string;
  readonly by: Who;
  /**
   * The agent whose matter it is. The server gives it to one of those who are there, and only that one is woken.
   */
  readonly with?: Who;
  /** What it points at. Only whoever has the thread open sees them on the board. */
  readonly pins: readonly Pin[];
  readonly isDone?: true;
  /** For the list: how many words it has, and the newest one. */
  readonly count: number;
  readonly last?: Word;
}
export interface Pin {
  /** 1, 2, 3, in the order in which they came into the thread. The server counts, and a number never changes. */
  readonly n: number;
  /** The address of its box or page, as it's called now. Without one, it's gone. */
  readonly on?: string;
}
export interface Word {
  readonly id: string;
  readonly thread: string;
  readonly by: Who;
  /** Where it says [2], and the thread has such a pin, it means that one. */
  readonly says: string;
  /** The pins that came with it. */
  readonly pins: readonly number[];
  /** It waits for an answer. Only agents ask. */
  readonly asks?: true;
  /** By the server's clock, in milliseconds since 1970. */
  readonly when: number;
}
/** What people and agents say to each other, beside the drawing. As in a `Wire`, whatever comes later is optional. */
export interface Talk {
  /** All threads, at first and each time that one is new or has changed. The one with the newest word comes first. */
  threads(heard: (threads: readonly Thread[]) => void): () => void;
  /** The last two hundred words of one thread first, then each new one. After a break, what one has missed. */
  words(thread: string, heard: (words: readonly Word[]) => void): () => void;
  /**
   * With the id of a thread that isn't there yet, it begins one. `on` are the addresses of the boxes that it points
   * at. Rejects when it hasn't arrived, or isn't a word. The same `id` twice is one word.
   */
  say(word: {
    readonly id: string;
    readonly thread: string;
    readonly says: string;
    readonly on?: readonly string[];
  }): Promise<void>;
  change(thread: string, to: { readonly title?: string; readonly isDone?: boolean }): Promise<void>;
}

/** The board's only door to the outside. An app writes it once. So whatever comes in here later is optional. */
export interface Wire {
  /** The name of this open page. Its strokes, its hand and its undo go by it. */
  readonly page: string;
  /**
   * The whole board first, and again each time the line is back. Whoever follows again while the line is up hears the
   * whole board first as well, and the board does that once a stroke is missing. After that every stroke, in order.
   * `{ isNewer: true }` comes in the place of the board when the server is too old for it. What is none of these three,
   * a page passes over.
   */
  follow(heard: (item: Start | Stroke | Newer) => void): () => void;
  /**
   * What the server said. It rejects when nobody knows whether the stroke has arrived. Then the whole board has to
   * come once more through `follow`. After that the board sends the same stroke again, with the same `id`.
   */
  send(sent: Sent): Promise<Answer>;
  /** At most 20 a second. */
  hand(hand: Hand): void;
  /** Hears other hands, and `{ by, page }` with nothing else in it when a page has gone. */
  hands(heard: (hand: Hand & { by: Who; page: string }) => void): () => void;
  /** Whether the line is up and whether one may draw, now and each time that changes. Without it, both are so. */
  line?(heard: (line: { readonly isUp: boolean; readonly canDraw: boolean }) => void): () => void;
  /** An app that has no talk leaves it out, and then nothing of it is on the page. */
  readonly talk?: Talk;
}

const ME: Who = { id: "alone", name: "You" };

/** A board without a server. */
export interface Alone extends Wire {
  /** The same board for somebody else, such as an agent. */
  readonly seat: (who: Who) => Wire;
  /** Its threads. An agent can ask something there. */
  readonly talks: TalkRoom;
  /** The whole board right now, but for its threads, as plain data. Whoever keeps that hands it to `alone` the next time. */
  readonly start: () => Start;
}
/** What everybody at a board without a server has together. */
interface Table {
  readonly room: Room;
  /** The board as it came, when a newer version has written it. Then it stays like that. */
  readonly newer: Start | undefined;
  readonly talks: TalkRoom;
  readonly ears: Set<(item: Start | Stroke) => void>;
  readonly handEars: Set<(hand: Hand & { by: Who; page: string }) => void>;
}
/**
 * A board without a server, for the lab and for tests. It begins with a text, or with what somebody has kept
 * of another one: whoever follows it hears all of it first. `now` is a clock for what people say to each other, in
 * milliseconds since 1970. When a newer version has written what was kept, one can only look at it. Whoever keeps the board
 * again gets all of it as it was.
 */
export function alone(start: string | Start = "", now: () => number = () => 0): Alone {
  const kept = typeof start === "string" ? { n: 0, text: start, beside: {} } : start;
  const newer = isNewer(kept) ? kept : undefined;
  const room = new Room(newer ? { ...shownOf(newer), words: KNOWS } : kept, now);
  // Nobody else waits for this one.
  room.patience = Infinity;
  const talks = new TalkRoom(room, now);
  const table: Table = { room, newer, talks, ears: new Set(), handEars: new Set() };
  const seat = (who: Who): Wire => wireOf(table, who);
  return { ...seat(ME), seat, talks, start: () => newer ?? room.start() };
}
function wireOf({ room, newer, talks, ears, handEars }: Table, who: Who): Wire {
  const page = `p${Math.random().toString(36).slice(2, 8)}`;
  return {
    page,
    talk: talks.seat(who),
    follow(heard) {
      ears.add(heard);
      heard(newer ?? room.start());
      return () => {
        ears.delete(heard);
      };
    },
    send(sent) {
      if (newer) {
        return Promise.resolve({ wrong: [LOAD_AGAIN] });
      }
      const before = room.n;
      const { stroke, ...answer } = room.take(sent, who);
      if (stroke && stroke.n > before) {
        for (const ear of [...ears]) {
          ear(stroke);
        }
        talks.follow();
      }
      return Promise.resolve({ n: stroke?.n, ...answer });
    },
    hand(current) {
      const known = room.hold(current, who, page);
      if (known) {
        talks.hold(known, who, page);
        [...handEars].forEach((ear) => ear({ ...known, by: who, page }));
      }
    },
    hands(heard) {
      handEars.add(heard);
      return () => {
        handEars.delete(heard);
      };
    },
  };
}
