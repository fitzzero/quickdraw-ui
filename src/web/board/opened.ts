// An open board: the surface with what it shows, and everything that listens to somebody.
import { Company } from "#web/board/company";
import { fill, place } from "#web/board/fill";
import { HandsOn } from "#web/board/hands-on";
import type { BoardOptions } from "#web/board/open";
import { Inks, Lamp, measureOf, newPaint, type Paint } from "#web/board/paint";
import { Panel } from "#web/board/panel";
import { Stage } from "#web/board/stage";
import { Surface } from "#web/board/surface";
import { Trying } from "#web/board/trying";
import { Walking } from "#web/board/walking";

/** What an empty board says to whoever may draw, and to whoever may only look. */
const [BEGIN, NOTHING] = ["Choose the page, and pull one here.", "Nothing here yet."];
const GONE =
  "The graphics card is gone, and the board can't draw without it. Open this page again.";

export class Opened {
  readonly surface: Surface;
  private readonly options: BoardOptions;
  private readonly over = new AbortController();
  private readonly panel: Panel;
  private readonly stage: Stage;
  private readonly hands: HandsOn;
  private readonly company: Company;
  private readonly trying: Trying;
  readonly walking: Walking;
  private readonly watcher = new ResizeObserver(() => this.resize());
  private readonly lamp: Lamp;
  private readonly inks: Inks;
  private paint: Paint;
  /** What was on the board when it was opened has come into sight. */
  private hasLooked = false;

  constructor(root: HTMLElement, options: BoardOptions) {
    const { signal } = this.over;
    this.options = options;
    this.lamp = new Lamp(options.light, () => this.renew(), signal);
    // The mouse can still be on its way when the board closes.
    this.inks = new Inks(options, this.lamp, () => signal.aborted || this.renew());
    const gauge = document.createElement("div");
    this.paint = this.newPaint(gauge);
    this.surface = new Surface(options.wire, this.paint, {
      wake: () => this.stage?.wake(),
      refresh: () => this.refresh(),
      turn: () => {
        this.hands?.hand.turn();
        this.trying?.prepare();
      },
      follow: (to) => {
        this.hands.field.follow(to);
        this.company?.follow(to);
        this.trying?.follow(to);
        this.walking?.walk.follow(to);
      },
      turnStep: (by) => this.walking.walk.turn(by),
      tryPage: (path) => void this.trying.open(path),
      say: (what) => this.panel?.say(what),
      hush: () => this.panel?.hush(),
      ask: (find) => this.panel?.question.ask(this.surface, find),
      turnPages: () => this.panel?.bars.turn("pages"),
      edit: (what) => (what === "name" ? this.hands.editor.goToName() : this.hands.editor.turn()),
    });
    const { surface } = this;
    this.panel = new Panel(root, gauge, options, (press, isByHand) =>
      this.hands.press(press, isByHand),
    );
    const { panel } = this;
    surface.asked = () => panel.question.paths;
    const measure = (): ReturnType<typeof measureOf> => measureOf(this.paint, surface.view.zoom);
    this.hands = new HandsOn(surface, panel, { measure, onRoom: () => this.resize() }, signal);
    const { field, keyboard } = this.hands;
    const walks = { surface, panel, options, rest: () => this.rest(), onRoom: () => this.resize() };
    this.walking = new Walking(walks, signal);
    keyboard.walks = (event) => this.walking.key(event);
    this.company = new Company(options.wire, { surface, field, panel }, signal, {
      onLevel: () => this.hands.stop(),
      onRoom: () => this.resize(),
    });
    this.company.paint(this.paint.colors);
    const die = panel.addDie(surface, signal, () => {
      // It's about the board, and so are all lists. A press on the board itself closes them as well.
      field.finish();
      panel.bars.close();
    });
    surface.die = () => die.rect;
    const parts = {
      field,
      company: this.company,
      signal,
      die,
      walk: this.walking.walk,
      onGone: (isGone: boolean) => panel.keep(isGone ? GONE : ""),
    };
    this.stage = new Stage(panel.canvas, surface, parts, this.paint, () => this.before());
    const { stage } = this;
    const finish = (): void => this.finish();
    const skin = (): Paint["worn"] => this.paint.worn;
    const cover = options.cover?.top;
    this.trying = new Trying({ surface, panel, stage, finish, skin, cover }, signal);
    panel.paint(this.paint);
    // The bars first, because they take some of the room away.
    this.refresh();
    this.resize();
    surface.strokes.open();
    this.watcher.observe(panel.board);
    this.watcher.observe(panel.corner);
    document.fonts.addEventListener("loadingdone", () => this.renew(), { signal });
    if (!this.stage.canDraw) {
      panel.say("This browser has no WebGL2, and the board needs it.");
    }
  }
  private newPaint(gauge: HTMLElement): Paint {
    return newPaint(this.options.skin, this.lamp, gauge, this.inks.shown);
  }
  setInk(ink: NonNullable<BoardOptions["ink"]>): void {
    if (!this.over.signal.aborted) {
      this.inks.set(ink);
    }
  }
  setLight(light: BoardOptions["light"]): void {
    if (!this.over.signal.aborted) {
      this.lamp.set(light);
    }
  }

  /** Whatever still moves on the board is where it belongs. */
  private finish(): void {
    this.panel.bars.close();
    this.company.others.films.finish();
  }
  /** Whatever somebody does here is done, before all of the board is about something else. */
  private rest(): void {
    const { field, hand } = this.hands;
    // Whoever begins something else while they type means what they have typed.
    field.finish();
    hand.cancel();
    this.company.following.stop();
    this.company.following.people.close();
    this.finish();
  }

  /** Right before a picture. */
  private before(): void {
    const { surface, company, hands, panel } = this;
    const { act } = surface;
    if (hands.field.isOpen || (act && !act.isLooking && !act.takes)) {
      // Whoever types or draws does that from the front. Whoever only selects can do so from each side.
      surface.angle.goToFront();
    }
    this.hasLooked ||= this.walking.begin(company.following.whom !== undefined);
    hands.step();
    company.step();
    place(panel.bars, surface);
    if (window.devicePixelRatio !== this.paint.density) {
      this.renew();
    }
  }
  private renew(): void {
    this.paint = this.newPaint(this.panel.gauge);
    this.panel.paint(this.paint);
    this.company.paint(this.paint.colors);
    this.surface.renew(this.paint);
    this.stage.renew(this.paint);
    this.trying.wear();
  }
  private resize(): void {
    const { surface, panel, company } = this;
    const { editor } = this.hands;
    const { clientWidth: wide, clientHeight: high } = panel.board;
    if (wide !== surface.pane.wide) {
      // There is room for more tools now, or for less.
      surface.pane = { ...surface.pane, wide };
      this.refresh();
    }
    panel.bars.fit(wide, company.voices.covered.right);
    company.fit(wide);
    const { covered } = company.voices;
    panel.fitCorners(covered.right);
    const { top, bottom } = panel.covered;
    const { isNarrow } = panel;
    // Where the tools don't stand at the top, what stands above a page stays clear of the upper corners.
    const signs = panel.isLow && panel.corner.offsetHeight > 0 ? 32 : 0;
    // Above a page, there is its name.
    surface.pane = {
      ...{ wide, high, top: top + (isNarrow ? 38 : 46) + signs },
      bottom: Math.max(bottom, covered.bottom, editor.covered.bottom) + (isNarrow ? 10 : 14),
      ...{ side: isNarrow ? 10 : 24, left: editor.covered.left, right: covered.right },
    };
    if (!this.hasLooked && surface.sheets.all.length === 0) {
      surface.begin();
    }
    this.walking.walk.check();
    this.stage.wake();
  }
  /** What is HTML says what is selected now, and which tool is chosen. */
  private refresh(): void {
    const { panel, surface, hands, company, inks } = this;
    if (!hands) {
      return;
    }
    const { field, keyboard, editor } = hands;
    this.walking?.walk.check();
    // It finds out whether one may draw. The editor and the bars ask for that, so it comes before both.
    company?.check();
    const { element: about } = panel.bars.about;
    const wasHidden = about.hidden;
    surface.angle.stay(() => editor.refresh());
    const { clipboard } = keyboard;
    fill(panel.bars, surface, { field, clipboard, inks: inks.inMenu, isEdited: editor.isOpen });
    if (wasHidden && !about.hidden) {
      // It only gets to its box with the next picture.
      this.stage?.wake();
    }
    panel.question.look();
    const { sheets, sentences, strokes, act, canDraw } = surface;
    const isBusy = field.isOpen || act !== undefined || !strokes.hasCome;
    const isEmpty = sheets.all.length + sentences.all.length === 0 && !isBusy;
    panel.suggest(...(isEmpty ? [canDraw ? BEGIN : NOTHING] : []));
  }
  close(): void {
    // Whoever goes away while they type mean what they have typed.
    this.hands.field.finish();
    this.trying.close();
    this.surface.strokes.close();
    this.over.abort();
    this.company.close();
    this.watcher.disconnect();
    this.stage.close();
    this.panel.close();
  }
}
