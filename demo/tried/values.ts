// What code gives to a page with a table, at random. Some of it changes from time to time, and all else stays the same.
import type { Tree } from "@fitzzero/quickdraw-ui/bones";
import { bold, code, type Drawing, type Filled, link, words } from "@fitzzero/quickdraw-ui/draw";
import type { Dice } from "#board/robot";
import { type Needed, needs } from "#bones/needs";
import { isUsed } from "#bones/tree";

const SAYS = ["Go", "a", "Ada", "Halfway there", "Wednesday, 14:20", "1,024.50", "Two\nlines", ""];
/** Some of what one only reads says the same as others, and looks different. */
const READ = [
  ...[...SAYS, bold("Ada"), code("Ada"), words("Halfway ", bold("there"))],
  ...[link("there", "/there"), link("there", () => undefined)].map((one) => words("Halfway ", one)),
];
/** So many rows are more than a page has at once, when it's known how high each of them is. */
const LONG = 260;

/** All that code gives right now. Whatever hasn't changed is the same whenever somebody asks. */
export class Given {
  private readonly tree: Tree;
  private readonly dice: Dice;
  /** Some lists are long ones. */
  private readonly hasLong: boolean;
  private readonly known = new Map<string, unknown>();
  constructor(tree: Tree, dice: Dice, hasLong: boolean) {
    [this.tree, this.dice, this.hasLong] = [tree, dice, hasLong];
  }
  /** Some of it is something else from now on, but never what is kept: which rows there are, or which columns as well. */
  change(kept?: "rows" | "columns"): void {
    const { known, dice } = this;
    const chance = dice.pick([0.02, 0.1, 0.5]);
    for (const key of [...known.keys()]) {
      const isKept = key.endsWith(" items") && (kept === "columns" || !key.includes("#"));
      if (dice.next() < chance && !(kept && isKept)) {
        known.delete(key);
      }
    }
  }
  filled(): Filled {
    const values = this.all(needs(this.tree, "Page"), "");
    return { drawing: this.tree as Drawing, screen: "Page", values };
  }
  private once<T>(key: string, make: () => T): T {
    const { known } = this;
    if (!known.has(key)) {
      known.set(key, make());
    }
    return known.get(key) as T;
  }
  private all({ own, states, inside, box }: Needed, at: string): object {
    const { dice } = this;
    const nothing = (): void => undefined;
    const isOn = { on: this.once(`${at} on`, () => dice.next() < 0.3) };
    // Only the head of a table shows it.
    const sorted = this.once(`${at} sorted`, () => dice.pick(["up", "down", undefined, undefined]));
    const ownOf = (name: string): unknown =>
      name === "says" || name === "value"
        ? this.once(`${at} ${name}`, () => dice.pick(isUsed(box.kind) ? SAYS : READ))
        : ({ to: "/there", on: isOn.on }[name] ?? nothing);
    const is = (): string | null => (dice.next() < 0.2 ? null : dice.pick(states));
    return {
      ...Object.fromEntries(own.map((name) => [name, ownOf(name)])),
      ...(own.length > 0 && box.kind !== "field" && { sorted }),
      ...Object.fromEntries(inside.map((kid) => [kid.key, this.valueOf(kid, at)])),
      ...(states.length > 0 && { is: this.once(`${at} is`, is) }),
      ...(box.row && !box.kind && { ...isOn, onPress: nothing }),
    };
  }
  private valueOf(needed: Needed, before: string): unknown {
    const at = `${before}/${needed.key}`;
    if (needed.group !== "rows") {
      return this.all(needed, at);
    }
    // The columns that code gives are the same ones in every row, or others in each.
    const home = at.length % 2 === 0 ? at : at.replaceAll(/#\d+/g, "");
    const items = this.once(`${home} items`, () => this.itemsFor(needed, before));
    // Each row is a new one, although its item is still the same.
    return { items, shared: {}, row: (item: number) => this.all(needed, `${at}#${item}`) };
  }
  private itemsFor({ box }: Needed, before: string): readonly number[] {
    const { dice, hasLong } = this;
    const isLong = hasLong && box.high !== undefined && !before.includes("#");
    const count = isLong ? LONG + dice.below(20) : dice.below(before.includes("#") ? 6 : 30);
    const all = Array.from({ length: count }, (_, k) => k);
    return dice.next() < 0.3 ? dice.shuffle(all) : all.slice(dice.below(3));
  }
}
