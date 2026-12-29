// Several people say things, delete them and take that back, all at once, and one of them lies. Everybody says who they
// are in their own words. So one sees whether the right name stands above them.
import { expect, it, vi } from "vitest";
import { Copy } from "#board/copy";
import { Dice } from "#board/robot";
import { Room } from "#board/room";
import type { Note, Sent, Stroke, Who } from "#board/wire";
import { entries } from "#bones/tree";

// It takes a second or two, and a good deal longer where a machine is slow or busy.
vi.setConfig({ testTimeout: 60_000 });

const EVE: Who = { id: "eve", name: "Eve" };
const HONEST: readonly Who[] = [
  { id: "ada", name: "Ada" },
  { id: "ben", name: "Ben" },
  { id: "cleo", name: "Cleo" },
];
const BOARD = {
  n: 0,
  text: "Shop: screen, 390 x 844\n  Save: 40 high\nIdeas: screen, 390 x 844\n  Old: 40 high\n",
  beside: {},
};
const authorOf = (says: string): string => says.split(" ")[0] ?? "";

/** An honest page. It hears of others only later, and what it does can still be on its way. */
interface Seat {
  readonly who: Who;
  readonly copy: Copy;
  readonly inbox: Stroke[];
}
class Crowd {
  readonly room = new Room(BOARD, () => 0);
  private readonly seats = HONEST.map(
    (who): Seat => ({ who, copy: new Copy(`p-${who.id}`, BOARD), inbox: [] }),
  );
  private readonly dice: Dice;
  private count = 0;

  constructor(dice: Dice) {
    this.dice = dice;
  }
  step(): void {
    const { dice } = this;
    const seat = dice.pick(this.seats);
    const kind = dice.next();
    if (kind < 0.35) {
      this.does(seat);
    } else if (kind < 0.65) {
      this.sends(seat);
    } else if (kind < 0.92) {
      const stroke = seat.inbox.shift();
      if (stroke) {
        seat.copy.hear(stroke);
      }
    } else {
      this.lies();
    }
  }
  private take(sent: Sent, who: Who): ReturnType<Room["take"]> {
    const before = this.room.n;
    const answer = this.room.take(sent, who);
    const { stroke } = answer;
    if (stroke && stroke.n > before) {
      this.seats.forEach(({ inbox }) => inbox.push(stroke));
    }
    return answer;
  }
  private sends({ who, copy, inbox }: Seat): void {
    const sent = copy.next();
    if (sent) {
      const { stroke, isTaken, wrong } = this.take(sent, who);
      if (stroke) {
        // An answer never comes before the strokes that were there first.
        inbox.splice(0).forEach((one) => copy.hear(one));
      }
      const { n } = stroke ?? {};
      copy.ack(sent.id, { ...(n !== undefined && { n }), ...(isTaken && { isTaken }), wrong });
    }
  }
  /** Says something, or something else, deletes a box with all that, gives it another name, or takes something back. */
  private does({ who, copy }: Seat): void {
    const { dice } = this;
    const paths = entries(copy.shown).map(({ path }) => path);
    if (paths.length === 0 || dice.next() < 0.35) {
      copy.undo(dice.next() < 0.3);
      return;
    }
    const [box, kind, known] = [dice.pick(paths), dice.next(), [...copy.notes.values()]];
    this.count += 1;
    const says = `${who.name} says ${this.count}`;
    if (kind < 0.25 && known.length > 0) {
      copy.make([], { notes: [{ ...dice.pick(known), says }] });
    } else if (kind < 0.55) {
      copy.make([], { notes: [{ id: `${who.id} ${this.count}`, says, on: box }] });
    } else if (kind < 0.8) {
      const isGone = ({ on = "" }: Note): boolean => on === box || on.startsWith(`${box}.`);
      const notes = known.filter(isGone).map(({ id }) => ({ id, says: null }));
      copy.make([{ do: "remove", box }], { notes });
    } else {
      copy.make([{ do: "rename", box, name: `Box ${this.count}` }]);
    }
  }
  /** Eve sends whatever she likes, with any name, and calls it an undo of anything. */
  private lies(): void {
    const { dice, room } = this;
    const [known, strokes] = [[...room.notes.values()], room.since(0)];
    this.count += 1;
    const id = known.length > 0 && dice.next() < 0.5 ? dice.pick(known).id : `eve ${this.count}`;
    const note: Note = {
      ...{ id, says: `Eve says ${this.count}`, on: dice.pick(["Shop", "Shop.Save", "Ideas"]) },
      ...{ by: dice.pick(["Ada", "Ben", "Cleo", "Helper"]) },
      ...(dice.next() < 0.3 && { asks: true }),
    };
    const undone = strokes.length > 0 ? dice.pick(strokes).stroke : undefined;
    const claim = undone && dice.next() < 0.6 ? { undoes: undone.id, page: undone.page } : {};
    const sent = { id: `a lie ${this.count}`, page: "p-eve", at: room.n, changes: [], ...claim };
    this.take({ ...sent, beside: { notes: [note] } }, EVE);
  }
}

it("above all words stands who has said them, whatever people take back at once, and whatever Eve claims", () => {
  let [back, lies] = [0, 0];
  for (let seed = 1; seed <= 200; seed++) {
    const crowd = new Crowd(new Dice(seed));
    for (let step = 0; step < 90; step++) {
      crowd.step();
      for (const { says, by, asks } of crowd.room.notes.values()) {
        const right = [authorOf(says), undefined];
        expect([by, asks], `seed ${seed}, step ${step}: ${says}`).toEqual(right);
      }
    }
    for (const { stroke, besideBack } of crowd.room.since(0)) {
      lies += stroke.by === EVE ? 1 : 0;
      // Words of somebody else that weren't there before.
      const others = stroke.beside?.notes?.filter(({ id, by = stroke.by.name }) => {
        const was = besideBack?.notes?.find((one) => one.id === id);
        return by !== stroke.by.name && was?.says === null;
      });
      back += others?.length ?? 0;
    }
  }
  // Both have happened often enough to mean something.
  expect(back).toBeGreaterThan(60);
  expect(lies).toBeGreaterThan(400);
});
