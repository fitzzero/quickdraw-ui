// Who stays in the bar when there is little room. The bar never gets wider than the window, however many buttons
// there are.

export interface Shared {
  /** So many of them stay, from the first one on. The others go behind "More". */
  readonly count: number;
  /** So wide is the first one. That's a name, and the only one that can do with less. */
  readonly name: number;
}
/** How wide some buttons are by themselves: the name, and the others in their order. */
export interface Widths {
  readonly name: number;
  /** With less than this, one couldn't read anything of it, or hit it. */
  readonly least: number;
  readonly others: readonly number[];
  /** The button that is only there when not all others are. */
  readonly more: number;
  /** Something always stands behind it. So it's there in any case. */
  readonly hasMore?: boolean;
}
/** As many as there is room for. When it isn't enough for all of them, "More" needs some of it as well. */
export function share(
  room: number,
  { name, least, others, more, hasMore = false }: Widths,
): Shared {
  let count = others.length;
  let taken = others.reduce((sum, one) => sum + one, 0);
  if (hasMore || least + taken > room) {
    taken += more;
    while (count > 0 && least + taken > room) {
      count -= 1;
      taken -= others[count] ?? 0;
    }
  }
  return { count: count + 1, name: Math.max(least, Math.min(name, room - taken)) };
}
