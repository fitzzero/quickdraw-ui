// Everybody else at this board, each in a color of their own.
import type { Follow } from "#board/strokes";
import { keyOf, knownHand } from "#board/whereabouts";
import type { Hand, Stroke, Who, Wire } from "#board/wire";
import type { Color } from "#skin/skin";
import { type Around, Films } from "#web/board/film";
import { Fresh } from "#web/board/fresh";
import { Other, QUIET } from "#web/board/other";
import type { PenFor } from "#web/board/over";
import type { Surface } from "#web/board/surface";
import { Unseen } from "#web/board/unseen";

/** In so many milliseconds, a pointer does two thirds of its way. It says 20 times a second where it is. */
const PACE = 60;

/** Whoever has to do with them. */
export interface Heard {
  /** Somebody has come. They haven't heard anything of this page yet. */
  readonly come: () => void;
  /** Somebody's hand does something else now, in this window of theirs. */
  readonly hand: (by: Who, hand: Hand, page: string) => void;
  /** Somebody has come or gone. */
  readonly people: () => void;
  readonly isComing: Around["isComing"];
}

export class Others {
  readonly element = document.createElement("div");
  /** How one watches agents draw. */
  readonly films: Films;
  private readonly surface: Surface;
  private readonly heard: Heard;
  /** By the name of their page. */
  private readonly all = new Map<string, Other>();
  /** Everybody who has ever come, the first one first. So nobody has another place in the row after a break. */
  private readonly known = new Map<string, Who>();
  private readonly leave: () => void;
  /** The arrows that they have just drawn, and what they have drawn where one doesn't see it. */
  private readonly fresh: Fresh;
  private readonly unseen: Unseen;
  /** Which color somebody has, by `Who.id`. Whoever was here before keeps it. */
  private readonly shades = new Map<string, number>();
  private colors: readonly Color[] = [0];
  private timer = 0;

  constructor(wire: Wire, surface: Surface, heard: Heard) {
    [this.surface, this.heard] = [surface, heard];
    this.fresh = new Fresh(surface.ears.wake);
    surface.shareOfNew = (name) => this.fresh.shareOf(name);
    this.unseen = new Unseen(surface, (by) => this.colorOf(by));
    surface.whyHeld = (path) =>
      [...this.all.values()].flatMap((one) => one.whyHeld(path) ?? []).at(0);
    this.films = new Films(surface, {
      draw: (page, at) => this.all.get(page)?.draw(at),
      isComing: heard.isComing,
    });
    this.element.className = "others";
    this.element.setAttribute("aria-hidden", "true");
    this.leave = wire.hands(({ by, page, ...hand }) => {
      // A server can be another version, or not look at hands at all. What isn't one would end every picture from here on.
      const known = knownHand(hand);
      if (page !== wire.page && known) {
        this.hear(by, page, known);
      }
    });
  }
  /** Everybody else who has come. Nobody is there twice, also with two windows. */
  get people(): readonly { readonly who: Who; readonly isAway: boolean }[] {
    const here = new Set([...this.all.values()].map(({ by }) => keyOf(by)));
    return [...this.known].map(([key, who]) => ({ who, isAway: !here.has(key) }));
  }
  private hear(by: Who, page: string, hand: Hand): void {
    const { all, surface, element, heard } = this;
    const known = all.get(page);
    if (Object.keys(hand).length === 0) {
      known?.remove();
      all.delete(page);
      heard.people();
    } else {
      const one = known ?? new Other(by, surface, element);
      one.hear(hand);
      if (!known) {
        all.set(page, one);
        this.known.set(keyOf(by), by);
        heard.people();
        heard.come();
      }
      heard.hand(by, hand, page);
      // A pointer goes when somebody is quiet for long, and then nothing else asks for a picture.
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => surface.ears.wake(), QUIET + 100);
    }
    surface.ears.wake();
  }
  /** It comes from who they are, unless somebody else here has the same one already, or one's own hand has. */
  colorOf({ id }: Who): Color {
    const { shades, colors } = this;
    let shade = shades.get(id);
    if (shade === undefined) {
      const taken = new Set(shades.values());
      const first = [...id].reduce((sum, one) => (sum * 31 + one.charCodeAt(0)) % 9973, 7);
      const all = colors.map((_, k) => (first + k) % colors.length).filter((k) => colors[k]);
      shade = all.find((k) => !taken.has(k)) ?? all[0] ?? 0;
      shades.set(id, shade);
    }
    return colors[shade] ?? 0;
  }
  /** The light is another one now, or one's own ink. Whoever had that color gets another one. */
  paint(colors: readonly Color[]): void {
    this.colors = colors;
    for (const [id, shade] of this.shades) {
      if (!colors[shade]) {
        this.shades.delete(id);
      }
    }
  }

  /** Somebody has drawn, and it's on the board. */
  drew(stroke: Stroke): void {
    this.fresh.drew(stroke);
    this.unseen.drew(stroke);
    this.films.drew(stroke);
  }
  follow(to: Follow): void {
    this.fresh.follow(to);
    this.unseen.follow(to);
    for (const one of this.all.values()) {
      one.follow(to);
    }
  }
  /** One moment later. Says whether anybody is still on their way, or something that they have drawn on its way out. */
  step(milliseconds: number): boolean {
    const share = 1 - Math.exp(-milliseconds / PACE);
    const isFilm = this.films.step(share);
    const moves = [...this.all.values()].map((one) => one.step(share));
    const fades = [this.fresh, this.unseen].map((one) => one.step(milliseconds));
    return [...fades, isFilm, ...moves].includes(true);
  }
  place(): void {
    const tags: NonNullable<Parameters<Other["place"]>[1]> = [];
    for (const one of this.all.values()) {
      one.place(this.colorOf(one.by), tags);
    }
  }
  mark(penFor: PenFor): void {
    for (const one of this.all.values()) {
      one.mark(penFor, this.colorOf(one.by));
    }
  }
  close(): void {
    this.fresh.close();
    this.unseen.close();
    clearTimeout(this.timer);
    this.leave();
  }
}
