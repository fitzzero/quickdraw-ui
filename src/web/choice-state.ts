// Runtime state, DOM synchronization, selection mutations, scrolling, and ARIA announcements for
// searchable choices and look-styled desktop closed choices.
import {
  type Cell,
  chosenAt,
  chosenChipsOf,
  chosenLabelOf,
  handsOf,
  isChoice,
  isChoiceSampleOpen,
  isCustomSelect,
  isOff,
  isSearchChoice,
  type LiveChoice,
  liveChoiceOf,
  markCustomSelect,
  type OptionNow,
  optionsIn,
  type Part,
  type PopupState,
  popupStateOf,
  setLiveChoice,
  type Spot,
  toggledSearchIds,
} from "#engine/options";
import { chipsHtmlOf } from "#twin/choice";
import { hintIn, saidOf } from "#twin/says";
import { focusFirst, setCursor } from "#web/focus";
import type { Stage } from "#web/hands";
import { around, spotOf } from "#web/links";
import type { Own } from "#web/own";
import { setAll } from "#web/rows";
import type { Tops } from "#web/tops";
import type { Twin } from "#web/twin";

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

const isDesktopPointer = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;

export class ChoiceState {
  readonly twin: Twin;
  readonly entries = new WeakMap<Part, Map<number, ChoiceEntry>>();
  private syncing = false;

  constructor(twin: Twin) {
    this.twin = twin;
  }

  entryOf(spot: Spot): ChoiceEntry | undefined {
    return this.entries.get(spot.part)?.get(spot.at);
  }

  ensureEntry(spot: Spot): ChoiceEntry {
    const byCell = this.entries.get(spot.part) ?? new Map<number, ChoiceEntry>();
    this.entries.set(spot.part, byCell);
    const existing = byCell.get(spot.at);
    if (existing) {
      return existing;
    }
    const [given, cell] = [spot.part.given[spot.at], spot.part.list.cells[spot.at] as Cell];
    const isOpen = isChoiceSampleOpen(given);
    const markedIndex = cell.box.several ? 0 : Math.max(0, chosenAt(given));
    const entry: ChoiceEntry = {
      ...{ spot, isOpen, lastSampleOpen: isOpen, query: "", markedIndex },
      ...{ isWaiting: isOpen && handsOf(given).options === undefined, controller: undefined },
      ...{ staleOptions: undefined, awaitingFresh: false, chipsSignature: chipsSigOf(spot) },
      ...{ lastAnnounced: "", typeBuffer: "", typedAt: 0, pressingPopup: false },
    };
    byCell.set(spot.at, entry);
    return entry;
  }

  toLive(entry: ChoiceEntry, host?: ChoiceHost): LiveChoice {
    const onPick = host
      ? (option: OptionNow) => this.pick(entry, option, host)
      : liveChoiceOf(entry.spot.part, entry.spot.at)?.onPick;
    const { isOpen, query, markedIndex, isWaiting } = entry;
    return { isOpen, query, markedIndex, isWaiting, onPick };
  }

  controlAt({ part, at }: Spot): HTMLElement {
    const box = this.twin.elementAt(part, at);
    const cell = part.list.cells[at] as Cell;
    const inner =
      isSearchChoice(cell.box) && cell.box.several
        ? box.firstElementChild?.lastElementChild
        : box.firstElementChild;
    return (inner ?? box) as HTMLElement;
  }

  begin(spot: Spot): boolean {
    const cell = spot.part.list.cells[spot.at];
    if (!cell || !isChoice(cell)) {
      return false;
    }
    if (isSearchChoice(cell.box)) {
      setLiveChoice(spot.part, spot.at, this.toLive(this.ensureEntry(spot)));
      return true;
    }
    if (cell.optionsAt !== undefined && isDesktopPointer()) {
      this.upgradeSelect(spot, cell);
      return true;
    }
    return false;
  }

  private upgradeSelect(spot: Spot, cell: Cell): void {
    markCustomSelect(spot.part, spot.at);
    const select = this.twin.elementAt(spot.part, spot.at).firstElementChild;
    if (select instanceof HTMLSelectElement) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "in";
      button.textContent = selectLabelOf(spot.part, cell);
      setAll(button, saidOf(spot.part, cell));
      select.replaceWith(button);
    }
    setLiveChoice(spot.part, spot.at, this.toLive(this.ensureEntry(spot)));
  }

  write(spot: Spot): boolean {
    const cell = spot.part.list.cells[spot.at];
    if (!cell) {
      return false;
    }
    const entry = this.ensureEntry(spot);
    const prevOpen = entry.isOpen;
    const prevWaiting = entry.isWaiting;
    const sampleOpen = isChoiceSampleOpen(spot.part.given[spot.at]);
    if (sampleOpen !== entry.lastSampleOpen) {
      entry.lastSampleOpen = sampleOpen;
      entry.isOpen = sampleOpen;
    }
    this.syncWaiting(entry, spot.part.given[spot.at]);
    setLiveChoice(spot.part, spot.at, this.toLive(entry));
    const popupStateChanged = entry.isOpen !== prevOpen || entry.isWaiting !== prevWaiting;
    if (isCustomSelect(spot.part, spot.at)) {
      return this.writeCustomButton(entry, cell, popupStateChanged);
    }
    if (!isSearchChoice(cell.box)) {
      return false;
    }
    return cell.box.several
      ? this.writeSeveralSearch(entry, cell, popupStateChanged)
      : this.writeSingleSearch(entry, cell, popupStateChanged);
  }

  private syncWaiting(entry: ChoiceEntry, given: unknown): void {
    const { options } = handsOf(given);
    if (!entry.awaitingFresh) {
      entry.isWaiting = options === undefined;
      return;
    }
    if (options !== entry.staleOptions && options !== undefined) {
      entry.awaitingFresh = false;
      entry.staleOptions = undefined;
      entry.isWaiting = false;
      entry.markedIndex = 0;
    } else {
      entry.isWaiting = true;
    }
  }

  private writeCustomButton(entry: ChoiceEntry, cell: Cell, syncPopup: boolean): boolean {
    const { spot } = entry;
    const button = this.controlAt(spot);
    const nextText = selectLabelOf(spot.part, cell);
    const changed = button.textContent !== nextText;
    if (changed) {
      button.textContent = nextText;
    }
    setAll(button, saidOf(spot.part, cell));
    this.syncOpenPopup(entry, syncPopup);
    return changed;
  }

  private writeSeveralSearch(entry: ChoiceEntry, cell: Cell, syncPopup: boolean): boolean {
    const { spot } = entry;
    const input = this.controlAt(spot) as HTMLInputElement;
    const sig = chipsSigOf(spot);
    const changed = sig !== entry.chipsSignature;
    if (changed) {
      entry.chipsSignature = sig;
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
      this.twin.fields.note(spot);
    }
    setAll(input, saidOf(spot.part, cell));
    this.syncOpenPopup(entry, syncPopup);
    return changed;
  }

  private writeSingleSearch(entry: ChoiceEntry, cell: Cell, syncPopup: boolean): boolean {
    const { spot } = entry;
    const input = this.controlAt(spot) as HTMLInputElement;
    const chosen = chosenLabelOf(spot.part, spot.at, spot.part.given[spot.at]);
    let changed = false;
    const shouldSyncText = !entry.isOpen && (!input.matches(":focus") || entry.query === "");
    if (shouldSyncText && input.value !== chosen) {
      input.value = chosen;
      changed = true;
      if (input.matches(":focus")) {
        setCursor(input, chosen.length);
      }
    }
    setAll(input, saidOf(spot.part, cell));
    this.syncOpenPopup(entry, syncPopup);
    return changed && !this.twin.fields.showsItself(input);
  }

  private syncChoiceOnce(spot: Spot): void {
    if (this.syncing) {
      return;
    }
    this.syncing = true;
    try {
      this.twin.syncChoice(spot);
    } finally {
      this.syncing = false;
    }
  }

  private syncOpenPopup(entry: ChoiceEntry, syncPopup: boolean): void {
    if (entry.isOpen) {
      if (syncPopup) {
        this.syncChoiceOnce(entry.spot);
      }
      this.scrollMarked(entry);
    }
  }

  private isManagedChoice(spot: Spot): boolean {
    const cell = spot.part.list.cells[spot.at];
    return Boolean(
      cell && isChoice(cell) && (isSearchChoice(cell.box) || isCustomSelect(spot.part, spot.at)),
    );
  }

  choiceSpotFor(
    target: EventTarget | null,
  ): { readonly choiceSpot: Spot; readonly inPopup: boolean } | undefined {
    if (!(target instanceof Element)) {
      return undefined;
    }
    const direct = spotOf(this.twin, target);
    if (direct && this.isManagedChoice(direct)) {
      return { choiceSpot: direct, inPopup: false };
    }
    const boxSpot = around(this.twin, target);
    if (!boxSpot) {
      return undefined;
    }
    return this.isManagedChoice(boxSpot)
      ? { choiceSpot: boxSpot, inPopup: false }
      : this.popupOwnerOf(boxSpot);
  }

  private popupOwnerOf(
    boxSpot: Spot,
  ): { readonly choiceSpot: Spot; readonly inPopup: true } | undefined {
    const boxCell = boxSpot.part.list.cells[boxSpot.at];
    if (boxCell?.choiceAt !== undefined) {
      return { choiceSpot: { part: boxSpot.part, at: boxCell.choiceAt }, inPopup: true };
    }
    const home = this.twin.homeOf(boxSpot.part);
    const listCell = home?.part.list.cells[home.at];
    return home && listCell?.choiceAt !== undefined
      ? { choiceSpot: { part: home.part, at: listCell.choiceAt }, inPopup: true }
      : undefined;
  }

  fireSearch(entry: ChoiceEntry, query: string, host: ChoiceHost): void {
    const { spot } = entry;
    host.stage.update();
    const { onSearch, options: beforeOptions } = handsOf(this.twin.givenTo(spot));
    entry.controller?.abort();
    entry.controller = undefined;
    if (typeof onSearch !== "function") {
      entry.awaitingFresh = false;
      entry.staleOptions = undefined;
      entry.isWaiting = beforeOptions === undefined;
      return;
    }
    const beforeValues = spot.part.values;
    const controller = new AbortController();
    entry.controller = controller;
    onSearch(query, controller.signal);
    host.stage.update();
    const afterOptions = handsOf(this.twin.givenTo(spot)).options;
    const didUpdateSync = spot.part.values !== beforeValues;
    const isStale = !didUpdateSync && afterOptions !== undefined && afterOptions === beforeOptions;
    entry.awaitingFresh = isStale;
    entry.staleOptions = isStale ? beforeOptions : undefined;
    entry.isWaiting = afterOptions === undefined || isStale;
  }

  closeAndRestore(entry: ChoiceEntry, host: ChoiceHost): void {
    const { spot } = entry;
    const cell = spot.part.list.cells[spot.at];
    if (!cell) {
      return;
    }
    entry.isOpen = false;
    entry.query = "";
    entry.controller?.abort();
    entry.controller = undefined;
    entry.awaitingFresh = false;
    entry.isWaiting = false;
    const control = this.controlAt(spot);
    if (control instanceof HTMLInputElement) {
      const restored = cell.box.several
        ? ""
        : chosenLabelOf(spot.part, spot.at, spot.part.given[spot.at]);
      if (control.value !== restored) {
        control.value = restored;
      }
    }
    this.refresh(entry, host, false);
  }

  pick(entry: ChoiceEntry, item: OptionNow, host: ChoiceHost): void {
    const { spot } = entry;
    const cell = spot.part.list.cells[spot.at];
    if (!cell) {
      return;
    }
    host.stage.update();
    const given = handsOf(this.twin.givenTo(spot));
    if (isOff(cell, given) || typeof given.onChoose !== "function") {
      return;
    }
    entry.controller?.abort();
    entry.controller = undefined;
    entry.awaitingFresh = false;
    entry.isWaiting = false;
    if (cell.box.several) {
      this.pickSeveral(entry, item, given.onChoose, given, host);
    } else {
      this.pickSingle(entry, item, given.onChoose, host);
    }
  }

  private pickSeveral(
    entry: ChoiceEntry,
    item: OptionNow,
    onChoose: NonNullable<ReturnType<typeof handsOf>["onChoose"]>,
    given: unknown,
    host: ChoiceHost,
  ): void {
    const { spot } = entry;
    const nextIds = toggledSearchIds(given, item.id);
    entry.query = "";
    entry.markedIndex = 0;
    entry.isOpen = true;
    const control = this.controlAt(spot);
    if (control instanceof HTMLInputElement) {
      control.value = "";
      focusFirst([control]);
    }
    setLiveChoice(spot.part, spot.at, this.toLive(entry, host));
    host.own.press(() => {
      (onChoose as (ids: readonly (string | number)[]) => void)(nextIds);
    });
    if (typeof handsOf(this.twin.givenTo(spot)).onSearch === "function") {
      this.fireSearch(entry, "", host);
    }
    this.refresh(entry, host);
  }

  private pickSingle(
    entry: ChoiceEntry,
    item: OptionNow,
    onChoose: NonNullable<ReturnType<typeof handsOf>["onChoose"]>,
    host: ChoiceHost,
  ): void {
    const { spot } = entry;
    entry.isOpen = false;
    entry.query = "";
    setLiveChoice(spot.part, spot.at, this.toLive(entry, host));
    focusFirst([this.controlAt(spot)]);
    host.own.press(() => {
      (onChoose as (id: string | number) => void)(item.id);
    });
    this.refresh(entry, host, false);
  }

  removeChip(entry: ChoiceEntry, index: number, host: ChoiceHost): void {
    const { spot } = entry;
    const cell = spot.part.list.cells[spot.at];
    if (!cell) {
      return;
    }
    host.stage.update();
    const given = handsOf(this.twin.givenTo(spot));
    if (isOff(cell, given) || typeof given.onChoose !== "function") {
      return;
    }
    const chips = chosenChipsOf(spot.part, spot.at, given);
    const removed = chips[index];
    if (!removed) {
      return;
    }
    const nextIds = chips.filter((_, k) => k !== index).map(({ id }) => id);
    host.own.say(`Removed ${removed.says}`);
    focusFirst([this.controlAt(spot)]);
    host.own.press(() => {
      (given.onChoose as (ids: readonly (string | number)[]) => void)(nextIds);
    });
    host.stage.grow(spot);
    this.refresh(entry, host);
  }

  refresh(entry: ChoiceEntry, host: ChoiceHost, announce = true): void {
    const { spot } = entry;
    const cell = spot.part.list.cells[spot.at];
    if (!cell) {
      return;
    }
    setLiveChoice(spot.part, spot.at, this.toLive(entry, host));
    const popup = popupStateOf(spot.part, cell, spot.part.given[spot.at]);
    if (popup.isOpen && popup.items.length > 0 && entry.markedIndex >= popup.items.length) {
      entry.markedIndex = popup.items.length - 1;
      setLiveChoice(spot.part, spot.at, this.toLive(entry, host));
    }
    this.syncChoiceOnce(spot);
    host.tops.settle();
    host.tops.stand();
    this.scrollMarked(entry);
    this.twin.reach();
    host.stage.grow(spot);
    host.stage.change(spot);
    if (announce && popup.isOpen) {
      this.announcePopup(entry, popup, host);
    }
  }

  private scrollMarked(entry: ChoiceEntry): void {
    const { spot } = entry;
    const cell = spot.part.list.cells[spot.at];
    const optionsAt = cell?.optionsAt;
    if (!cell || optionsAt === undefined) {
      return;
    }
    const popup = popupStateOf(spot.part, cell, spot.part.given[spot.at]);
    if (popup.isOpen && popup.markedIndex >= 0 && popup.items.length > 0) {
      this.scrollOptionIntoView(spot.part, optionsAt, popup.markedIndex);
    }
  }

  private scrollOptionIntoView(part: Part, optionsAt: number, markedIndex: number): void {
    const listCell = part.list.cells[optionsAt + 1];
    const view = this.twin.scrollerAt(part, optionsAt);
    const pitch = listCell?.pitch ?? 46;
    const rowHigh = listCell?.rows?.cells[0]?.size[1] ?? 44;
    const rowTop = markedIndex * pitch;
    const rowBottom = rowTop + rowHigh;
    if (rowTop < view.scrollTop) {
      view.scrollTop = rowTop;
    } else if (view.clientHeight > 0 && rowBottom > view.scrollTop + view.clientHeight) {
      view.scrollTop = rowBottom - view.clientHeight;
    }
    const rowEl = this.twin.rowTo({ part, at: optionsAt + 1 }, markedIndex);
    if (rowEl?.parentElement) {
      setAll(rowEl.parentElement, { "aria-selected": "true" });
    }
  }

  private announcePopup(
    entry: ChoiceEntry,
    { statusWords, items }: PopupState,
    host: ChoiceHost,
  ): void {
    const countWords = items.length === 1 ? "1 option" : `${items.length} options`;
    const words = statusWords === "" ? countWords : statusWords;
    if (words !== entry.lastAnnounced) {
      entry.lastAnnounced = words;
      host.own.say(words);
    }
  }
}

function selectLabelOf(part: Part, cell: Cell): string {
  const given = part.given[cell.at];
  const index = chosenAt(given);
  return index >= 0 ? (optionsIn(given)[index]?.says ?? hintIn(part, cell)) : hintIn(part, cell);
}

function chipsSigOf({ part, at }: Spot): string {
  const [cell, given] = [part.list.cells[at], part.given[at]];
  const tags = chosenChipsOf(part, at, given).map(({ id, says }) => `${typeof id}:${id}=${says}`);
  return `${cell ? isOff(cell, given) : false}:${tags.join("\u0000")}`;
}
