// Random hands, keys and windows on a walk, while somebody else draws as fast as they can. They find what nobody thinks of:
// whatever has happened, once it all rests, one sees what the step says.
import { beforeEach, expect, it, vi } from "vitest";
import { isInSight, type Thing } from "#board/framing";
import { pathOf } from "#board/lay";
import { Dice } from "#board/robot";
import { FRONT, TURNS } from "#board/turn";
import { ALL, type Moment, momentAt, type Step, stepsOf } from "#board/walk";
import type { Beside } from "#board/wire";
import type { Change } from "#bones/act";
import { arrowName } from "#bones/address";
import { writtenIn } from "#bones/shown-as";
import { entries } from "#bones/tree";
import type { Surface } from "#web/board/surface";
import { clock, newWindow, type Places, type Walked, walkOn, WHEEL } from "#web/board/walk-fixture";

vi.setConfig({ testTimeout: 60_000 });

const TEXT = `Ada: screen, 390 x 844
  Head: same as Bar
  List: rest, scrolls
    Row: 60 high, only in filled, many
    Hint: text "Nobody has written yet", only in empty
  Write: row
    Send: button "Send"
  No connection: 320 wide, over Ada, middle
    Again: button "Try again"
Server: row, 630 wide
  Door: service, 190 wide, 96 high
  Database: database, 190 wide, 96 high
Ben: screen, 390 x 844
  Head: same as Bar
  Card: 200 high
    Save: button
Desk: screen, 1280 x 800
  Side: 280 wide
    Links: 300 high
Bar: row, 390 wide
  Name: title "Name", rest
  Menu: button "Menu"
Send -> Door: sends
Door -> Database: writes it down
Database -> Ben.Card: tells
`;
const PLACES: Places = {
  ...{ Ada: [0, 0], Server: [500, 640], Ben: [1250, 0], Desk: [0, 1200], Bar: [0, 2400] },
};
const NAMES = [
  "Ada",
  "Server",
  "Ben",
  "Desk",
  "Bar",
  "Ada.Write",
  "Ada.Write.Send",
  "Ada.Head.Menu",
];
const MORE = ["Ada.List.empty", "Ada.List.filled", "Ada.No connection", "Server.Door", "Ben.Card"];
const ARROWS = ["Ada.Write.Send -> Server.Door", "Server.Database -> Ben.Card"];
const WINDOWS = ["1400 900", "900 600", "390 844", "320 568", "844 390"];

const some = (dice: Dice, all: readonly string[]): readonly string[] =>
  Array.from({ length: dice.below(3) }, () => dice.pick(all));
const anyStep = (dice: Dice, n: number, id = `s${n}`): Step => ({
  ...{ id, n, says: dice.next() < 0.1 ? "" : `Step ${id}` },
  ...(dice.next() < 0.7 && { shows: some(dice, [...NAMES, ...MORE, ...ARROWS]) }),
  ...(dice.next() < 0.6 && { looks: dice.next() < 0.3 ? [ALL] : some(dice, [...NAMES, ...MORE]) }),
});

const TOUCH = { pointerType: "touch" };
type Doing = Readonly<Record<string, () => unknown>>;
/** Somebody else at the board. */
function other(walked: Walked, dice: Dice): Doing {
  const { surface, wire } = walked;
  const ben = wire.seat({ id: "ben", name: "Ben" });
  let count = 0;
  const send = (changes: readonly Change[], beside?: Beside): Promise<unknown> => {
    count += 1;
    // It's right for the drawing as it is, so nobody has to fit anything in.
    const at = surface.copy.n;
    return ben.send({ id: `x${count}`, page: ben.page, at, changes, ...(beside && { beside }) });
  };
  const box = (): string => dice.pick(entries(surface.copy.shown))?.path ?? "Ada";
  const page = (): string => dice.pick(surface.sheets.all)?.name ?? "Ada";
  const spot = (): readonly [number, number] => [dice.from(-2000, 3000), dice.from(-2000, 3000)];
  return {
    renames: () => send([{ do: "rename", box: box(), name: `Box ${count}` }]),
    removes: () => send([{ do: "remove", box: box() }]),
    adds: () => send([{ do: "add", into: page(), box: { name: `New ${count}`, high: 80 } }]),
    carries: () => send([], { places: { [page()]: spot() } }),
    "says more": () => {
      const { id, says, ...step } = anyStep(dice, dice.from(0, 9), `t${count}`);
      return send([], { notes: [{ id, says, step }] });
    },
    "says less": () => {
      const { id } = dice.pick(stepsOf(surface.copy.notes.values())) ?? { id: "none" };
      return send([], { notes: [{ id, says: null }] });
    },
  };
}
/** Whoever walks. */
function own({ surface, walk, pass, say, pull, click, size }: Walked, dice: Dice): Doing {
  const at = (): readonly [number, number] => [dice.from(100, 280), dice.from(50, 300)];
  return {
    next: () => walk.next(),
    "next, three times": () => [1, 2, 3].forEach(() => (walk.next(), pass(dice.below(8)))),
    back: () => walk.back(),
    goes: () => walk.go(dice.below(9) - 1, dice.next() < 0.2),
    "goes on": () => surface.ears.turnStep?.(0),
    leaves: () => walk.leave(),
    clicks: () => click(),
    "clicks right": () => click({ button: 2 }),
    taps: () => click(TOUCH),
    swipes: () => pull(at(), at(), TOUCH, 1 + dice.below(8)),
    pulls: () => pull(at(), at(), dice.next() < 0.3 ? { button: 2 } : {}),
    rolls: () => say("wheel", ...at(), { deltaX: 0, deltaY: dice.from(-300, 300), deltaMode: 0 }),
    pinches: () => {
      say("pointerdown", ...at(), TOUCH);
      pass(dice.below(4));
      say("pointerdown", ...at(), { ...TOUCH, pointerId: 2 });
      say("pointermove", ...at(), { ...TOUCH, pointerId: 2 });
      pass(dice.below(4));
      say("pointerup", ...at(), { ...TOUCH, pointerId: 2 });
      say("pointerup", ...at(), TOUCH);
    },
    turns: () => surface.turnTo(dice.pick([FRONT, FRONT, ...TURNS])),
    waits: () => pass(dice.below(30)),
    "takes another window": () => {
      const [wide = 0, high = 0] = dice.pick(WINDOWS).split(" ").map(Number);
      size(wide, high);
    },
    picks: () => walk.isOn || surface.pick(dice.pick(entries(surface.copy.shown))?.path),
    chooses: () =>
      walk.isOn || surface.choose("Ada.List", dice.pick(["empty", "filled", undefined])),
    "takes back": () => surface.undo(),
  };
}

/** Whether a later step brings this, or something around it on its page. In a part, a box can also have its address there. */
const isAway = ({ copy }: Surface, later: ReadonlySet<string>, path: string): boolean =>
  later.size > 0 &&
  path.split(".").some((_, k, all) => {
    const around = all.slice(0, k + 1).join(".");
    return later.has(around) || later.has(writtenIn(copy.shown, around) ?? around);
  });
type Inside = { readonly thingsOf: (names: readonly string[], moment: Moment) => readonly Thing[] };
const isAlike = (one: unknown, two: unknown): boolean =>
  JSON.stringify(one) === JSON.stringify(two);
/** What isn't as it has to be, once everything rests. */
function wrongIn(walked: Walked): readonly string[] {
  const { surface, walk, pass } = walked;
  const { copy, view, goal, tools } = surface;
  const steps = stepsOf(copy.notes.values());
  const moment = walk.isOn ? momentAt(copy.shown, steps, walk.at) : undefined;
  const { x, y, zoom } = view;
  const has: Readonly<Record<string, boolean>> = {
    "it never rests": goal !== undefined,
    "no view": ![x, y, zoom].every(Number.isFinite) || zoom < 0.001 || zoom > 10,
    "other steps": !isAlike(steps, walk.steps),
    [`at ${walk.at}`]: walk.at < 0 || walk.at >= Math.max(1, steps.length),
    "who draws": surface.canDraw === walk.isOn,
    "another tool": (tools.now.does === "walk") !== walk.isOn,
    "other states": moment !== undefined && !isAlike([...moment.states], [...surface.states]),
    "out of sight": moment !== undefined && isOutOfSight(walked, moment),
    "no whole ring": moment?.marks !== undefined && walk.ring < 1,
    "half an arrow": copy.shown.arrows.some((one) => walk.drawnOf(arrowName(one)) < 1),
    "it goes on without a reason": pass() > 0,
  };
  const wrong = Object.entries(has).flatMap(([what, isWrong]) => (isWrong ? [what] : []));
  return [...wrong, ...wrongBoxes(surface, moment?.later ?? new Set())];
}
/** The boxes that are there too early, or missing. */
const wrongBoxes = (surface: Surface, later: ReadonlySet<string>): readonly string[] =>
  surface.sheets.all.flatMap(({ glide: { goal, part } }) =>
    goal.page.cells.flatMap(({ at }) => {
      const path = pathOf(goal.page, at);
      const waits = isAway(surface, later, path);
      const isRight = part.isThere[at] === (goal.part.isThere[at] === true && !waits);
      return isRight ? [] : [`${path} is ${waits ? "there already" : "missing"}`];
    }),
  );
/** Whether one doesn't see what the step looks at, although one could. From the side, all of it is somewhere else. */
function isOutOfSight({ surface, walk }: Walked, moment: Moment): boolean {
  const { pane, view, camera } = surface;
  const things = (walk as unknown as Inside).thingsOf(moment.looks, moment);
  const isSeen = isInSight(pane, view, things) || !isInSight(pane, walk.viewOf(walk.at), things);
  return !isSeen && !walk.hasLeft && !camera;
}

beforeEach(() => {
  clock.time = 0;
  vi.stubGlobal("WheelEvent", WHEEL);
  vi.spyOn(performance, "now").mockImplementation(() => clock.time);
});
it.each([1, 2, 3, 4])("shows what each step says, whatever has happened (%i)", async (part) => {
  let count = 0;
  for (let seed = part * 1000; seed < part * 1000 + 40; seed++) {
    vi.stubGlobal("window", newWindow());
    const dice = new Dice(seed);
    const steps = Array.from({ length: 1 + dice.below(7) }, (_, k) => anyStep(dice, k));
    const walked = walkOn(TEXT, PLACES, steps);
    const all = Object.entries({ ...own(walked, dice), ...other(walked, dice) });
    const done: string[] = [];
    for (let k = 0; k < 40; k++) {
      const [name, does] = dice.pick(all);
      done.push(`${name}${walked.walk.isOn ? "" : " (off)"}`);
      // oxlint-disable-next-line no-await-in-loop -- One after the other, as people do it.
      await does();
      // Whatever it is, there is a picture of it before the next one.
      walked.pass(1);
      if (dice.next() < 0.6) {
        walked.pass();
        expect(wrongIn(walked), `${seed}: ${done.join(", ")}`).toEqual([]);
        count += 1;
      }
    }
  }
  expect(count).toBeGreaterThan(500);
});
