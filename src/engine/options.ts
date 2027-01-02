// What there is to choose from in a choice, which one is chosen, and the live state of `<Choice>.Options`
// popups and virtualized `<Choice>.Option` rows. Only the word `choice` brings this along.
import { type Box, isSearchChoice } from "#bones/tree";
import type { Each, Press } from "#draw/needs";
import {
  chosenAt,
  DEFAULT_EMPTY,
  DEFAULT_WAITING,
  filterOptions,
  isChoiceSampleOpen,
  NO_OPTIONS,
  type OptionNow,
  optionsIn,
  searchChosenIds,
  toggledSearchIds,
} from "#engine/choice-popup";
import { type Hands, handsOf, isOff, type Part, type Spot } from "#engine/given";
import type { Cell } from "#engine/page";

export { isSearchChoice } from "#bones/tree";
export {
  BOARD_OPTIONS,
  boardOptionsOf,
  chosenAt,
  chosenChipsOf,
  chosenIdsIn,
  chosenLabelOf,
  DEFAULT_EMPTY,
  DEFAULT_WAITING,
  filterOptions,
  hasOptions,
  isChoiceSampleOpen,
  isCustomSelect,
  labelsForChoice,
  markCustomSelect,
  openChoiceSample,
  openRowsOf,
  type OptionNow,
  type OptionRow,
  optionsIn,
  searchChosenIds,
  toggledIds,
  toggledSearchIds,
} from "#engine/choice-popup";
export type { Hands, Part, Spot } from "#engine/given";
export { handsOf, isOff, isOn, rectOf } from "#engine/given";
export { heardName } from "#engine/heard";
export { isLong } from "#engine/list";
export { type Cell, isChoice } from "#engine/page";

export const optionRowId = (listId: number, index: number, key = ""): string =>
  `qd-${key ? `${key}-` : ""}${listId}-${index}`;

export interface LiveChoice {
  readonly isOpen: boolean;
  readonly query: string;
  readonly markedIndex: number;
  /** True while an async `onSearch` request is in flight and the previous `options` array is stale. */
  readonly isWaiting: boolean;
  readonly onPick?: ((option: OptionNow) => void) | undefined;
}
const liveChoices = new WeakMap<Part, Map<number, LiveChoice>>();
export function setLiveChoice(part: Part, choiceAt: number, state: LiveChoice | undefined): void {
  let byCell = liveChoices.get(part);
  if (!byCell) {
    if (!state) {
      return;
    }
    byCell = new Map();
    liveChoices.set(part, byCell);
  }
  if (state) {
    byCell.set(choiceAt, state);
  } else {
    byCell.delete(choiceAt);
  }
}
export const liveChoiceOf = (part: Part, choiceAt: number): LiveChoice | undefined =>
  liveChoices.get(part)?.get(choiceAt);

const activeRowChoices = new WeakMap<Part, Map<number, Spot>>();
export function setActiveRowChoice(
  pagePart: Part,
  optionsAt: number,
  spot: Spot | undefined,
): void {
  let byOptions = activeRowChoices.get(pagePart);
  if (!byOptions) {
    if (!spot) {
      return;
    }
    byOptions = new Map();
    activeRowChoices.set(pagePart, byOptions);
  }
  if (spot) {
    byOptions.set(optionsAt, spot);
  } else {
    byOptions.delete(optionsAt);
  }
}
export function activeRowChoiceOf(pagePart: Part, optionsAt: number): Spot | undefined {
  const byOptions = activeRowChoices.get(pagePart);
  const spot = byOptions?.get(optionsAt);
  if (spot && spot.part.number < 0) {
    byOptions?.delete(optionsAt);
    return undefined;
  }
  return spot;
}

export function staticRowChoiceOf(
  cells: readonly Cell[],
  rowChoice: readonly [number, ...number[]] | undefined,
): Cell | undefined {
  if (!rowChoice) {
    return undefined;
  }
  let current: Cell | undefined = cells[rowChoice[0]];
  for (const step of rowChoice.slice(1)) {
    current = current?.rows?.cells[step];
  }
  return current;
}

export function resolveOptionsChoice(
  pagePart: Part,
  cell: Cell,
  fallbackGiven?: unknown,
): { readonly part: Part; readonly choice: Cell; readonly given: unknown } | undefined {
  if (cell.choiceAt !== undefined) {
    const choice = pagePart.list.cells[cell.choiceAt];
    const given = fallbackGiven === undefined ? pagePart.given[cell.choiceAt] : fallbackGiven;
    return choice ? { part: pagePart, choice, given } : undefined;
  }
  if (!cell.rowChoice) {
    return undefined;
  }
  const optionsAt = cell.isOptions ? cell.at : (cell.within ?? -1);
  const spot = activeRowChoiceOf(pagePart, optionsAt);
  const choice = spot?.part.list.cells[spot.at];
  return spot && choice ? { part: spot.part, choice, given: spot.part.given[spot.at] } : undefined;
}

export interface PopupState {
  readonly isOpen: boolean;
  readonly isWaiting: boolean;
  readonly items: readonly OptionNow[];
  readonly markedIndex: number;
  readonly statusWords: string;
}
function filteredPopupItems(box: Box, given: unknown, query: string): readonly OptionNow[] {
  const all = optionsIn(given);
  if (!isSearchChoice(box)) {
    return all;
  }
  const excluded = box.several ? new Set(searchChosenIds(given)) : undefined;
  if (handsOf(given).onSearch === undefined) {
    return filterOptions(all, query, excluded);
  }
  return excluded && excluded.size > 0 ? all.filter(({ id }) => !excluded.has(id)) : all;
}

const CLOSED_POPUP: PopupState = {
  isOpen: false,
  isWaiting: false,
  items: NO_OPTIONS,
  markedIndex: -1,
  statusWords: "",
};

function markedPopupIndex(
  choiceCell: Cell,
  given: unknown,
  live: LiveChoice | undefined,
  count: number,
): number {
  const rawMark = live
    ? live.markedIndex
    : choiceCell.box.several
      ? 0
      : Math.max(0, chosenAt(given));
  return rawMark < 0 ? -1 : Math.min(rawMark, count - 1);
}

interface CachedPopup {
  readonly given: unknown;
  readonly live: LiveChoice | undefined;
  readonly openSample: boolean;
  readonly value: unknown;
  readonly options: unknown;
  readonly empty: unknown;
  readonly waiting: unknown;
  readonly onChoose: unknown;
  readonly disabled: boolean | undefined;
  readonly state: PopupState;
}
const popupCaches = new WeakMap<Part, Map<number, CachedPopup>>();

export function popupStateOf(part: Part, choiceCell: Cell, given: unknown): PopupState {
  const live = liveChoiceOf(part, choiceCell.at);
  const openSample = isChoiceSampleOpen(given);
  const hands = handsOf(given);
  let byCell = popupCaches.get(part);
  const hit = byCell?.get(choiceCell.at);
  if (
    hit &&
    hit.given === given &&
    hit.live === live &&
    hit.openSample === openSample &&
    hit.value === hands.value &&
    hit.options === hands.options &&
    hit.empty === hands.empty &&
    hit.waiting === hands.waiting &&
    hit.onChoose === hands.onChoose &&
    hit.disabled === choiceCell.box.disabled
  ) {
    return hit.state;
  }
  const state = computePopupState(choiceCell, given, live, openSample, hands);
  if (!byCell) {
    byCell = new Map();
    popupCaches.set(part, byCell);
  }
  byCell.set(choiceCell.at, {
    given,
    live,
    openSample,
    value: hands.value,
    options: hands.options,
    empty: hands.empty,
    waiting: hands.waiting,
    onChoose: hands.onChoose,
    disabled: choiceCell.box.disabled,
    state,
  });
  return state;
}

function computePopupState(
  choiceCell: Cell,
  given: unknown,
  live: LiveChoice | undefined,
  openSample: boolean,
  { options, empty, waiting }: Hands,
): PopupState {
  const wantsOpen = live ? live.isOpen : openSample;
  if (!wantsOpen || isOff(choiceCell, given)) {
    return CLOSED_POPUP;
  }
  if (live?.isWaiting === true || options === undefined) {
    return {
      ...CLOSED_POPUP,
      isOpen: true,
      isWaiting: true,
      statusWords: waiting ?? DEFAULT_WAITING,
    };
  }
  const items = filteredPopupItems(choiceCell.box, given, live?.query ?? "");
  if (items.length === 0) {
    const statusWords = isSearchChoice(choiceCell.box) ? (empty ?? DEFAULT_EMPTY) : "";
    return { ...CLOSED_POPUP, isOpen: true, statusWords };
  }
  const markedIndex = markedPopupIndex(choiceCell, given, live, items.length);
  return { isOpen: true, isWaiting: false, items, markedIndex, statusWords: "" };
}

export const isOptionsShown = (part: Part, choiceCell: Cell, given: unknown): boolean => {
  const state = popupStateOf(part, choiceCell, given);
  return state.isOpen && (state.items.length > 0 || state.statusWords !== "");
};

export const optionsStatusOf = (part: Part, choiceCell: Cell, given: unknown): string =>
  popupStateOf(part, choiceCell, given).statusWords;

export function optionsStatusForCell(pagePart: Part, cell: Cell, fallbackGiven: unknown): string {
  const resolved = resolveOptionsChoice(pagePart, cell, fallbackGiven);
  return resolved ? optionsStatusOf(resolved.part, resolved.choice, resolved.given) : "";
}

export function listRowsForCell(
  pagePart: Part,
  cell: Cell,
  fallbackGiven: unknown,
): Each<ListOptionRow> | undefined {
  const resolved = resolveOptionsChoice(pagePart, cell, fallbackGiven);
  return resolved ? listRowsOf(resolved.part, resolved.choice, resolved.given) : undefined;
}

export function isOptionsPartGiven(pagePart: Part, cell: Cell, fallbackGiven: unknown): boolean {
  const resolved = resolveOptionsChoice(pagePart, cell, fallbackGiven);
  if (!resolved) {
    return false;
  }
  const { part, choice, given } = resolved;
  if (cell.isOptions) {
    return isOptionsShown(part, choice, given);
  }
  if (cell.isOptionsStatus) {
    return optionsStatusOf(part, choice, given) !== "";
  }
  return Boolean(
    cell.rows && cell.isListOption && popupStateOf(part, choice, given).items.length > 0,
  );
}

export interface ListOptionRow {
  readonly says: string;
  readonly called?: string | undefined;
  readonly on: boolean;
  readonly onPress: Press;
}
export function listRowsOf(part: Part, choiceCell: Cell, given: unknown): Each<ListOptionRow> {
  const state = popupStateOf(part, choiceCell, given);
  const { items, markedIndex } = state;
  const live = liveChoiceOf(part, choiceCell.at);
  const { onChoose } = handsOf(given);
  const isDead = onChoose === null || (choiceCell.box.disabled === true && onChoose === undefined);
  const marked = markedIndex >= 0 ? items[markedIndex] : undefined;
  const markKey = marked ? `${typeof marked.id}:${marked.id}` : "";
  return {
    items,
    shared: `${isDead}:${markKey}`,
    row: (item: OptionNow) => ({
      says: item.says,
      ...(item.called !== undefined && { called: item.called }),
      on: marked !== undefined && item.id === marked.id,
      onPress: isDead
        ? null
        : () => {
            if (live?.onPick) {
              live.onPick(item);
              return;
            }
            if (typeof onChoose !== "function") {
              return;
            }
            if (choiceCell.box.several) {
              (onChoose as (values: readonly (string | number)[]) => void)(
                toggledSearchIds(given, item.id),
              );
            } else {
              (onChoose as (value: string | number) => void)(item.id);
            }
          },
    }),
  };
}
