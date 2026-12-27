// The seam between a board, a page and a server. Everything here runs without a browser or a
// clock, so a test, a server, a web page and iOS all speak the same words.
import { Room } from "#board/room";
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

/** A sentence on the board, or what somebody says or asks at a box. */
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
   * It's a question, and stands at its box until somebody answers. An answer is one stroke: it takes the question away
   * and says something at the same box. When a stroke only takes the question away, nobody has answered. Only agents
   * ask, and what one of them says without `by` is always a question.
   */
  readonly asks?: true;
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

/** The whole board. It comes first, and again after every reconnect. */
export interface Start {
  readonly n: number;
  readonly text: string;
  readonly beside: Beside;
  /** The stroke from which every rename and move is still in `moved`. */
  readonly since?: number;
  readonly moved?: readonly MovedStroke[];
  /** Ids of the last few dozen strokes, ending at `n`. */
  readonly done?: readonly string[];
  /** Each run of the room, `[n, id]`, so a board that went back after a crash is noticed. */
  readonly runs?: readonly (readonly [at: number, id: string])[];
}

/** What a hand is doing right now. Nobody keeps it. A hand with nothing in it (`{}`) means that this page has gone. */
export interface Hand {
  readonly at?: readonly [x: number, y: number];
  readonly box?: string;
  readonly does?: "draws" | "carries" | "types" | "looks" | "thinks" | "waits";
  readonly draft?: readonly [x: number, y: number, wide: number, high: number];
  readonly words?: string;
}

/** The board's only door to the outside. An app writes it once. */
export interface Wire {
  /** The name of this open page. Its strokes, its hand and its undo go by it. */
  readonly page: string;
  /** The whole board first, and again each time the line is back. After that every stroke, in order. */
  follow(heard: (item: Start | Stroke) => void): () => void;
  /**
   * What the server said. Without `n`, it's refused for good. It rejects when nobody knows whether the stroke
   * has arrived. Then the whole board has to come once more through `follow`. After that the board sends the
   * same stroke again, with the same `id`.
   */
  send(sent: Sent): Promise<{ n?: number; isTaken?: true; wrong: readonly string[] }>;
  /** At most 20 a second. */
  hand(hand: Hand): void;
  /** Hears other hands, and `{ by, page }` with nothing else in it when a page has gone. */
  hands(heard: (hand: Hand & { by: Who; page: string }) => void): () => void;
  /** Whether the line is up and whether one may draw, now and each time that changes. Without it, both are so. */
  line?(heard: (line: { readonly isUp: boolean; readonly canDraw: boolean }) => void): () => void;
}

const ME: Who = { id: "alone", name: "You" };

/** A board without a server. */
export interface Alone extends Wire {
  /** The same board for somebody else, such as an agent that asks something. */
  readonly seat: (who: Who) => Wire;
}
/**
 * A board without a server, for the lab and for tests. It begins with a text, or with what somebody has kept
 * of another one: whoever follows it hears all of it first.
 */
export function alone(start: string | Start = ""): Alone {
  const room = new Room(typeof start === "string" ? { n: 0, text: start, beside: {} } : start);
  const ears = new Set<(item: Start | Stroke) => void>();
  const handEars = new Set<(hand: Hand & { by: Who; page: string }) => void>();
  const seat = (who: Who): Wire => wireOf(room, who, ears, handEars);
  return { ...seat(ME), seat };
}
function wireOf(
  room: Room,
  who: Who,
  ears: Set<(item: Start | Stroke) => void>,
  handEars: Set<(hand: Hand & { by: Who; page: string }) => void>,
): Wire {
  const page = `p${Math.random().toString(36).slice(2, 8)}`;
  return {
    page,
    follow(heard) {
      ears.add(heard);
      heard(room.start());
      return () => {
        ears.delete(heard);
      };
    },
    send(sent) {
      const before = room.n;
      const { stroke, isTaken, wrong } = room.take(sent, who);
      if (stroke && stroke.n > before) {
        for (const ear of [...ears]) {
          ear(stroke);
        }
      }
      return Promise.resolve({
        ...(stroke && { n: stroke.n }),
        ...(isTaken && { isTaken }),
        wrong,
      });
    },
    hand(current) {
      room.hold(current, who, page);
      const shown = { ...current, by: who, page };
      for (const ear of [...handEars]) {
        ear(shown);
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
