// The table of places: where shapes are on the screen, how big they are there, and what can be seen of
// them. It counts in pixels of the screen.

/**
 * Numbers for each place: x, y, round, scale | left, top, right and bottom of what can be seen | how much one sees, for
 * whatever has come toward the hand the row that says how it stands there, or 0, the place around it, or 0, and the row of the
 * camera through which one sees it, or 0. What the place around it cuts off is gone here as well. So a box with round corners
 * keeps them while it's half out of sight.
 */
export const PLACE = 12;
/**
 * From where one looks at points in space, as three times four numbers: how far to the right each point is seen, how far down,
 * and how far away. The first two are divided by the last one, and then they count from the corner of the box, in pixels of
 * the page.
 */
export type Camera = readonly number[];
/** Nothing is seen through one from closer than that. Whoever draws leaves out what lies behind it. */
export const NEAREST = 0.05;

/**
 * Layout cuts off what is smaller than a 64th of a pixel, so what should be exactly half a pixel can
 * be a bit less. It's rounded up all the same.
 */
export const TIE = 0.02;

/** What can be seen of a shape. */
export interface Clip {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly round: number;
  /**
   * The same for whoever draws it. Where the window or an outer box cuts off a box with round corners, this goes on to where
   * the box ends, and slot 10 (`around`) cuts it off within the window. Otherwise its round corners would stand at the cut.
   */
  readonly drawn?: Clip;
}
const NOTHING: Clip = { left: 0, top: 0, right: 0, bottom: 0, round: 0 };
export class Places {
  data = new Float32Array(256 * PLACE);
  count = 0;
  clear(): void {
    this.count = 0;
  }
  /**
   * `scale` says how big a pixel of the page is on the screen. While something moves, its edges may
   * stand between two pixels, or they would tremble. The painter rounds everything else. With 1 for `much`,
   * one sees all of it, and with less, what lies behind it shines through.
   */
  add(
    x: number,
    y: number,
    scale: number,
    clip: Clip,
    isMoving = false,
    much = 1,
    around = 0,
  ): number {
    const at = this.count * PLACE;
    if (at === this.data.length) {
      const before = this.data;
      this.data = new Float32Array(at * 2);
      this.data.set(before);
    }
    const { round, left, top, right, bottom } = clip.drawn ?? clip;
    const size = isMoving ? -scale : scale;
    this.data.set([x, y, round, size, left, top, right, bottom, much, 0, around, 0], at);
    return this.count++;
  }
  /** Takes over all rows of another table. */
  copy({ data, count }: Places): void {
    if (this.data.length !== data.length) {
      this.data = data.slice();
    }
    this.data.set(data);
    this.count = count;
  }
  /** Whatever has this place is seen through a camera, which gets a row of its own. */
  look(place: number, camera: Camera): void {
    const row = this.add(0, 0, 1, NOTHING);
    this.data.set(camera, row * PLACE);
    this.data[place * PLACE + 11] = row;
  }
  /** Whatever has this place is cut off by that other place from outside. */
  around(place: number, outer: number): void {
    this.data[place * PLACE + 10] = outer;
  }
  /** Adds a straight outer clip row with the same motion state as what it cuts off. */
  cut({ left, top, right, bottom }: Clip, scale: number, isMoving = false): number {
    return this.add(0, 0, scale, { left, top, right, bottom, round: 0 }, isMoving);
  }
}
