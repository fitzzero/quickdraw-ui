// Runtime state, DOM synchronization, selection mutations, scrolling, and ARIA announcements for
// searchable choices and look-styled desktop closed choices.
import {
  activeRowChoiceOf,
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
  type OptionNow,
  type Part,
  popupStateOf,
  setActiveRowChoice,
  setLiveChoice,
  type Spot,
  toggledSearchIds,
} from "#engine/options";
import {
  announcePopupWords,
  applyChoiceChange,
  type Change,
  chipsSigOf,
  choiceControlAt,
  type Own,
  resolvePopupOwner,
  restoreControlValue,
  restoreJoinedSearch,
  rowChainOf,
  scrollOptionIntoView,
  selectLabelOf,
  type Stage,
  syncControlSaid,
  syncSeveralChipsDom,
  type Tops,
  type Twin,
  upgradeSelectDom,
} from "#web/choice-popup";
import { focusFirst, setCursor } from "#web/focus";
import { around, spotOf } from "#web/links";

export type { Stage } from "#web/choice-popup";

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

const isDesktopPointer = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;

export class ChoiceState {
  readonly twin: Twin;
  readonly entries = new WeakMap<Part, Map<number, ChoiceEntry>>();
  readonly openEntries = new Set<ChoiceEntry>();
  pressingEntry: ChoiceEntry | undefined;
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
      ...{ spot, isOpen, lastSampleOpen: isOpen, query: "", searchedQuery: "", markedIndex },
      ...{ isWaiting: isOpen && handsOf(given).options === undefined, controller: undefined },
      ...{ staleOptions: undefined, awaitingFresh: false, chipsSignature: chipsSigOf(spot) },
      ...{ lastAnnounced: "", typeBuffer: "", typedAt: 0, pressingPopup: false },
    };
    byCell.set(spot.at, entry);
    return entry;
  }

  toLive(entry: ChoiceEntry, host?: ChoiceHost): LiveChoice {
    this.trackOpen(entry, host);
    const onPick = host
      ? (option: OptionNow) => this.pick(entry, option, host)
      : liveChoiceOf(entry.spot.part, entry.spot.at)?.onPick;
    const { isOpen, query, markedIndex, isWaiting } = entry;
    return { isOpen, query, markedIndex, isWaiting, onPick };
  }

  private trackOpen(entry: ChoiceEntry, host?: ChoiceHost): void {
    const cell = entry.spot.part.list.cells[entry.spot.at];
    const pageOptionsAt = cell?.pageOptionsAt;
    if (entry.isOpen && entry.spot.part.number >= 0) {
      if (pageOptionsAt !== undefined) {
        this.activateRowChoice(entry, pageOptionsAt, host);
      }
      this.openEntries.add(entry);
    } else {
      this.openEntries.delete(entry);
      if (pageOptionsAt !== undefined) {
        const active = activeRowChoiceOf(this.twin.part, pageOptionsAt);
        if (active?.part === entry.spot.part && active.at === entry.spot.at) {
          setActiveRowChoice(this.twin.part, pageOptionsAt, undefined);
        }
      }
    }
  }

  private activateRowChoice(entry: ChoiceEntry, pageOptionsAt: number, host?: ChoiceHost): void {
    const prev = activeRowChoiceOf(this.twin.part, pageOptionsAt);
    if (prev && (prev.part !== entry.spot.part || prev.at !== entry.spot.at)) {
      const prevEntry = this.entryOf(prev);
      if (prevEntry?.isOpen) {
        if (host) {
          this.closeAndRestore(prevEntry, host);
        } else {
          prevEntry.isOpen = false;
          this.openEntries.delete(prevEntry);
          setLiveChoice(prev.part, prev.at, this.toLive(prevEntry));
        }
      }
    }
    setActiveRowChoice(this.twin.part, pageOptionsAt, entry.spot);
    this.twin.part.rowsFor.set(pageOptionsAt, rowChainOf(this.twin, entry.spot.part));
  }

  controlAt(spot: Spot): HTMLElement {
    return choiceControlAt(this.twin, spot);
  }

  begin(spot: Spot): boolean {
    const cell = spot.part.list.cells[spot.at];
    if (!cell || !isChoice(cell)) {
      return false;
    }
    if (isSearchChoice(cell.box)) {
      const entry = this.ensureEntry(spot);
      restoreJoinedSearch(spot, cell, this.controlAt(spot), entry);
      setLiveChoice(spot.part, spot.at, this.toLive(entry));
      return true;
    }
    if ((cell.optionsAt !== undefined || cell.pageOptionsAt !== undefined) && isDesktopPointer()) {
      this.upgradeSelect(spot, cell);
      return true;
    }
    return false;
  }

  private upgradeSelect(spot: Spot, cell: Cell): void {
    const wasExpanded = this.controlAt(spot).getAttribute("aria-expanded") === "true";
    upgradeSelectDom(this.twin, spot, cell);
    const entry = this.ensureEntry(spot);
    if (wasExpanded) {
      entry.isOpen = true;
    }
    setLiveChoice(spot.part, spot.at, this.toLive(entry));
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
    syncControlSaid(spot, cell, button);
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
      syncSeveralChipsDom(this.twin, spot, cell, input);
    }
    syncControlSaid(spot, cell, input);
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
    syncControlSaid(spot, cell, input);
    this.syncOpenPopup(entry, syncPopup);
    return changed && !this.twin.fields.showsItself(input);
  }

  private syncChoiceOnce(spot: Spot): Change | undefined {
    if (this.syncing) {
      return undefined;
    }
    this.syncing = true;
    try {
      return this.twin.syncChoice(spot);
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
      : resolvePopupOwner(this.twin, boxSpot);
  }

  clearPressing(): void {
    if (this.pressingEntry) {
      this.pressingEntry.pressingPopup = false;
      this.pressingEntry = undefined;
    }
    for (const entry of this.openEntries) {
      entry.pressingPopup = false;
    }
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
    entry.searchedQuery = query;
    const controller = new AbortController();
    entry.controller = controller;
    onSearch(query, controller.signal);
    host.stage.update();
    const afterOptions = handsOf(this.twin.givenTo(spot)).options;
    const isStale = afterOptions !== undefined && afterOptions === beforeOptions;
    entry.awaitingFresh = isStale;
    entry.staleOptions = isStale ? beforeOptions : undefined;
    entry.isWaiting = afterOptions === undefined || isStale;
  }

  closeShielded(stage: Stage): void {
    for (const entry of [...this.openEntries]) {
      if (!entry.isOpen || entry.spot.part.number < 0) {
        this.openEntries.delete(entry);
        continue;
      }
      const box = this.twin.elementAt(entry.spot.part, entry.spot.at);
      if (!box?.isConnected || box.closest("[inert]") !== null) {
        this.abortAndRestoreInput(entry);
        setLiveChoice(entry.spot.part, entry.spot.at, this.toLive(entry));
        const change = this.syncChoiceOnce(entry.spot);
        if (change) {
          applyChoiceChange(stage, entry.spot, change);
        }
      }
    }
  }

  private abortAndRestoreInput(entry: ChoiceEntry): void {
    const { spot } = entry;
    const cell = spot.part.list.cells[spot.at];
    [entry.isOpen, entry.query, entry.awaitingFresh, entry.isWaiting] = [false, "", false, false];
    entry.controller?.abort();
    entry.controller = undefined;
    if (cell && spot.part.number >= 0) {
      restoreControlValue(spot, cell, this.controlAt(spot));
    }
  }

  resetSearchIfNeeded(entry: ChoiceEntry, host: ChoiceHost): void {
    if (
      entry.searchedQuery !== "" &&
      typeof handsOf(this.twin.givenTo(entry.spot)).onSearch === "function"
    ) {
      this.fireSearch(entry, "", host);
    }
  }

  closeAndRestore(entry: ChoiceEntry, host: ChoiceHost): void {
    const { spot } = entry;
    if (!spot.part.list.cells[spot.at]) {
      return;
    }
    this.abortAndRestoreInput(entry);
    this.resetSearchIfNeeded(entry, host);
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
    this.resetSearchIfNeeded(entry, host);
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
    const change = this.syncChoiceOnce(spot);
    host.tops.settle();
    host.tops.stand();
    this.scrollMarked(entry);
    this.twin.reach();
    host.stage.grow(spot);
    applyChoiceChange(host.stage, spot, change);
    if (announce && popup.isOpen) {
      entry.lastAnnounced = announcePopupWords(popup, entry.lastAnnounced, host.own);
    }
  }

  private scrollMarked(entry: ChoiceEntry): void {
    const { spot } = entry;
    const cell = spot.part.list.cells[spot.at];
    const optionsAt = cell?.optionsAt ?? cell?.pageOptionsAt;
    if (!cell || optionsAt === undefined) {
      return;
    }
    const popup = popupStateOf(spot.part, cell, spot.part.given[spot.at]);
    if (popup.isOpen && popup.markedIndex >= 0 && popup.items.length > 0) {
      scrollOptionIntoView(this.twin, this.twin.part, optionsAt, popup.markedIndex);
    }
  }
}
