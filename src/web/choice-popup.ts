// Popup DOM scrolling, `many`-row chain resolution, chip DOM rendering, label/chip signature
// formatting, and ARIA announcements for `ChoiceState`. Loaded lazily through `#choice-kit`.
import {
  activeRowChoiceOf,
  type Cell,
  chosenAt,
  chosenChipsOf,
  chosenLabelOf,
  handsOf,
  isChoiceSampleOpen,
  isOff,
  isSearchChoice,
  markCustomSelect,
  optionsIn,
  type Part,
  type PopupState,
  type Spot,
} from "#engine/options";
import { chipsHtmlOf } from "#twin/choice";
import { hintIn, saidOf } from "#twin/says";
import type { Stage } from "#web/hands";
import type { Own } from "#web/own";
import { setAll } from "#web/rows";
import type { Tops } from "#web/tops";
import type { Change, Twin } from "#web/twin";

export type { Stage } from "#web/hands";
export type { Own } from "#web/own";
export { setAll } from "#web/rows";
export type { Tops } from "#web/tops";
export type { Change, Twin } from "#web/twin";

export interface ChoiceHost {
  readonly stage: Stage;
  readonly tops: Tops;
  readonly own: Own;
}

export interface ChoiceEntry {
  readonly spot: Spot;
  isOpen: boolean;
  lastSampleOpen: boolean;
  query: string;
  searchedQuery: string;
  markedIndex: number;
  isWaiting: boolean;
  controller: AbortController | undefined;
  staleOptions: unknown;
  awaitingFresh: boolean;
  chipsSignature: string;
  lastAnnounced: string;
  typeBuffer: string;
  typedAt: number;
  pressingPopup: boolean;
}

export function createChoiceEntry(spot: Spot): ChoiceEntry {
  const [given, cell] = [spot.part.given[spot.at], spot.part.list.cells[spot.at] as Cell];
  const isOpen = isChoiceSampleOpen(given);
  const markedIndex = cell.box.several ? 0 : Math.max(0, chosenAt(given));
  return {
    ...{ spot, isOpen, lastSampleOpen: isOpen, query: "", searchedQuery: "", markedIndex },
    ...{ isWaiting: isOpen && handsOf(given).options === undefined, controller: undefined },
    ...{ staleOptions: undefined, awaitingFresh: false, chipsSignature: chipsSigOf(spot) },
    ...{ lastAnnounced: "", typeBuffer: "", typedAt: 0, pressingPopup: false },
  };
}

export function choiceControlAt(twin: Twin, { part, at }: Spot): HTMLElement {
  const box = twin.elementAt(part, at);
  const cell = part.list.cells[at] as Cell;
  const inner =
    isSearchChoice(cell.box) && cell.box.several
      ? box.firstElementChild?.lastElementChild
      : box.firstElementChild;
  return (inner ?? box) as HTMLElement;
}

export function joinedMarkedIndexOf(control: HTMLElement): number | undefined {
  const match = /-(\d+)$/.exec(control.getAttribute("aria-activedescendant") ?? "");
  return match ? Number(match[1]) : undefined;
}

export function restoreJoinedSearch(
  spot: Spot,
  cell: Cell,
  control: HTMLElement,
  entry: { query: string; isOpen: boolean; markedIndex: number },
): void {
  if (!(control instanceof HTMLInputElement)) {
    return;
  }
  const chosen = cell.box.several
    ? ""
    : chosenLabelOf(spot.part, spot.at, spot.part.given[spot.at]);
  if (control.value !== chosen) {
    entry.query = control.value;
  }
  if (control.getAttribute("aria-expanded") === "true") {
    entry.isOpen = true;
    const markedIndex = joinedMarkedIndexOf(control);
    if (markedIndex !== undefined) {
      entry.markedIndex = markedIndex;
    }
  }
}

export function upgradeSelectDom(twin: Twin, spot: Spot, cell: Cell): void {
  markCustomSelect(spot.part, spot.at);
  const select = twin.elementAt(spot.part, spot.at).firstElementChild;
  if (select instanceof HTMLSelectElement) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "in";
    button.textContent = selectLabelOf(spot.part, cell);
    setAll(button, saidOf(spot.part, cell));
    select.replaceWith(button);
  }
}

export function syncSeveralChipsDom(
  twin: Twin,
  spot: Spot,
  cell: Cell,
  input: HTMLInputElement,
): void {
  const container = input.parentElement;
  if (container) {
    for (const chip of [...container.querySelectorAll(":scope>span.c")]) {
      chip.remove();
    }
    const chips = chosenChipsOf(spot.part, spot.at, spot.part.given[spot.at]);
    input.insertAdjacentHTML(
      "beforebegin",
      chipsHtmlOf(chips, isOff(cell, spot.part.given[spot.at])),
    );
  }
  twin.fields.note(spot);
}

export function syncControlSaid(spot: Spot, cell: Cell, control: HTMLElement): void {
  setAll(control, saidOf(spot.part, cell));
}

export function restoreControlValue(spot: Spot, cell: Cell, control: HTMLElement): void {
  if (control instanceof HTMLInputElement) {
    const restored = cell.box.several
      ? ""
      : chosenLabelOf(spot.part, spot.at, spot.part.given[spot.at]);
    if (control.value !== restored) {
      control.value = restored;
    }
  }
}

export function applyChoiceChange(stage: Stage, spot: Spot, change: Change | undefined): void {
  if (stage.followChange && change) {
    stage.followChange(change, true);
  } else {
    stage.change(spot);
  }
}

export function rowChainOf(twin: Twin, part: Part): readonly Part[] {
  const chain: Part[] = [];
  let cur: Part | undefined = part;
  while (cur && cur !== twin.part) {
    chain.unshift(cur);
    cur = twin.homeOf(cur)?.part;
  }
  return chain;
}

export function clearRowOpen(twin: Twin, pageOptionsAt: number): void {
  const id = twin.part.list.cells[pageOptionsAt]?.id;
  const prevRows = twin.part.rowsFor.get(pageOptionsAt);
  if (id !== undefined && prevRows) {
    for (const row of prevRows) {
      if (row.open.delete(id) && row.number >= 0) {
        twin.tellMenus(row);
      }
    }
  }
  twin.part.rowsFor.delete(pageOptionsAt);
}

export function resolvePopupOwner(
  twin: Twin,
  boxSpot: Spot,
): { readonly choiceSpot: Spot; readonly inPopup: true } | undefined {
  const direct = ownerForOptionsCell(boxSpot.part, boxSpot.part.list.cells[boxSpot.at]);
  if (direct) {
    return { choiceSpot: direct, inPopup: true };
  }
  const home = twin.homeOf(boxSpot.part);
  const fromHome = home ? ownerForOptionsCell(home.part, home.part.list.cells[home.at]) : undefined;
  return fromHome ? { choiceSpot: fromHome, inPopup: true } : undefined;
}

function ownerForOptionsCell(part: Part, cell: Cell | undefined): Spot | undefined {
  if (!cell) {
    return undefined;
  }
  if (cell.choiceAt !== undefined) {
    return { part, at: cell.choiceAt };
  }
  if (cell.rowChoice !== undefined) {
    const optionsAt = cell.isOptions ? cell.at : (cell.within ?? -1);
    return activeRowChoiceOf(part, optionsAt);
  }
  return undefined;
}

export function scrollOptionIntoView(
  twin: Twin,
  pagePart: Part,
  optionsAt: number,
  markedIndex: number,
): void {
  const optionsCell = pagePart.list.cells[optionsAt];
  const listCell = pagePart.list.cells[optionsAt + 1];
  const view = twin.scrollerAt(pagePart, optionsAt);
  const padY = optionsCell?.look.padY ?? 0;
  const pitch = listCell?.pitch ?? 46;
  const rowHigh = listCell?.rows?.cells[0]?.size[1] ?? 44;
  const topLimit = markedIndex * pitch;
  const bottomLimit = markedIndex * pitch + rowHigh + padY * 2;
  if (topLimit < view.scrollTop) {
    view.scrollTop = topLimit;
  } else if (view.clientHeight > 0 && bottomLimit > view.scrollTop + view.clientHeight) {
    view.scrollTop = bottomLimit - view.clientHeight;
  }
  const rowEl = twin.rowTo({ part: pagePart, at: optionsAt + 1 }, markedIndex);
  if (rowEl?.parentElement) {
    setAll(rowEl.parentElement, { "aria-selected": "true" });
  }
}

export function announcePopupWords(
  { statusWords, items }: PopupState,
  lastAnnounced: string,
  own: Own,
): string {
  const countWords = items.length === 1 ? "1 option" : `${items.length} options`;
  const words = statusWords === "" ? countWords : statusWords;
  if (words !== lastAnnounced) {
    own.say(words);
  }
  return words;
}

export function selectLabelOf(part: Part, cell: Cell): string {
  const given = part.given[cell.at];
  const index = chosenAt(given);
  return index >= 0 ? (optionsIn(given)[index]?.says ?? hintIn(part, cell)) : hintIn(part, cell);
}

export function chipsSigOf({ part, at }: Spot): string {
  const [cell, given] = [part.list.cells[at], part.given[at]];
  const tags = chosenChipsOf(part, at, given).map(({ id, says }) => `${typeof id}:${id}=${says}`);
  return `${cell ? isOff(cell, given) : false}:${tags.join("\u0000")}`;
}
