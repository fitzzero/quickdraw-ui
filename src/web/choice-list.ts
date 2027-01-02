// Pointer, keyboard, input, and focus event handling for searchable choices and look-styled desktop
// closed choices. Focus never leaves the field, and what somebody types is never a value until they
// pick an option.
import {
  type Cell,
  chosenAt,
  chosenLabelOf,
  isCustomSelect,
  isOff,
  isSearchChoice,
  optionsIn,
  type PopupState,
  popupStateOf,
  searchChosenIds,
  setLiveChoice,
  type Spot,
} from "#engine/options";
import { type ChoiceEntry, type ChoiceHost, ChoiceState, type Stage } from "#web/choice-state";
import { focusedIn, focusFirst } from "#web/focus";
import { spotOf } from "#web/links";
import { nthOf } from "#web/rows";
import type { Twin } from "#web/twin";

export type { ChoiceHost, Stage } from "#web/choice-state";

const PAGE_STEP = 6;
const TYPEAHEAD_MS = 500;
const clamp = (val: number, min: number, max: number): number => Math.max(min, Math.min(max, val));

export class ChoiceList {
  private readonly state: ChoiceState;
  private lastMouse: readonly [number, number] | undefined;

  constructor(twin: Twin) {
    this.state = new ChoiceState(twin);
  }

  private get twin(): Twin {
    return this.state.twin;
  }

  begin(spot: Spot): boolean {
    return this.state.begin(spot);
  }

  write(spot: Spot): boolean {
    return this.state.write(spot);
  }

  afterFollow(): void {
    this.state.afterFollow();
  }

  closeShielded(stage: Stage): void {
    this.state.closeShielded(stage);
  }

  keepFocus(event: MouseEvent): boolean {
    if (event.type !== "mousedown" || !(event.target instanceof Element)) {
      return false;
    }
    const found = this.state.choiceSpotFor(event.target);
    if (!found) {
      return false;
    }
    if (found.inPopup) {
      const entry = this.state.ensureEntry(found.choiceSpot);
      entry.pressingPopup = true;
      this.state.pressingEntry = entry;
      return !event.target.classList.contains("v");
    }
    return (
      Boolean(event.target.closest(".cx")) ||
      event.target !== this.state.controlAt(found.choiceSpot)
    );
  }

  pointerDown(target: EventTarget | null, host: ChoiceHost): void {
    const found = this.state.choiceSpotFor(target);
    this.state.pressingEntry = found?.inPopup
      ? this.state.ensureEntry(found.choiceSpot)
      : undefined;
    for (const entry of [...this.state.openEntries]) {
      const isSame =
        found?.choiceSpot.part === entry.spot.part && found.choiceSpot.at === entry.spot.at;
      entry.pressingPopup = Boolean(isSame && found?.inPopup);
      if (entry.isOpen && !isSame) {
        this.state.closeAndRestore(entry, host);
      }
    }
  }

  pointerUp(): void {
    this.state.clearPressing();
  }

  pointerMove(event: PointerEvent, host: ChoiceHost): void {
    if (event.pointerType !== "mouse" || !(event.target instanceof Element)) {
      return;
    }
    const prev = this.lastMouse;
    this.lastMouse = [event.clientX, event.clientY];
    if (prev && Math.hypot(event.clientX - prev[0], event.clientY - prev[1]) < 2) {
      return;
    }
    const rowEl = event.target.closest(".r[role=option]");
    const found = rowEl ? this.state.choiceSpotFor(rowEl) : undefined;
    const entry = found?.inPopup ? this.state.entryOf(found.choiceSpot) : undefined;
    const index = rowEl ? nthOf(rowEl, -1) : -1;
    if (entry?.isOpen && index >= 0 && index !== entry.markedIndex) {
      entry.markedIndex = index;
      this.state.refresh(entry, host, false);
    }
  }

  click(event: MouseEvent, host: ChoiceHost): boolean {
    if (!(event.target instanceof Element)) {
      return false;
    }
    const found = this.state.choiceSpotFor(event.target);
    if (!found) {
      return false;
    }
    const { choiceSpot, inPopup } = found;
    const entry = this.state.ensureEntry(choiceSpot);
    entry.pressingPopup = false;
    if (inPopup) {
      setLiveChoice(choiceSpot.part, choiceSpot.at, this.state.toLive(entry, host));
      return false;
    }
    const cell = choiceSpot.part.list.cells[choiceSpot.at] as Cell;
    const given = choiceSpot.part.given[choiceSpot.at];
    if (isOff(cell, given)) {
      return false;
    }
    const removeBtn = event.target.closest(".cx");
    if (removeBtn) {
      const index = Number(removeBtn.closest("span.c")?.getAttribute("data-chip") ?? -1);
      if (index >= 0) {
        this.state.removeChip(entry, index, host);
      }
      return true;
    }
    return this.openOnClick(entry, cell, given, event.target, host);
  }

  private openOnClick(
    entry: ChoiceEntry,
    cell: Cell,
    given: unknown,
    target: Element,
    host: ChoiceHost,
  ): boolean {
    const control = this.state.controlAt(entry.spot);
    if (isCustomSelect(entry.spot.part, entry.spot.at)) {
      focusFirst([control]);
      entry.isOpen = !entry.isOpen;
      if (entry.isOpen) {
        entry.markedIndex = Math.max(0, chosenAt(given));
      }
      this.state.refresh(entry, host);
      return true;
    }
    if (!control.matches(":focus")) {
      focusFirst([control]);
    }
    if (!entry.isOpen) {
      entry.isOpen = true;
      entry.query = cell.box.several ? (control as HTMLInputElement).value : "";
      entry.markedIndex = cell.box.several ? 0 : Math.max(0, chosenAt(given));
      if (entry.query === "") {
        this.state.resetSearchIfNeeded(entry, host);
      }
      this.state.refresh(entry, host);
    }
    return target !== control;
  }

  input(target: EventTarget | null, host: ChoiceHost): boolean {
    if (!(target instanceof HTMLInputElement) || target.getAttribute("role") !== "combobox") {
      return false;
    }
    if (target === this.twin.fields.composing) {
      return true;
    }
    const spot = spotOf(this.twin, target);
    const cell = spot?.part.list.cells[spot.at];
    if (!spot || !cell || !isSearchChoice(cell.box)) {
      return false;
    }
    const entry = this.state.ensureEntry(spot);
    const wasOpen = entry.isOpen;
    const prevQuery = entry.query;
    entry.isOpen = true;
    entry.query = target.value;
    entry.markedIndex = 0;
    if (!wasOpen || target.value !== prevQuery) {
      this.state.fireSearch(entry, target.value, host);
    }
    this.state.refresh(entry, host);
    return true;
  }

  key(target: EventTarget | null, event: KeyboardEvent, host: ChoiceHost): boolean {
    const resolved = this.comboboxSpot(target);
    if (!resolved) {
      return false;
    }
    const { spot, cell, targetEl } = resolved;
    const given = spot.part.given[spot.at];
    const entry = this.state.ensureEntry(spot);
    setLiveChoice(spot.part, spot.at, this.state.toLive(entry, host));
    const popup = popupStateOf(spot.part, cell, given);
    const isCustom = isCustomSelect(spot.part, spot.at);
    return this.dispatchKey(entry, cell, given, targetEl, popup, isCustom, event.key, host);
  }

  private comboboxSpot(
    target: EventTarget | null,
  ): { readonly spot: Spot; readonly cell: Cell; readonly targetEl: HTMLElement } | undefined {
    if (!(target instanceof HTMLElement) || target.getAttribute("role") !== "combobox") {
      return undefined;
    }
    const spot = spotOf(this.twin, target);
    const cell = spot?.part.list.cells[spot.at];
    return spot && cell && !isOff(cell, spot.part.given[spot.at])
      ? { spot, cell, targetEl: target }
      : undefined;
  }

  private dispatchKey(
    entry: ChoiceEntry,
    cell: Cell,
    given: unknown,
    target: HTMLElement,
    popup: PopupState,
    isCustom: boolean,
    key: string,
    host: ChoiceHost,
  ): boolean {
    if (key === "Tab") {
      if (popup.isOpen) {
        this.state.closeAndRestore(entry, host);
      }
      return false;
    }
    if (key === "Escape") {
      return this.handleEscape(entry, cell, given, target, popup, host);
    }
    if (key === "Backspace") {
      return this.handleBackspace(entry, cell, given, target, host);
    }
    if (this.moveMarkByKey(entry, cell, given, popup, isCustom, key, host)) {
      return true;
    }
    if (key === "Enter" || (isCustom && key === " ")) {
      return this.handleConfirm(entry, given, popup, isCustom, host);
    }
    return isCustom && key.length === 1 && key !== " "
      ? this.handleTypeahead(entry, given, popup, key, host)
      : false;
  }

  private handleEscape(
    entry: ChoiceEntry,
    cell: Cell,
    given: unknown,
    target: HTMLElement,
    popup: PopupState,
    host: ChoiceHost,
  ): boolean {
    const chosenText = cell.box.several ? "" : chosenLabelOf(entry.spot.part, entry.spot.at, given);
    const hasQuery = target instanceof HTMLInputElement && target.value !== chosenText;
    if (!popup.isOpen && !hasQuery) {
      return false;
    }
    this.state.closeAndRestore(entry, host);
    return true;
  }

  private handleBackspace(
    entry: ChoiceEntry,
    cell: Cell,
    given: unknown,
    target: HTMLElement,
    host: ChoiceHost,
  ): boolean {
    if (!cell.box.several || !(target instanceof HTMLInputElement) || target.value !== "") {
      return false;
    }
    if ((target.selectionStart ?? 0) !== 0 || (target.selectionEnd ?? 0) !== 0) {
      return false;
    }
    const chosen = searchChosenIds(given);
    if (chosen.length === 0) {
      return false;
    }
    this.state.removeChip(entry, chosen.length - 1, host);
    return true;
  }

  private moveMarkByKey(
    entry: ChoiceEntry,
    cell: Cell,
    given: unknown,
    popup: PopupState,
    isCustom: boolean,
    key: string,
    host: ChoiceHost,
  ): boolean {
    if (key === "ArrowDown" || key === "ArrowUp") {
      this.stepArrow(entry, cell, given, popup, key === "ArrowDown", host);
      this.state.refresh(entry, host);
      return true;
    }
    if ((key === "PageDown" || key === "PageUp") && popup.isOpen && popup.items.length > 0) {
      const step = key === "PageDown" ? PAGE_STEP : -PAGE_STEP;
      entry.markedIndex = clamp(Math.max(0, popup.markedIndex) + step, 0, popup.items.length - 1);
      this.state.refresh(entry, host);
      return true;
    }
    if ((key === "Home" || key === "End") && (popup.isOpen || isCustom)) {
      entry.isOpen = true;
      setLiveChoice(entry.spot.part, entry.spot.at, this.state.toLive(entry, host));
      const next = popupStateOf(entry.spot.part, cell, given);
      if (next.items.length > 0) {
        entry.markedIndex = key === "Home" ? 0 : next.items.length - 1;
      }
      this.state.refresh(entry, host);
      return true;
    }
    return false;
  }

  private stepArrow(
    entry: ChoiceEntry,
    cell: Cell,
    given: unknown,
    popup: PopupState,
    isDown: boolean,
    host: ChoiceHost,
  ): void {
    if (!popup.isOpen) {
      entry.isOpen = true;
      const last = Math.max(0, optionsIn(given).length - 1);
      entry.markedIndex = cell.box.several ? (isDown ? 0 : last) : Math.max(0, chosenAt(given));
      if (entry.query === "") {
        this.state.resetSearchIfNeeded(entry, host);
      }
      return;
    }
    if (popup.items.length === 0) {
      return;
    }
    if (isDown) {
      entry.markedIndex = Math.min(popup.items.length - 1, Math.max(0, popup.markedIndex + 1));
    } else {
      const from = popup.markedIndex < 0 ? popup.items.length : popup.markedIndex;
      entry.markedIndex = Math.max(0, from - 1);
    }
  }

  private handleConfirm(
    entry: ChoiceEntry,
    given: unknown,
    popup: PopupState,
    isCustom: boolean,
    host: ChoiceHost,
  ): boolean {
    if (!popup.isOpen) {
      if (!isCustom) {
        return false;
      }
      entry.isOpen = true;
      entry.markedIndex = Math.max(0, chosenAt(given));
      this.state.refresh(entry, host);
      return true;
    }
    const picked = popup.markedIndex >= 0 ? popup.items[popup.markedIndex] : undefined;
    if (picked) {
      this.state.pick(entry, picked, host);
    }
    return true;
  }

  private handleTypeahead(
    entry: ChoiceEntry,
    given: unknown,
    popup: PopupState,
    key: string,
    host: ChoiceHost,
  ): boolean {
    const now = performance.now();
    entry.typeBuffer = now - entry.typedAt < TYPEAHEAD_MS ? entry.typeBuffer + key : key;
    entry.typedAt = now;
    const needle = entry.typeBuffer.toLowerCase();
    const all = optionsIn(given);
    const matchIndex = all.findIndex(({ says }) => says.toLowerCase().startsWith(needle));
    if (matchIndex >= 0) {
      if (popup.isOpen) {
        entry.markedIndex = matchIndex;
        this.state.refresh(entry, host);
      } else if (all[matchIndex]) {
        this.state.pick(entry, all[matchIndex], host);
      }
    }
    return true;
  }

  focus(
    target: EventTarget | null,
    isIn: boolean,
    related: EventTarget | null | undefined,
    host: ChoiceHost,
  ): void {
    if (!(target instanceof HTMLElement) || !target.isConnected) {
      return;
    }
    if (isIn) {
      this.focusInPopup(target);
      return;
    }
    const spot = target.getAttribute("role") === "combobox" ? spotOf(this.twin, target) : undefined;
    const entry = spot ? this.state.entryOf(spot) : undefined;
    if (!spot || !entry) {
      return;
    }
    const next = related instanceof Element ? this.state.choiceSpotFor(related) : undefined;
    if (next && next.choiceSpot.part === spot.part && next.choiceSpot.at === spot.at) {
      focusFirst([this.state.controlAt(spot)]);
      return;
    }
    queueMicrotask(() => this.afterBlur(entry, target, host));
  }

  private focusInPopup(target: HTMLElement): void {
    const found = target.classList.contains("v") ? this.state.choiceSpotFor(target) : undefined;
    if (found?.inPopup && this.state.entryOf(found.choiceSpot)?.pressingPopup) {
      focusFirst([this.state.controlAt(found.choiceSpot)]);
    }
  }

  private afterBlur(entry: ChoiceEntry, target: HTMLElement, host: ChoiceHost): void {
    if (!target.isConnected) {
      entry.controller?.abort();
      entry.controller = undefined;
      return;
    }
    if (focusedIn(this.twin.root) === target) {
      return;
    }
    if (entry.pressingPopup) {
      entry.pressingPopup = false;
      focusFirst([this.state.controlAt(entry.spot)]);
      return;
    }
    this.state.closeAndRestore(entry, host);
  }
}
