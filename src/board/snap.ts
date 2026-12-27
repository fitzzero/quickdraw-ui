// What a hand clicks into that pulls something. One pulls roughly and gets something exact: the edge of a neighbor, the
// same distance as between two others, the size of the one beside it, or a dot. It holds on lightly, so one gets out of
// it by going on. And for as long as somebody pulls, it remembers what it holds. Otherwise it would flicker between two
// things that are as near.

/** Something that a number can click into: the place of an edge, or a size. */
export interface Goal {
  readonly at: number;
  /** The same one has the same key in each picture. */
  readonly key: string;
  /** It's one of the dots. There is one near everywhere, so they only count where nothing else is. */
  readonly isDot?: true;
}
/** How far off a hand may be, in the pixels in which the goals count. */
export interface Off {
  readonly most: number;
  /** So far it may go back and forth, and nothing changes. */
  readonly tremble: number;
}
/** A hand trembles by two pixels of the window to each side. */
const TREMBLE = 4;
/**
 * Whoever only presses doesn't see the edges of what comes of that, and neither does anybody who lets go where there is no
 * room. They only say about where it goes, so they may be off by so many times more.
 */
const ABOUT = 3;
/** So far beside something stands how large it is, in pixels of the window. */
export const BESIDE = 9;
/** `reach` is in pixels of the window. So it's as easy from afar as from near. */
export const offBy = (reach: number, zoom: number): Off => ({
  most: reach / zoom,
  tremble: TREMBLE / zoom,
});
export const about = ({ most, tremble }: Off): Off => ({ most: most * ABOUT, tremble });

/** So little is only a mistake of the computer, and not of the hand. */
const NOTHING = 1e-6;
/** What a hand holds that pulls one number. There is one for each pull. */
export class Hold<One extends Goal> {
  private held: string | undefined;

  /**
   * Those that aren't too far from here, the nearest one first. Another one has to be noticeably nearer than what it holds.
   */
  near(at: number, goals: readonly One[], { most, tremble }: Off): readonly One[] {
    const isHeld = ({ key }: One): boolean => key === this.held;
    const farTo = (goal: One): number => Math.abs(goal.at - at) - (isHeld(goal) ? tremble : 0);
    return goals
      .filter((goal) => farTo(goal) <= most + NOTHING)
      .sort((one, two) => {
        const more = farTo(one) - farTo(two);
        return Math.abs(more) > NOTHING ? more : Number(isHeld(two)) - Number(isHeld(one));
      });
  }
  /** From now on it holds this one, or nothing. */
  keep(goal: One | undefined): void {
    this.held = goal?.key;
  }
}

// --- the dots

/** So far the dots stand from each other on a board that nobody has zoomed. */
const STEP = 24;
/** And at least so far in the window. From afar, one only sees every second one. */
const LEAST = 16;
/** From one dot that one sees to the next one, in pixels of the board. */
export function dotsApart(zoom: number): number {
  let step = STEP;
  while (step * zoom < LEAST) {
    step *= 2;
  }
  while (step * zoom >= LEAST * 2) {
    step /= 2;
  }
  return step;
}
/** The dots around this place. */
export function dotsNear(at: number, apart: number): readonly Goal[] {
  const middle = Math.round(at / apart);
  return [middle, middle - 1, middle + 1].map((k) => ({
    ...{ at: k * apart, key: `dot ${k}`, isDot: true },
  }));
}
