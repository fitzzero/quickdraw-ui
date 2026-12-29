// The page around the looks: a drawing that runs as in any app. One of its boxes stays empty, and the looks go in there.
import type { Filled } from "#draw/fill";
import { prepare } from "#engine/page";
import { Lab } from "#web/lab/drawing";
import { look, lookForFinger } from "#web/lab/look";
import type { Acts, Now } from "#web/lab/now";
import type { Skin } from "#skin/skin";
import { onDesk, onPhone } from "#web/lab/page";
import { play, type Playing } from "#web/start";

/** So many pixels of the choice beside it are in sight as well. So one sees that there are more. */
const BESIDE = 24;
export class Around {
  private readonly element: HTMLElement;
  private readonly now: () => Now;
  private readonly acts: Acts;
  private readonly playing: Playing;
  private readonly skin: Skin;
  private isPhone: boolean;

  constructor(element: HTMLElement, isPhone: boolean, now: () => Now, acts: Acts) {
    [this.element, this.isPhone, this.now, this.acts] = [element, isPhone, now, acts];
    this.skin = matchMedia("(pointer: coarse)").matches ? lookForFinger : look;
    this.playing = play(element, this.filled(), { skin: this.skin, isPlain: true });
  }
  private filled(): Filled {
    return (this.isPhone ? onPhone : onDesk)(this.now(), this.acts);
  }
  show(): void {
    this.playing.show(this.filled());
  }
  /** The part or the page that one looks at is in sight in the list, however long that is. */
  find(): void {
    this.element.querySelector("a[aria-current]")?.scrollIntoView({ block: "nearest" });
  }
  /** What somebody has chosen is in sight in its row, also where an app has more skins than fit beside each other. */
  reach(): void {
    for (const here of this.element.querySelectorAll("a[aria-current]")) {
      const row = here.closest(".v");
      if (row) {
        const [own, all] = [here.getBoundingClientRect(), row.getBoundingClientRect()];
        const after = Math.max(0, own.right + BESIDE - all.right);
        const before = Math.max(0, all.left + BESIDE - own.left);
        row.scrollLeft += after - before;
      }
    }
  }
  /** The window is as wide as a phone by now, or isn't any more. That's another page, with another room for the looks. */
  turn(isPhone: boolean): void {
    this.isPhone = isPhone;
    this.show();
  }
  /** The box that this page leaves empty. */
  get room(): Element {
    const { cells } = prepare(Lab, this.isPhone ? "Lab phone" : "Lab", this.skin);
    const id = cells.find(({ box }) => box.name === "Looks")?.id;
    return this.element.querySelector(`.b${id}`) ?? this.element;
  }
  close(): void {
    this.playing.close();
  }
}
