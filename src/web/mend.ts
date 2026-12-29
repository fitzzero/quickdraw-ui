// Brings what stands in an element in line with other HTML, and leaves alone whatever is the same. So whoever has the focus in there
// keeps it, and a screen reader that goes through a table stays where it is, however often its numbers change.
import { moveBefore } from "#web/focus";

/** A row of a list goes by the name of the thing that it's about. Everything else goes by its place. */
const nameOf = (one: Element): string | undefined =>
  (one.matches("li") && one.querySelector("[data-told]")?.getAttribute("data-told")) || undefined;
const isLike = (one: Element, other: Element): boolean =>
  one.localName === other.localName && nameOf(one) === undefined;

export function mend(home: Element, html: string): void {
  const next = document.createElement("template");
  next.innerHTML = `<div>${html}</div>`;
  const wanted = next.content.firstElementChild;
  if (!wanted) {
    return;
  }
  const names = new Set([...wanted.querySelectorAll("li")].map(nameOf));
  const kept = new Map<string, Element>();
  for (const row of home.querySelectorAll("li")) {
    const name = nameOf(row);
    if (name !== undefined && names.has(name)) {
      kept.set(name, row);
    } else {
      // Now, or all others would have to go past it.
      row.remove();
    }
  }
  fill(home, wanted, kept);
}
/** Puts into one element what is in the other one. What has a name is in `kept`, wherever it stood. */
function fill(home: Element, wanted: Element, kept: ReadonlyMap<string, Element>): void {
  let at = home.firstElementChild;
  for (const one of [...wanted.children]) {
    const name = nameOf(one);
    const known = name === undefined ? (at && isLike(at, one) ? at : undefined) : kept.get(name);
    if (!known) {
      const isList = one.matches("ul");
      // A row of a new list can stand in another one by now. So this one comes empty, and is filled like all others.
      const own = isList ? (one.cloneNode() as Element) : one;
      home.insertBefore(own, at);
      if (isList) {
        fill(own, one, kept);
      }
      continue;
    }
    if (known === at) {
      at = at.nextElementSibling;
    } else {
      moveBefore(home, known, at);
    }
    become(known, one, kept);
  }
  while (at) {
    const gone = at;
    at = at.nextElementSibling;
    // A row with a name is wanted, or it wouldn't be here any more. So it's about to go to another list.
    if (nameOf(gone) === undefined) {
      gone.remove();
    }
  }
}
function become(one: Element, wanted: Element, kept: ReadonlyMap<string, Element>): void {
  if (one.isEqualNode(wanted)) {
    return;
  }
  for (const name of one.getAttributeNames()) {
    if (!wanted.hasAttribute(name)) {
      one.removeAttribute(name);
    }
  }
  for (const { name, value } of wanted.attributes) {
    if (one.getAttribute(name) !== value) {
      one.setAttribute(name, value);
    }
  }
  if (wanted.childElementCount > 0) {
    fill(one, wanted, kept);
  } else if (one.textContent !== wanted.textContent) {
    one.textContent = wanted.textContent;
  }
}
