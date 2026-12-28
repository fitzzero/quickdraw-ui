// Whether the editor is open, and what it's about. On a desk with enough room it's open from the beginning, and is there as
// soon as something is selected. Elsewhere a button opens it.
import { arrowAt } from "#bones/address";
import { aboutAllOf, aboutPicked } from "#web/board/about-picked";
import type { Doing } from "#web/board/acts";
import { Aside } from "#web/board/aside";
import { Layer } from "#web/board/layer";
import { lookAgain } from "#web/board/layer-asks";
import { waysFor } from "#web/board/layer-ways";
import { watchMouse } from "#web/board/mouse";
import type { Panel } from "#web/board/panel";
import type { Surface } from "#web/board/surface";

/** With less room than this, the editor and the threads take turns, and it's closed at first. */
const ROOMY = 1100;
/** How much of the window it covers: at the left on a desk, and from below on a phone. */
export interface Covers {
  readonly left: number;
  readonly bottom: number;
}
const NOTHING: Covers = { left: 0, bottom: 0 };

export class Editor {
  readonly layer: Layer;
  readonly doing: Doing;
  private readonly panel: Panel;
  private readonly onRoom: () => void;
  /** Whether somebody has opened or closed it. The board remembers that for as long as it's open itself. */
  private wanted: boolean | undefined;
  /** What it was about when it last made room for that, and from where one looked then. */
  private seen: string | undefined;
  private from: Surface["angle"]["at"] | undefined;
  private readonly aside: Aside;
  covered = NOTHING;

  /** `onRoom` hears that more or less of the window is covered. */
  constructor(doing: Doing, panel: Panel, onRoom: () => void) {
    [this.doing, this.panel, this.onRoom] = [doing, panel, onRoom];
    this.aside = new Aside(doing.surface);
    this.layer = new Layer({
      ...waysFor(doing, panel),
      close: () => this.turn(false),
      leave: () => panel.board.focus({ preventScroll: true }),
    });
    panel.addAbove(this.layer.element);
    watchMouse(panel.board);
  }
  // --- open and closed

  get isOpen(): boolean {
    return !this.layer.element.hidden;
  }
  /** Whether it's to be there as soon as something is selected. */
  private get isMeant(): boolean {
    return this.wanted ?? this.doing.surface.pane.wide >= ROOMY;
  }
  /** Opens it, or closes it again. With nothing selected, one only hears about it. */
  turn(isOpen = !(this.doing.surface.selected === undefined ? this.isMeant : this.isOpen)): void {
    const { surface } = this.doing;
    const { bars, board } = this.panel;
    this.wanted = isOpen;
    if (surface.selected === undefined && isOpen) {
      this.panel.say("The editor opens with whatever you select.");
    }
    bars.popup.close();
    if (isOpen && surface.pane.wide < ROOMY) {
      surface.talk?.close();
    }
    if (!isOpen && this.layer.element.matches(":focus-within")) {
      board.focus({ preventScroll: true });
    }
    surface.ears.refresh();
  }
  /** Goes into the name of what is selected, wherever the editor was. */
  goToName(): void {
    this.turn(true);
    if (this.isOpen) {
      this.layer.focus();
    }
  }
  /** Something else is selected, or the drawing is another one. */
  refresh(): void {
    const { surface } = this.doing;
    lookAgain(surface);
    const { selected, canDraw, pane, talk, isHeld } = surface;
    const hasRoom = pane.wide >= ROOMY || !talk?.isOpen;
    // Whoever takes something and pulls it sees what is there, until they let go.
    const isTime = this.isMeant && canDraw && hasRoom && (this.isOpen || !isHeld);
    const isOpen = isTime && selected !== undefined && this.fill();
    this.layer.element.hidden = !isOpen;
    this.fit();
    if (isOpen) {
      this.makeRoom();
    } else {
      this.seen = undefined;
      this.aside.back();
    }
  }
  /**
   * Something that it would cover comes into sight beside it, or above it. From another side that's somewhere else, so it
   * does the same again once one is there.
   */
  private makeRoom(): void {
    const { selected, picked, several, isHeld, angle } = this.doing.surface;
    const isNew = selected !== this.seen || angle.at !== this.from;
    if (isNew && !isHeld && angle.isAtRest) {
      [this.seen, this.from] = [selected, angle.at];
      this.aside.go(picked === undefined ? several : [picked], this.panel.isNarrow);
    }
  }
  /** Says whether there is anything to say about it. */
  private fill(): boolean {
    const { surface } = this.doing;
    const { led, noted, copy, sentences } = surface;
    const arrow = arrowAt(copy.shown, led);
    if (arrow && led !== undefined) {
      this.layer.showArrow(led, arrow.does);
      return true;
    }
    const words = sentences.named(noted);
    if (words) {
      this.layer.showWords(words.says);
      return true;
    }
    const [several, about] = [aboutAllOf(surface), aboutPicked(surface)];
    if (several) {
      this.layer.showSeveral(several);
    } else if (about) {
      this.layer.show(about);
    }
    return (several ?? about) !== undefined;
  }
  /** Right before a picture. On a phone, it stands above the keyboard. */
  step(): void {
    if (!this.isOpen) {
      return;
    }
    if (this.panel.isNarrow) {
      this.fit();
    }
    this.makeRoom();
  }
  /** How much of the window it covers now. */
  private fit(): void {
    const { isOpen, panel, covered } = this;
    const { element } = this.layer;
    let next = NOTHING;
    if (isOpen && panel.isNarrow) {
      const { high, low } = panel.sheet;
      element.style.setProperty("--high", `${high}px`);
      element.style.setProperty("--low", `${low}px`);
      next = { left: 0, bottom: low + element.offsetHeight };
    } else if (isOpen) {
      next = { left: element.offsetLeft + element.offsetWidth, bottom: 0 };
    }
    if (next.left !== covered.left || next.bottom !== covered.bottom) {
      this.covered = next;
      this.onRoom();
    }
  }
}
