// The board as this window has it: what is drawn, what is selected, and what one sees of it. Whatever hands,
// keys and the bar do goes through here.
import {
  firstView,
  lookAt,
  onBoard,
  onPane,
  type Pane,
  type Point,
  type Rect,
  reveal,
  type View,
} from "#board/view";
import {
  choose,
  followed,
  heldOf,
  idIn,
  isWords,
  nearestSeen,
  NO_STATES,
  seenAtOnce,
  seeing,
  type States,
  tidied,
  together,
  toggled,
  type Turned,
  wordsCalled,
} from "#board/at-once";
import { type Follow, Strokes } from "#board/strokes";
import { arrowAt, arrowNow, entryAt, nameIn, repeatedOn } from "#bones/address";
import type { Act, Choice, Drawn, Rule } from "#web/board/act";
import type { Library } from "#web/board/library";
import { type Looks, Sentences } from "#web/board/sentences";
import { rectOn, saysSame, type Sheet, sheetIn, Sheets } from "#web/board/sheets";
import { Tools } from "#web/board/tools";
import { type Camera, type High, Turning } from "#web/board/turning";

/** Whoever shows the board. */
export interface Ears {
  /** Something looks different now. */
  readonly wake: () => void;
  /** Something else is selected, or the drawing is another one. */
  readonly refresh: () => void;
  /** Boxes can have other addresses now. */
  readonly follow: (to: Follow) => void;
  /** Somebody has to read this. */
  readonly say: (what: string) => void;
  /** What was said for a moment isn't true any more. */
  readonly hush?: () => void;
  /** Another tool is chosen. */
  readonly turn?: () => void;
  /** Asks something, or nothing any more, because somebody goes on with something else. */
  readonly ask?: (find?: () => Asked | undefined) => void;
  /** Opens the list of all pages, or closes it. Only whoever has a bar has that. */
  readonly turnPages?: () => void;
  /** Opens or closes the editor, or goes into the name of what is selected. */
  readonly edit?: (what: "turn" | "name") => void;
  /** One step on in the walk through the drawing, one back, or to the one where somebody is or was last. */
  readonly turnStep?: (by: -1 | 0 | 1) => void;
  /** Somebody wants to try the page at this address, or hasn't said which one. */
  readonly tryPage?: (path: string | undefined) => void;
}
/** A question that one answers with one press, for as long as it's true. */
export interface Asked {
  readonly says: string;
  /** What the press does. */
  readonly does: string;
  readonly onPress: () => void;
  /** The boxes that it's about. */
  readonly paths: readonly string[];
}
/** The threads beside the drawing, as far as the board has to do with them. */
export interface Talking {
  /** Begins a thread, at this box if there is one. */
  readonly begin: (on?: string) => void;
  readonly isOpen: boolean;
  readonly close: () => void;
  /** Its panel has the focus. So all keys are for that. */
  readonly hasFocus: boolean;
  /** Somebody writes a word there right now. So a press on a box means that box, and the focus stays where it is. */
  readonly isWriting: boolean;
  /** A press on a box, or beside all of them. Says whether it was for the word that somebody writes. */
  readonly point: (on: string | undefined) => boolean;
}
/** What the board has to know about the step that one is at: a `Moment`. */
export interface Playing {
  readonly states: States;
  readonly over: string | undefined;
  /** What the view looks at. "" is the whole board. */
  readonly looks: readonly string[];
  /** What this step brings, and all that comes with a later one: boxes and arrows, by address and by name. */
  readonly news: readonly string[];
  readonly later: ReadonlySet<string>;
  /** The one box that it's about, among all others. */
  readonly marks: string | undefined;
}
/** What leads the eye to that, in this very picture: from 0, when it hasn't begun yet, to 1. */
interface Leading {
  /** So far the ring has closed around that box. */
  readonly ring: number;
  /** So much of this arrow is drawn, from its beginning. */
  readonly drawnOf: (arrow: string) => number;
}
/** Where the view is after so many milliseconds, and how fast. At the end, it's `to` itself. */
interface Flying {
  readonly to: View;
  readonly at: (time: number) => View;
  readonly speedAt: (time: number) => number;
}
/** In so many milliseconds, the view or a page does two thirds of its way. */
export const PACE = 70;
/** One of those, in the color of whoever it was, and how much one sees of that, from 0 to 1. */
export interface News extends Turned {
  readonly color: number;
  readonly share: number;
}
const SAME: Follow = (path) => path;
/** What somebody has just done: a step back, or a hand takes what is selected somewhere else right now. */
interface How {
  readonly isUndone?: boolean;
  readonly isTaken?: boolean;
}
export class Surface {
  readonly strokes: Strokes;
  readonly sheets = new Sheets();
  readonly sentences: Sentences;
  readonly ears: Ears;
  view: View = { x: 0, y: 0, zoom: 1 };
  /** Where the view is on its way to. */
  goal: View | undefined;
  /** How it gets there when somebody has to be able to follow it, and so many milliseconds of that are over. */
  private flight: Flying | undefined;
  private flown = 0;
  /** The same while it flies there, along with somebody. Then the flight moves it, picture by picture. */
  ahead: View | undefined;
  /** A hand or the wheel has just moved the view, and it hasn't rested yet. */
  isPushed = false;
  pane: Pane = { wide: 1, high: 1, top: 0, bottom: 0, side: 0 };
  /** From where one looks. */
  readonly angle = new Turning(this);
  /** What is selected: the address of a box, the number of a sentence, or the name of an arrow. Never two of them. */
  picked: string | undefined;
  noted: string | undefined;
  led: string | undefined;
  /** Or several at once: pages and sentences, or boxes of one page, by their names. There are none, or at least two. */
  several: readonly string[] = [];
  /** A finger has no Shift. So with this on, each press adds something to them, or takes it out again. */
  isAdding = false;
  /** What is below the mouse, by the same names. Or a word for a state, and what a press on it shows. */
  hovered: string | undefined;
  /** It's by its name that a page is below the mouse. That lies on the board, however high the page is. */
  isByName = false;
  turning: Turned | undefined;
  /** The box whose small sign is below the mouse. */
  sign: string | undefined;
  /** The line beside a box that is below the mouse. */
  rule: Rule | undefined;
  /** The page below the mouse, or the last one that was. */
  below: string | undefined;
  /** How large the dot has to be that an arrow comes out of, for the hand that was here last. */
  dot = 0;
  act: Act | undefined;
  /** Where the hand is that does it, in the window. A keyboard has none. */
  hand: Point | undefined;
  /** A hand is down on the board right now, whatever comes of that. Nothing else moves the view meanwhile. */
  isHeld = false;
  /** What a press would do where the mouse is, with a tool that makes something. */
  plan: Act | undefined;
  /** What a hand does for as long as one of them is chosen. */
  readonly tools = new Tools(() => this.turn());
  /** Somebody holds the key for that right now. So nothing that they pull clicks into anything. */
  isLoose = false;
  /** In the last picture, boxes were on their way, or in somebody's hand. */
  isMoving = false;
  /** Where a box was drawn right before, where it landed, and when that was. */
  last: Drawn | undefined;
  /** The other places for a box that somebody has just drawn. */
  choice: Choice | undefined;
  /** Whether this person may draw here, or only look. */
  mayDraw = true;
  /** The step that one is at in the walk through the drawing. Without one, one is on the board. */
  playing: Playing | undefined;
  leading: Leading = { ring: 1, drawnOf: () => 1 };
  /** An app can have none. */
  talk: Talking | undefined;
  /** How everything looks right now, and how wide words are. */
  looks: Looks;
  /** How much one sees of an arrow only because somebody else has just drawn it, from 0 to 1. */
  shareOfNew: (name: string) => number = () => 0;
  /** On paper, every arrow of the board is shown at once. */
  showsAll = false;
  /** The states in which somebody else has just drawn something that one doesn't see. */
  news: () => readonly News[] = () => [];
  /** The boxes that the board asks something about. */
  asked: () => readonly string[] = () => [];
  /** A box that shows the part which is selected. Somebody goes from one of them to the next. */
  visited: string | undefined;
  /** Why nobody can change this box right now: somebody else is at work in it. */
  whyHeld: (path: string) => string | undefined = () => undefined;
  /** All looks of the parts, beside them. It comes a moment after the board, and one can turn it off for oneself. */
  library: Library | undefined;
  showsLooks = true;
  /** What the die covers of the window. Whatever comes into sight stands clear of that. */
  die: () => Rect | undefined = () => undefined;

  constructor(wire: ConstructorParameters<typeof Strokes>[0] | Strokes, looks: Looks, ears: Ears) {
    this.looks = looks;
    this.ears = ears;
    this.sentences = new Sentences(looks);
    this.strokes =
      "copy" in wire ? wire : new Strokes(wire, { say: ears.say, settle: (to) => this.settle(to) });
  }
  /** The same drawing in these colors, with nothing selected and no hand on it. */
  forPaper(looks: Looks): Surface {
    const own = this.inView(looks);
    const paper = new Surface(this.strokes, own, QUIET);
    paper.showsAll = true;
    paper.sheets.follow(this.copy.shown, own);
    paper.sheets.put(new Map(this.sheets.all.map(({ name, place }) => [name, place])));
    paper.sentences.follow(this.copy.notes.values(), own);
    paper.sentences.put(
      new Map(this.sentences.all.map(({ id, rect }) => [`"${id}`, [rect.x, rect.y]])),
      paper.sheets.all.map(rectOn),
    );
    this.library?.goTo(paper);
    return paper;
  }
  get copy(): Strokes["copy"] {
    return this.strokes.copy;
  }
  /** All that a picture of the board shows as a page, from below to above. */
  get inPicture(): readonly Sheet[] {
    return [...(this.library?.all ?? []), ...this.sheets.all];
  }
  /** What the pages make room for: whatever a hand does, or what a press would do. */
  get showing(): Act | undefined {
    return this.act ?? this.plan;
  }
  /** Whether the looks of the parts stand beside them right now. A walk only shows what its steps are about. */
  get hasLooks(): boolean {
    return this.showsLooks && !this.playing;
  }
  /** Whether somebody can draw right now. Whoever walks through the drawing doesn't change it meanwhile. */
  get canDraw(): boolean {
    return this.mayDraw && !this.playing;
  }
  /** A hand takes what is there: a box, an edge of what is selected, or the dot beside it. */
  get canTake(): boolean {
    return this.canDraw && this.tools.now.does === "select";
  }
  /** Somebody may draw here from now on, or only look. */
  let(canDraw: boolean): void {
    this.mayDraw = canDraw;
    this.tools.let(canDraw);
  }
  /** Another tool. What the last one would have done here is over. Whoever makes something does that from the front. */
  private turn(): void {
    [this.plan, this.hovered, this.turning] = [undefined, undefined, undefined];
    this.isAdding = false;
    if (!this.tools.isLooking) {
      this.angle.goToFront();
    }
    this.ears.turn?.();
    this.ears.refresh();
    this.ears.wake();
  }
  /** The light, the screen or a font is another one now. */
  renew(looks: Looks): void {
    this.looks = this.inView(looks);
    this.show();
  }
  /** What one looks at stays the same in other colors, and on paper. */
  private inView(looks: Looks): Looks {
    const { over, states } = this.looks;
    return { ...looks, over, ...(states && { states }) };
  }

  // --- strokes

  /** Does something that can be taken back. Says whether all of it could be done. */
  make(
    changes: Parameters<Strokes["make"]>[0],
    beside?: Parameters<Strokes["make"]>[1],
    whole?: true,
  ): boolean {
    [this.last, this.choice] = [undefined, undefined];
    this.ears.ask?.();
    const seen =
      beside &&
      new Map(
        this.sheets.all.map(
          ({ name, place: [x, y] }) => [name, [Math.round(x), Math.round(y)]] as const,
        ),
      );
    return this.canDraw && this.strokes.make(changes, beside, whole, seen);
  }
  undo(isRedo = false): void {
    [this.last, this.choice] = [undefined, undefined];
    this.ears.ask?.();
    if (this.canDraw) {
      this.ears.hush?.();
      this.strokes.undo(isRedo);
      this.show(undefined, { isUndone: true });
    }
  }
  /** Brings what one sees in line with the drawing. What a hand has to do with can have another address now. */
  private settle(to: Follow): void {
    const { shown } = this.copy;
    const { hovered, turning, below, led, act, ears } = this;
    // Those that are gone aren't selected any more, and the others still are.
    this.hold(this.names.map((name) => (isWords(name) ? name : to(name))));
    this.hovered = hovered && arrowNow(hovered, to);
    this.turning = turning && { ...turning, path: to(turning.path) };
    this.rule = undefined;
    this.below = below && to(below);
    this.visited = this.visited && to(this.visited);
    const name = led && arrowNow(led, to);
    this.led = arrowAt(shown, name) && name;
    this.choice = this.choiceNow(to);
    // It was only right for the page as it was. The next move of the mouse makes another one.
    this.plan = undefined;
    act?.follow?.(to);
    ears.follow(to);
    this.show(to);
  }
  /** The other places are only right for the page that somebody has looked for them on. */
  private choiceNow(to: Follow): Choice | undefined {
    const { choice, copy } = this;
    const page = choice?.box.split(".")[0] ?? "";
    const isStill = saysSame(this.sheetNamed(page)?.box, entryAt(copy.shown, to(page))?.box);
    return choice && isStill ? { ...choice, box: to(choice.box) } : undefined;
  }
  /** Somebody else has taken away what a hand was about to change. */
  lose(path: string): void {
    this.ears.say(`"${nameIn(path)}" was deleted by someone else.`);
  }
  private show(to: Follow = SAME, how: How = {}): void {
    const { shown, places, notes } = this.copy;
    const { sheets, sentences } = this;
    // A step says itself what one sees. So everybody sees the same there, whatever they have looked at before.
    const { over, states } = this.playing ?? this.looked(to, how);
    if (over !== this.looks.over || states !== this.states) {
      this.looks = { ...this.looks, over, states };
    }
    sheets.follow(shown, this.looks, to);
    sentences.follow(notes.values(), this.looks);
    const found = sentences.arrangeWith(sheets.sizes, places);
    sheets.put(found);
    sentences.put(found, sheets.all.map(rectOn));
    this.ears.refresh();
    this.ears.wake();
  }
  /** Which states one looks at on the board, and what lies on top there. What one doesn't see isn't selected any more. */
  private looked(
    to: Follow,
    { isUndone = false, isTaken = false }: How,
  ): Pick<Playing, "states" | "over"> {
    const { shown } = this.copy;
    const { picked } = this;
    const before = followed(this.states, to);
    // One always sees what is selected, also when somebody else has put that into another state. And what lies on top of a
    // page shows only while it, or something in it, is selected.
    // Whoever goes from a part to a page sees it there, also in a dialog, for as long as that box shows the part.
    const use = entryAt(shown, this.visited ?? "");
    const isUse = use && repeatedOn(shown, use.box).some(({ path }) => path === this.picked);
    const visited = isUse ? [use.path] : [];
    [this.visited] = visited;
    const { names, over, states: now } = seenAtOnce(shown, before, [...this.names, ...visited]);
    this.hold(names.filter((name) => !visited.includes(name)));
    // Whatever a hand carries can still become the first box in a state.
    const states = this.act || isTaken ? now : tidied(shown, now, { picked, isUndone });
    return { over, states };
  }
  /** One is at this step now. Or on the board again, and looks at these states there. */
  play(playing: Playing | undefined, states = this.states): void {
    this.playing = playing;
    if (states !== this.states) {
      this.looks = { ...this.looks, states };
    }
    this.show();
  }

  // --- what is selected

  get selected(): string | undefined {
    const { several } = this;
    return (
      this.picked ?? this.noted ?? this.led ?? (several.length > 0 ? several.join() : undefined)
    );
  }
  /** The names of all that is selected, whether that's one or several. An arrow never goes with others, and has none. */
  get names(): readonly string[] {
    const { picked, noted, several } = this;
    return picked === undefined ? (noted === undefined ? several : [wordsCalled(noted)]) : [picked];
  }
  /** The same, or what is going to be selected once a hand lets go. That's what one sees. */
  get marked(): readonly string[] {
    return this.act?.takes ?? this.names;
  }
  /** Those of them that are there and go together. */
  private hold(names: readonly string[]): void {
    const { shown, notes } = this.copy;
    const all = names.filter((name) =>
      isWords(name) ? notes.has(idIn(name)) : entryAt(shown, name),
    );
    ({ picked: this.picked, noted: this.noted, several: this.several } = heldOf(together(all)));
  }
  /** Selects a box, or nothing. `isTaken` says that a hand takes it somewhere else right now. */
  pick(path: string | undefined, isTaken = false): void {
    [this.picked, this.noted, this.led, this.several] = [path, undefined, undefined, []];
    this.visited = undefined;
    this.show(undefined, { isTaken });
  }
  /** Shows this box, also when it's only there in another state, or lies on top. What is selected stays that. */
  lookFor(path: string): void {
    this.visited = path;
    this.show();
  }
  /** Selects a sentence, or an arrow by its name. */
  note(id: string): void {
    [this.picked, this.several, this.visited] = [undefined, [], undefined];
    [this.noted, this.led] = arrowAt(this.copy.shown, id) ? [undefined, id] : [id, undefined];
    this.show();
  }
  /** Selects all of these at once, as far as they go together. */
  take(names: readonly string[]): void {
    [this.led, this.visited] = [undefined, undefined];
    this.hold(names);
    this.show();
  }
  /** One more, or one less. What can't be selected along with the others begins anew. */
  toggle(name: string): void {
    const { names } = this;
    this.take(toggled(names, name));
    if (!names.includes(name) && !this.names.includes(name)) {
      this.take([name]);
    }
  }
  /** From now on each press is about one more, or one less, or that's over. Only whoever has no Shift needs that. */
  adds(isAdding: boolean): void {
    this.isAdding = isAdding;
    this.ears.refresh();
  }
  /** What the mouse is over now, and the page there. */
  hover(hovered: string | undefined, below = this.below, turning?: Turned, sign?: string): void {
    const { path, to } = this.turning ?? {};
    const isOther = turning?.path !== path || turning?.to !== to || sign !== this.sign;
    if (hovered !== this.hovered || below !== this.below || isOther) {
      [this.hovered, this.below, this.turning, this.sign] = [hovered, below, turning, sign];
      this.ears.wake();
    }
  }

  // --- which states one looks at

  get states(): States {
    return this.looks.states ?? NO_STATES;
  }
  /**
   * Looks at this state of a box from now on, or at none. That's one's own view, so nobody else sees it. When something is
   * selected that isn't there then, it's the box around it from now on. So whatever lies on top closes.
   */
  choose(path: string, is: string | undefined): void {
    this.useStates(choose(this.copy.shown, this.states, path, is));
  }
  /** Shows the states in which these boxes are there, the last one winning when two belong to the same box. */
  see(paths: readonly string[]): void {
    const { shown } = this.copy;
    const states = paths.reduce((now, path) => seeing(shown, now, path), this.states);
    if (states !== this.states) {
      this.useStates(states);
    }
  }
  private useStates(states: States): void {
    this.looks = { ...this.looks, states };
    // With the same press, the word below the mouse has become the one that's shown.
    this.turning = undefined;
    this.hold(this.names.map((name) => (isWords(name) ? name : this.seenPath(name))));
    this.show();
  }
  /** This box, or the nearest one around it that one sees in the chosen states. */
  seenPath(path: string): string {
    return nearestSeen(this.copy.shown, this.states, path);
  }

  // --- finding things

  has(path: string): boolean {
    return entryAt(this.copy.shown, path) !== undefined;
  }
  sheetNamed(name: string | undefined): Sheet | undefined {
    return sheetIn(this.sheets, name);
  }
  /** The page at this point of the board, or the nearest one that is so near. */
  sheetAt([x, y]: Point, near = 0): Sheet | undefined {
    let [least, nearest]: [number, Sheet | undefined] = [near, undefined];
    for (const sheet of this.sheets.all) {
      const { wide, high } = rectOn(sheet);
      const [left, top] = sheet.at;
      const far = Math.hypot(
        Math.max(left - x, 0, x - left - wide),
        Math.max(top - y, 0, y - top - high),
      );
      if (far <= least) {
        [least, nearest] = [far, sheet];
      }
    }
    return nearest;
  }
  /**
   * Which point of the board is below this one of the window. From the side, a layer so high above the board has another
   * one there, in pixels of the board. On a box that stands turned, it's the point as if that box lay flat.
   */
  pointAt(at: Point, high: High = 0): Point {
    return onBoard(this.view, this.pane, this.flat(at, high));
  }
  /** Where in the window one sees this point of the board, or of a layer so high above it. */
  seen(point: Point, high: High = 0): Point {
    const { view, pane, angle } = this;
    const { camera, height } = angle.through(pane, view, high);
    return angle.seenIn(pane, onPane(view, pane, point), height, camera);
  }
  /** Where this point of the window would be if one looked from the front. */
  flat(at: Point, high: High = 0): Point {
    const { view, pane, angle } = this;
    const { camera, height } = angle.through(pane, view, high);
    return angle.flatIn(pane, at, height, camera);
  }

  // --- the view

  /** It glides there. With a flight, it goes so that somebody can follow it. */
  goTo(view: View, flight?: Flying): void {
    [this.isPushed, this.goal, this.flight, this.flown] = [false, view, flight, 0];
    this.ears.wake();
  }
  /** How fast it flies right now. The next flight goes on like that. */
  get speed(): number {
    const { flight, goal, flown } = this;
    return flight && flight.to === goal ? flight.speedAt(flown) : 0;
  }
  /** So many milliseconds later, the view is nearer to where it should be. Says whether it's still on its way. */
  move(passed: number): boolean {
    const { goal, flight, view } = this;
    if (!goal) {
      return false;
    }
    this.flown += passed;
    // Whoever turns the board meanwhile gives it another goal.
    const isFlying = flight?.to === goal;
    const next = isFlying ? flight.at(this.flown) : glided(view, goal, passed);
    [this.view, this.goal] = [next, next === goal ? undefined : goal];
    return next !== goal;
  }
  /** Moves the view right away, as a hand or the wheel does. */
  push(view: View): void {
    [this.goal, this.view, this.isPushed] = [undefined, view, true];
    this.ears.wake();
  }
  turnTo(...to: Parameters<Turning["goTo"]>): void {
    this.angle.goTo(...to);
    this.ears.wake();
  }
  /** What looking from the side does to each point. From the front, it's nothing. */
  get camera(): Camera | undefined {
    return this.angle.cameraIn(this.pane);
  }
  /** Does something as if the window was this one. */
  within(pane: Pane, then: () => void): void {
    const before = this.pane;
    this.pane = pane;
    try {
      then();
    } finally {
      this.pane = before;
    }
  }
  /** The same for a view that shows all of something from the front. From another side, that takes another one. */
  goToSee(view: View): void {
    this.goTo(this.angle.viewFor(view));
  }
  /** Goes to a page, as near as all of it fits in. */
  visit(sheet: Sheet): void {
    const { pane, library } = this;
    this.goToSee(lookAt(pane, library?.rectToSee(sheet, pane) ?? rectOn(sheet)));
  }
  /**
   * Brings a page into sight. Mostly it is, and then nothing moves. When it's less than `least` pixels wide in the
   * window, the view comes nearer, or nobody could draw in it.
   */
  reveal(rect: Rect, least?: number): void {
    this.goTo(reveal(this.view, this.pane, rect, least));
  }
  /** How an empty board begins. */
  begin(): void {
    this.view = firstView(this.pane);
  }
}
/** Nobody would see the rest of the way. */
export const isNear = (view: View, goal: View): boolean =>
  Math.hypot(goal.x - view.x, goal.y - view.y) * goal.zoom < 0.4 &&
  Math.abs(goal.zoom / view.zoom - 1) < 0.001;
/** Nearer to its goal after so many milliseconds, and in the end it's the goal itself. */
function glided(view: View, goal: View, passed: number): View {
  const share = 1 - Math.exp(-passed / PACE);
  const next: View = {
    x: view.x + (goal.x - view.x) * share,
    y: view.y + (goal.y - view.y) * share,
    zoom: view.zoom * (goal.zoom / view.zoom) ** share,
  };
  return isNear(next, goal) ? goal : next;
}
const QUIET: Ears = {
  wake: () => undefined,
  refresh: () => undefined,
  follow: () => undefined,
  say: () => undefined,
};
