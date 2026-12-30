// What a board is drawn in, and the row of dots in its menu where somebody chooses that. While the mouse stays over one of
// them, all of the board is in that ink already.
import type { Ink } from "#skin/ink";
import { INKS } from "#skin/inks";
import { css } from "#twin/color";
import type { Below } from "#web/board/foot";
import type { Lamp } from "#web/board/lamp";
import { ChipsPart } from "#web/board/layer-chips";
import { make, STAYS } from "#web/board/layer-parts";
import type { BoardOptions } from "#web/board/open";

export class Inks {
  private readonly options: Pick<BoardOptions, "ink" | "onInk" | "skin">;
  private readonly onNew: () => void;
  private readonly lamp: Lamp;
  private readonly dots: ChipsPart<string>;
  private readonly row: HTMLElement;
  /** The five, and before them one that the app brings along. So one finds back to that. */
  private readonly all: readonly Ink[];
  /** Without one, the board has the colors of its skin. */
  private chosen: Ink | undefined;
  /** Somebody only looks at this one. */
  private tried: Ink | undefined;
  private timer = 0;

  /** `onNew` hears that all of the board has to be drawn anew. */
  constructor(
    options: Pick<BoardOptions, "ink" | "onInk" | "skin">,
    lamp: Lamp,
    onNew: () => void,
  ) {
    const { ink } = options;
    [this.options, this.lamp, this.onNew, this.chosen] = [options, lamp, onNew, ink];
    this.all = ink && !INKS.some(({ name }) => name === ink.name) ? [ink, ...INKS] : INKS;
    const byName = new Map(this.all.map((one) => [one.name, one]));
    this.dots = new ChipsPart("Ink", "dots", {
      onTry: (name) => this.look(name === undefined ? undefined : byName.get(name)),
      onSet: (name) => {
        const one = byName.get(name);
        if (one) {
          this.set(one);
        }
      },
    });
    const word = make("span", "", "Ink");
    word.setAttribute("aria-hidden", "true");
    this.row = make("div", "inks", word, this.dots.element);
  }
  /** What one sees right now. */
  get shown(): Ink | undefined {
    return this.tried ?? this.chosen;
  }
  set(ink: Ink): void {
    const { shown, chosen } = this;
    clearTimeout(this.timer);
    [this.chosen, this.tried] = [ink, undefined];
    if (ink !== shown) {
      this.onNew();
    }
    if (ink !== chosen) {
      this.show();
      this.options.onInk?.(ink);
    }
  }
  /** Shows this one until somebody has gone again. On the way from one dot to the next, nothing goes back in between. */
  private look(ink: Ink | undefined): void {
    clearTimeout(this.timer);
    if (ink || !this.tried) {
      this.turn(ink);
    } else {
      this.timer = window.setTimeout(() => this.turn(undefined), STAYS * 2);
    }
  }
  private turn(ink: Ink | undefined): void {
    const { shown } = this;
    this.tried = ink;
    if (this.shown !== shown) {
      this.onNew();
    }
  }
  /** Each dot has the color that one's own hand has in that ink. */
  private show(): void {
    const { all, chosen, lamp, dots, options } = this;
    // The bones have the usual one, also when nobody says so.
    const own = options.skin.paper.board?.hand;
    const now = chosen ?? all.find(({ day }) => day.board.hand === own);
    dots.show(
      all.map((ink) => {
        const { name, [lamp.isDark ? "night" : "day"]: side } = ink;
        const color = css(side.board.hand);
        return { id: name, says: name, means: name, isOn: name === now?.name, color };
      }),
    );
  }
  /** What the menu has for that. An app that doesn't hear about it can't keep it, so there is nothing to choose then. */
  get inMenu(): Below {
    if (!this.options.onInk) {
      return {};
    }
    this.show();
    return { below: this.row, onClose: () => this.turn(undefined) };
  }
}
