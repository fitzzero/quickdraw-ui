// A list of all keys of the board. The tools say theirs themselves.
import { GROUPS } from "#web/board/tools";

/** Those that aren't about a tool. On a Mac, it's Cmd in place of Ctrl. */
const OTHERS: readonly (readonly [keys: string, does: string])[] = [
  ["Esc", "Back to Select, or out of a box"],
  ["Enter", "Types in what is selected"],
  ["E", "Opens the editor, or closes it"],
  ["F2", "Goes into the name there"],
  ["Del", "Deletes it"],
  ["Shift", "One more is selected, or one less"],
  ["Ctrl A", "Selects all pages and sentences"],
  ["Space", "Pushes the board while you hold it"],
  ["Alt", "Nothing snaps while you hold it"],
  ["Ctrl C, X, V", "Copies, cuts and pastes"],
  ["Ctrl D", "One more of it"],
  ["Ctrl Z", "Takes back. With Shift, does it again"],
  [">", "An arrow from there, with the arrow keys and Enter"],
  ["Home", "The whole board"],
  ["+  −  0", "Nearer, further away, and as large as it is"],
  ["1  2  3  4", "From the front, the left, the right, and as on a table"],
  ["Ctrl K", "Finds a page"],
  ["/", "Writes in a thread"],
  ["?", "This list"],
];

export class AllKeys {
  readonly element = document.createElement("div");
  /** What had the focus before. */
  private before: HTMLElement | undefined;

  constructor() {
    const { element } = this;
    [element.className, element.hidden, element.tabIndex] = ["all-keys", true, -1];
    element.setAttribute("role", "dialog");
    element.setAttribute("aria-label", "All keys");
    const tools = GROUPS.flat().map(({ keys, says }) => [keys.charAt(0).toUpperCase(), says]);
    element.append(listOf("Tools", tools), listOf("And besides", OTHERS));
    // A press on the board closes it, but one in here doesn't.
    element.addEventListener("pointerdown", (event) => event.stopPropagation());
  }
  get isOpen(): boolean {
    return !this.element.hidden;
  }
  /** Opens it, or closes it again. */
  turn(): void {
    const { element, isOpen } = this;
    if (isOpen) {
      this.close();
      return;
    }
    const { activeElement } = element.getRootNode() as ShadowRoot;
    this.before = activeElement instanceof HTMLElement ? activeElement : undefined;
    element.hidden = false;
    element.focus({ preventScroll: true });
  }
  /** Says whether it was open. */
  close(): boolean {
    const { element, isOpen, before } = this;
    if (isOpen) {
      const hadFocus = element.matches(":focus-within");
      element.hidden = true;
      if (hadFocus) {
        before?.focus({ preventScroll: true });
      }
    }
    return isOpen;
  }
}
function listOf(says: string, all: readonly (readonly (string | undefined)[])[]): HTMLElement {
  const [part, head, list] = ["section", "h2", "dl"].map((tag) => document.createElement(tag)) as [
    HTMLElement,
    HTMLElement,
    HTMLElement,
  ];
  head.textContent = says;
  for (const [keys = "", does = ""] of all) {
    const [key, words] = [document.createElement("dt"), document.createElement("dd")];
    for (const one of keys.split(/ {2}/)) {
      const kbd = document.createElement("kbd");
      kbd.textContent = one;
      key.append(kbd);
    }
    words.textContent = does;
    list.append(key, words);
  }
  part.append(head, list);
  return part;
}
