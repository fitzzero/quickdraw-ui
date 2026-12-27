// Who else is at this board: a round sign for each of them, at its upper right edge. A press on one follows them.
import { keyOf } from "#board/whereabouts";
import type { Who } from "#board/wire";
import type { Color } from "#skin/skin";
import { css } from "#twin/color";
import { STAR } from "#web/board/other";
import { put } from "#web/board/put";
import { isDarkInk } from "#web/letters/units";

export interface Person {
  readonly who: Who;
  readonly color: Color;
  readonly isAway: boolean;
  readonly isFollowed: boolean;
}
/** With more of them, there is a number. Below `ROOMY`, two signs leave room for the tools and the title. */
const [MOST, FEW, ROOMY] = [5, 2, 1100];
const [LIGHT, DARK] = ["#ffffff", "#121316"];

export class People {
  readonly element = document.createElement("div");
  /** Each sign stays the same as long as they are there. Otherwise a press would take the focus away with it. */
  private readonly signs = new Map<string, HTMLButtonElement>();
  private readonly rows = new Map<string, HTMLButtonElement>();
  private readonly others = document.createElement("button");
  private readonly menu = document.createElement("div");
  private all: readonly Person[] = [];
  private most = MOST;
  private open = false;

  /** `isByHand` is false for a key: whoever came here with those wants to stay here. */
  constructor(onPress: (person: Person, isByHand: boolean) => void) {
    const { element, others, menu } = this;
    element.className = "people";
    element.setAttribute("role", "group");
    element.setAttribute("aria-label", "Who is here");
    others.type = "button";
    others.className = "more";
    menu.className = "choose roster";
    menu.hidden = true;
    // The board keeps the focus while a hand presses here.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("click", ({ target, detail }) => this.click(target, detail, onPress));
  }
  get isOpen(): boolean {
    return this.open;
  }
  close(): void {
    if (this.open) {
      this.open = false;
      this.syncMenu();
    }
  }
  fit(wide: number): void {
    const most = wide < ROOMY ? FEW : MOST;
    if (most !== this.most) {
      this.most = most;
      this.show(this.all);
    }
  }
  private click(
    target: EventTarget | null,
    detail: number,
    onPress: (person: Person, isByHand: boolean) => void,
  ): void {
    const button = target instanceof Element ? target.closest("button") : null;
    if (!button) {
      return;
    }
    if (button === this.others) {
      this.open = !this.open;
      this.syncMenu();
      return;
    }
    const person = this.all.find(({ who }) => {
      const key = keyOf(who);
      return this.signs.get(key) === button || this.rows.get(key) === button;
    });
    if (person) {
      if (detail > 0 && this.rows.get(keyOf(person.who)) === button) {
        this.close();
      }
      onPress(person, detail > 0);
    }
  }
  /** The one who came first is the first here. They stand at the edge, so nobody moves when somebody comes. */
  show(all: readonly Person[]): void {
    const { signs, rows, element, others, menu, most } = this;
    this.all = all;
    const first = all.slice(0, most);
    const followed = all.find(({ isFollowed }) => isFollowed);
    const some =
      followed && !first.includes(followed) ? [...first.slice(0, most - 1), followed] : first;
    const shown = some.map((person) => this.signFor(person));
    prune(signs, new Set(some.map(({ who }) => keyOf(who))));
    prune(rows, new Set(all.map(({ who }) => keyOf(who))));
    const more = all.length - some.length;
    if (more === 0) {
      this.open = false;
    }
    others.textContent = `+${more}`;
    others.title = `${more} more`;
    put(menu, more > 0 ? all.map((person) => this.rowFor(person)) : []);
    this.syncMenu();
    put(element, [...(more > 0 ? [others] : []), ...shown.reverse(), menu]);
  }
  private syncMenu(): void {
    this.menu.hidden = !this.open;
    this.others.setAttribute("aria-expanded", String(this.open));
  }
  private signFor(person: Person): HTMLButtonElement {
    const { who, isAway, isFollowed } = person;
    const key = keyOf(who);
    const sign = this.signs.get(key) ?? newSign(who);
    this.signs.set(key, sign);
    const away = isAway ? ", who isn't here right now" : "";
    const says = isFollowed ? `You follow ${who.name}${away}` : `Follow ${who.name}`;
    sign.title = says;
    sign.setAttribute("aria-label", says);
    dress(sign, person);
    return sign;
  }
  private rowFor(person: Person): HTMLButtonElement {
    const { who } = person;
    const key = keyOf(who);
    const row = this.rows.get(key) ?? newRow(who);
    this.rows.set(key, row);
    row.title = person.isFollowed ? `You follow ${who.name}` : `Follow ${who.name}`;
    dress(row, person);
    return row;
  }
}
function dress(button: HTMLButtonElement, { color, isAway, isFollowed }: Person): void {
  button.setAttribute("aria-pressed", String(isFollowed));
  button.classList.toggle("away", isAway);
  button.style.setProperty("--own", css(color));
  const face = button.querySelector("b");
  if (face) {
    face.style.color = isDarkInk(color) ? LIGHT : DARK;
  }
}
function prune(map: Map<string, HTMLButtonElement>, keep: ReadonlySet<string>): void {
  for (const key of [...map.keys()].filter((one) => !keep.has(one))) {
    map.delete(key);
  }
}
/** The first letter of their name, or a star for an agent. */
function newFace({ name, isAgent }: Who): HTMLElement {
  const face = document.createElement("b");
  if (isAgent) {
    face.innerHTML = STAR;
  } else {
    face.textContent = ([...name.trim()][0] ?? "?").toUpperCase();
  }
  return face;
}
function newSign(who: Who): HTMLButtonElement {
  const sign = document.createElement("button");
  sign.type = "button";
  sign.append(newFace(who));
  return sign;
}
function newRow(who: Who): HTMLButtonElement {
  const [row, face, label] = [
    document.createElement("button"),
    newFace(who),
    document.createElement("span"),
  ];
  row.type = "button";
  face.setAttribute("aria-hidden", "true");
  label.textContent = who.name;
  row.append(face, label);
  return row;
}
