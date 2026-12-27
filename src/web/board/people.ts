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
/** With more of them, there is a number. */
const MOST = 5;
const [LIGHT, DARK] = ["#ffffff", "#121316"];

export class People {
  readonly element = document.createElement("div");
  /** Each sign stays the same as long as they are there. Otherwise a press would take the focus away with it. */
  private readonly signs = new Map<string, HTMLButtonElement>();
  private readonly others = document.createElement("div");
  private all: readonly Person[] = [];

  /** `isByHand` is false for a key: whoever came here with those wants to stay here. */
  constructor(onPress: (person: Person, isByHand: boolean) => void) {
    const { element, others, signs } = this;
    element.className = "people";
    element.setAttribute("role", "group");
    element.setAttribute("aria-label", "Who is here");
    others.className = "more";
    // The board keeps the focus while a hand presses here.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("click", ({ target, detail }) => {
      const sign = target instanceof Element && target.closest("button");
      const person = this.all.find(({ who }) => sign && signs.get(keyOf(who)) === sign);
      if (person) {
        onPress(person, detail > 0);
      }
    });
  }
  /** The one who came first is the first here. They stand at the edge, so nobody moves when somebody comes. */
  show(all: readonly Person[]): void {
    const { signs, element, others } = this;
    this.all = all;
    const first = all.slice(0, MOST);
    const followed = all.find(({ isFollowed }) => isFollowed);
    const some =
      followed && !first.includes(followed) ? [...first.slice(0, MOST - 1), followed] : first;
    const shown = some.map((person) => this.signFor(person));
    const keys = new Set(some.map(({ who }) => keyOf(who)));
    for (const key of [...signs.keys()].filter((one) => !keys.has(one))) {
      signs.delete(key);
    }
    const more = all.length - some.length;
    others.textContent = `+${more}`;
    others.title = `${more} more`;
    put(element, [...(more > 0 ? [others] : []), ...shown.reverse()]);
  }
  private signFor({ who, color, isAway, isFollowed }: Person): HTMLButtonElement {
    const { signs } = this;
    const sign = signs.get(keyOf(who)) ?? newSign(who);
    signs.set(keyOf(who), sign);
    const away = isAway ? ", who isn't here right now" : "";
    const says = isFollowed ? `You follow ${who.name}${away}` : `Follow ${who.name}`;
    sign.title = says;
    sign.setAttribute("aria-label", says);
    sign.setAttribute("aria-pressed", String(isFollowed));
    sign.classList.toggle("away", isAway);
    sign.style.setProperty("--own", css(color));
    sign.style.color = isDarkInk(color) ? LIGHT : DARK;
    return sign;
  }
}
/** The first letter of their name, or a star for an agent. */
function newSign({ name, isAgent }: Who): HTMLButtonElement {
  const [sign, face] = [document.createElement("button"), document.createElement("b")];
  sign.type = "button";
  if (isAgent) {
    face.innerHTML = STAR;
  } else {
    face.textContent = ([...name.trim()][0] ?? "?").toUpperCase();
  }
  sign.append(face);
  return sign;
}
