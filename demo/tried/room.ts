// A room for a page that a test looks into: element by element, as one sees and hears it.
import type { Tree } from "@fitzzero/quickdraw-ui/bones";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { join } from "#bones/address";
import { prepare } from "#engine/page";

/** A room for one page, out of sight, but laid out. */
export class Room {
  readonly page = document.createElement("div");
  private readonly host = document.createElement("div");
  private readonly root = this.host.attachShadow({ mode: "open" });
  constructor(wide = 390, high = 844) {
    this.host.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none";
    this.page.style.cssText = `width:${wide}px;height:${high}px`;
    this.root.append(this.page);
    document.body.append(this.host);
  }
  /** What one would see and hear there, element by element. */
  get html(): readonly string[] {
    const all = [...this.page.querySelectorAll<HTMLElement>(":scope>:not(canvas)")];
    return all.flatMap((one) => [...sayAll(one)]);
  }
  /** The same, and all style sheets. */
  get says(): readonly string[] {
    const sheets = [...this.root.querySelectorAll("style[data-qd]")];
    return [...this.html, ...sheets.flatMap(({ outerHTML }) => outerHTML.split("\n"))];
  }
  /**
   * The elements of all boxes by their addresses, but for lists and what is in their rows. What lies on top has one more
   * around it, and a field for many lines has one in it.
   */
  elements(tree: Tree, page: string): Elements {
    const { cells } = prepare(tree, page, bones);
    const pathOf = (at: number): string => {
      const { within = -1, box } = cells[at] ?? {};
      return within < 0 || !box ? page : join(pathOf(within), box.name);
    };
    return new Map(
      cells.flatMap(({ id, at, rows }) => {
        const element = this.page.querySelector(`.b${id}`);
        const own =
          element && !rows
            ? [
                element,
                element.closest(`.o:has(>.b${id})`),
                element.querySelector(":scope>textarea"),
              ]
            : [];
        return own.length > 0 ? [[pathOf(at), own.filter((one) => one !== null)] as const] : [];
      }),
    );
  }
  empty(): void {
    this.root.replaceChildren(this.page);
    this.page.replaceChildren();
  }
  leave(): void {
    this.host.remove();
  }
}

/** The elements of boxes, by their addresses. */
export type Elements = ReadonlyMap<string, readonly Element[]>;
/**
 * Which row Tab goes to depends on what somebody did before, so that isn't in here. Neither is where a menu stood that
 * nobody sees right now, how wide the columns of a table were that isn't there, nor whether a picture has come already.
 */
function* sayAll(element: HTMLElement): Generator<string> {
  const isAway = element.style.visibility === "hidden" || element.getClientRects().length === 0;
  const isCheck =
    element instanceof HTMLInputElement &&
    (element.type === "checkbox" || element.type === "radio");
  const isField =
    (element instanceof HTMLInputElement && !isCheck) || element instanceof HTMLTextAreaElement;
  const about = [
    ...(isCheck && element.checked ? ['checked=""'] : []),
    ...[...element.attributes]
      .filter(
        ({ name, value }) =>
          !["aria-level", "tabindex"].includes(name) &&
          !(name === "style" && (value === "" || isAway)) &&
          !(name === "value" && isField) &&
          !(name === "checked" && isCheck),
      )
      .map(({ name, value }) => {
        const isOpen = name === "data-picture";
        // In which order its style has come together, nobody sees, and neither whether a build or a script has written it.
        const said =
          name === "style"
            ? element.style.cssText.split(/;\s*/).filter(Boolean).sort().join(";")
            : value;
        return `${name}="${isOpen ? "" : said}"`;
      }),
  ];
  // What stands in a field, only the field itself knows. Its HTML says what stood there at the beginning.
  const words = isCheck
    ? []
    : isField
      ? [element.value]
      : [...element.childNodes].flatMap((node) => (node instanceof Text ? node.data : []));
  yield [tagOf(element), ...about.sort(), ...words.filter((one) => one !== "")].join(" ");
  for (const kid of element.children) {
    yield* sayAll(kid as HTMLElement);
  }
  yield `end of ${tagOf(element)}`;
}
/** Which title is the main one, a new page says with its tag, and one that has changed in `aria-level`. */
const tagOf = (element: Element): string => {
  const level = element.getAttribute("aria-level");
  return level !== null && element.matches("h1,h2") ? `H${level}` : element.tagName;
};
