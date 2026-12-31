// Whoever else is at this board, and the line to them: what they do and say, what they hear of me, and whom I follow.
import type { Follow } from "#board/strokes";
import type { Wire } from "#board/wire";
import type { Field } from "#web/board/field";
import { Following } from "#web/board/follow";
import { Link } from "#web/board/link";
import { Others } from "#web/board/others";
import type { Panel } from "#web/board/panel";
import type { Surface } from "#web/board/surface";
import { Teller } from "#web/board/teller";
import { Voices } from "#web/board/voices";

/** What the board does when something about them changes. */
export interface Changes {
  /** Somebody may only look from now on, or may draw. */
  readonly onLevel: () => void;
  /** More or less of the window is covered. */
  readonly onRoom: () => void;
}
export class Company {
  readonly others: Others;
  readonly voices: Voices;
  readonly following: Following;
  private readonly teller: Teller;
  private readonly link: Link;

  constructor(
    wire: Wire,
    { surface, field, panel }: { surface: Surface; field: Field; panel: Panel },
    signal: AbortSignal,
    { onLevel, onRoom }: Changes,
  ) {
    this.teller = new Teller(wire, surface, field, panel.canvas, signal);
    // The first hand can come while all of this is still being made.
    this.others = new Others(wire, surface, {
      come: () => this.teller.repeat(),
      hand: (by, hand, page) => {
        this.following?.hear(by, hand, page);
        this.voices?.hand(by, hand);
      },
      people: () => this.following?.refresh(),
      isComing: (who) => this.following.isComing(who),
    });
    this.following = new Following(surface, {
      others: this.others,
      press: (press, isByHand) => {
        field.finish();
        press();
        // The sign of somebody who isn't here is gone once nobody follows them.
        if (isByHand || !panel.focused) {
          panel.board.focus({ preventScroll: true });
        }
      },
      fly: () => this.teller.rest(),
    });
    surface.strokes.drew = (stroke) => {
      this.following.drew(stroke);
      this.others.drew(stroke);
      this.voices.drew(stroke);
    };
    // Whoever does something on the board has seen enough. It does what it always does, too.
    panel.board.addEventListener(
      "pointerdown",
      ({ target }) => {
        if (!this.voices.has(target)) {
          this.others.films.finish();
        }
        const { people } = this.following;
        if (people.isOpen && !(target instanceof Node && people.element.contains(target))) {
          people.close();
        }
      },
      { signal, capture: true },
    );
    // One press of this key ends one thing, and that's the first one.
    panel.board.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape" || this.voices.has(event.target)) {
          return;
        }
        this.others.films.finish();
        if (this.following.people.isOpen) {
          this.following.people.close();
          panel.board.focus({ preventScroll: true });
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
        if (this.following.whom && !panel.bars.isOpen) {
          this.following.stop();
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      { signal, capture: true },
    );
    const { others } = this;
    const people = this.following.people.element;
    this.voices = new Voices(wire, { surface, field, panel, others, people, onRoom }, signal);
    this.link = new Link(wire, surface, panel, {
      onLevel,
      // Whoever holds a box has to say so again.
      onBack: () => this.teller.repeat(),
    });
  }
  fit(wide: number): void {
    this.following.people.fit(wide);
  }
  /** The light is another one now. */
  paint(colors: Parameters<Others["paint"]>[0]): void {
    this.others.paint(colors);
    this.following.refresh();
    this.voices.paint();
  }
  /** Something is selected, or drawn, or the line is another one. */
  check(): void {
    this.link.check();
    this.voices.check();
    this.teller.stir();
  }
  follow(to: Follow): void {
    this.others.follow(to);
    this.voices.follow(to);
    this.following.follow(to);
  }
  /** Right before a picture. */
  step(): void {
    this.following.step();
    this.teller.stir();
  }
  close(): void {
    this.following.stop();
    this.link.close();
    this.others.close();
    this.voices.close();
    this.teller.close();
  }
}
