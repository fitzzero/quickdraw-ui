// Whoever else is at this board, and the line to them: what they do and say, what they hear of me, and whom I follow.
import type { Follow } from "#board/strokes";
import type { Wire } from "#board/wire";
import { Bubbles } from "#web/board/bubbles";
import type { Field } from "#web/board/field";
import { Following } from "#web/board/follow";
import { Link } from "#web/board/link";
import { Others } from "#web/board/others";
import type { Panel } from "#web/board/panel";
import type { Surface } from "#web/board/surface";
import { Teller } from "#web/board/teller";

export class Company {
  readonly others: Others;
  readonly bubbles: Bubbles;
  readonly following: Following;
  private readonly teller: Teller;
  private readonly link: Link;

  constructor(
    wire: Wire,
    { surface, field, panel }: { surface: Surface; field: Field; panel: Panel },
    signal: AbortSignal,
    onLevel: () => void,
  ) {
    this.teller = new Teller(wire, surface, field, panel.board, signal);
    // The first hand can come while all of this is still being made.
    this.others = new Others(wire, surface, {
      come: () => this.teller.repeat(),
      hand: (by, hand) => this.following?.hear(by, hand),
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
      this.others.films.drew(stroke);
    };
    // Whoever does something here has seen enough. It does what it always does, too.
    panel.board.addEventListener("pointerdown", () => this.others.films.finish(), {
      ...{ signal, capture: true },
    });
    this.bubbles = new Bubbles(surface, field, panel, this.following.people.element);
    // One can press what they say, so that lies above their names.
    panel.addBelow(this.others.element);
    panel.addBelow(this.bubbles.element);
    panel.addAbove(this.following.people.element);
    // One press of this key ends one thing, and that's the first one.
    panel.board.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") {
          this.others.films.finish();
        }
        if (event.key === "Escape" && this.following.whom && !panel.bar.isOpen) {
          this.following.stop();
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      { signal, capture: true },
    );
    this.link = new Link(wire, surface, panel, {
      onLevel,
      // Whoever holds a box has to say so again.
      onBack: () => this.teller.repeat(),
    });
  }
  /** The light is another one now. */
  paint(colors: Parameters<Others["paint"]>[0]): void {
    this.others.paint(colors);
    this.following.refresh();
  }
  /** Something is selected, or drawn, or the line is another one. */
  check(): void {
    this.link.check();
    this.bubbles.check();
    this.teller.stir();
  }
  follow(to: Follow): void {
    this.others.follow(to);
    this.bubbles.follow(to);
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
    this.bubbles.close();
    this.teller.close();
  }
}
