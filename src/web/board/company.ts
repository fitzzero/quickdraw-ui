// Whoever else is at this board, and the line to them: what they do and say, and what they hear of me.
import type { Follow } from "#board/strokes";
import type { Wire } from "#board/wire";
import { Bubbles } from "#web/board/bubbles";
import type { Field } from "#web/board/field";
import { Link } from "#web/board/link";
import { Others } from "#web/board/others";
import type { Panel } from "#web/board/panel";
import type { Surface } from "#web/board/surface";
import { Teller } from "#web/board/teller";

export class Company {
  readonly others: Others;
  readonly bubbles: Bubbles;
  private readonly teller: Teller;
  private readonly link: Link;

  constructor(
    wire: Wire,
    { surface, field, panel }: { surface: Surface; field: Field; panel: Panel },
    signal: AbortSignal,
    onLevel: () => void,
  ) {
    this.teller = new Teller(wire, surface, field, panel.board, signal);
    this.others = new Others(wire, surface, () => this.teller.repeat());
    this.bubbles = new Bubbles(surface, field, panel);
    // One can press what they say, so that lies above their names.
    panel.addBelow(this.others.element);
    panel.addBelow(this.bubbles.element);
    this.link = new Link(wire, surface, panel, {
      onLevel,
      // Whoever holds a box has to say so again.
      onBack: () => this.teller.repeat(),
    });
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
  }
  /** Right before a picture. */
  step(): void {
    this.teller.stir();
  }
  close(): void {
    this.link.close();
    this.others.close();
    this.bubbles.close();
    this.teller.close();
  }
}
