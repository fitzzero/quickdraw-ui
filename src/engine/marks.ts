// Words of which some stand out: a bold one, or a bit of code. The engine, the twin and the player only know what stands in here.
// Whoever makes such words (src/marks/words.ts) brings along what they look like and how they come onto a page, as a sketch does.
// So an app without any loads none of that.
import type { Page } from "#engine/page";
import type { Color, Full, Letters } from "#skin/skin";

declare const written: unique symbol;
/**
 * What `words`, `bold` and `code` give, for a `text` or a `title` of the drawing. Nobody else can write one. So one can know more some
 * day, and no app has to change.
 */
export interface Words {
  readonly [written]: true;
}
/** Some of them that stand beside each other and look the same. */
export interface Stretch {
  readonly says: string;
  readonly isBold?: boolean | undefined;
  readonly isCode?: boolean | undefined;
}
/** The same as a player knows it. */
export interface OwnWords extends Words {
  /** All of them, and nothing about how they look. That's what one hears, finds and copies. */
  readonly says: string;
  readonly stretches: readonly Stretch[];
  /** The same as HTML, with one text for each stretch. Where that is the same, one sees the same. */
  readonly html: string;
  readonly kit: MarksKit;
}
/** Only this package makes them. */
export const closed = (own: Omit<OwnWords, typeof written>): Words => own as OwnWords;

/** What lies behind some words. Without any color, there is nothing. */
export interface Patch {
  readonly fill: Color;
  readonly round: number;
}
/** What all such words have in common. */
export interface MarksKit {
  /**
   * Their style sheets for a page: one for all sizes, and then the colors for each side of its skin. `night` is the same page there, and
   * `make` is as in src/twin/sheets.ts.
   */
  readonly sheets: <T>(
    page: Page,
    night: Page | undefined,
    make: (rules: string, when?: "day" | "night", isColors?: true) => T,
  ) => readonly T[];
  /** The letters of a stretch in a box that looks like this, and their color while the words around them have this one. */
  readonly lettersOf: (look: Full, stretch: Stretch, ink: Color) => readonly [Letters, Color];
  /** What lies behind the element with this tag around a stretch. */
  readonly patchOf: (look: Full, stretch: Stretch, tag: string, ink: Color) => Patch;
  /** Who writes, reads and draws them on a page. Each player has its own. */
  readonly player?: unknown;
}
