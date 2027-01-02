// One out of a list as HTML: the browser's own `<select>`. It has the press, the keys, the first letters that lead to an entry, and the
// list that a phone opens for one. It lies on all of its box, see-through while the engine draws, and what one sees of it are the words
// of the chosen one and a sign at the end. Only the word `choice` brings this along.
import {
  type Cell,
  chosenAt,
  chosenChipsOf,
  chosenLabelOf,
  handsOf,
  heardName,
  isCustomSelect,
  isLong,
  isOff,
  isOn,
  isSearchChoice,
  liveChoiceOf,
  type OptionNow,
  optionRowId,
  optionsIn,
  type Part,
  popupStateOf,
  resolveOptionsChoice,
  staticRowChoiceOf,
} from "#engine/options";
import { type Full, SIGN, type Skin } from "#skin/skin";
import { css } from "#twin/color";
import { fontOf } from "#twin/css";
import { idIn } from "#twin/field";
import { EMPTY } from "#twin/off";
import { type Attributes, clean, hintIn, mark } from "#twin/says";

const px = (size: number): string => `${size}px`;

/** The words in a list, the hint first, and the number of those that one sees. */
export interface Listed {
  readonly words: readonly string[];
  readonly now: number;
}
/**
 * So many options are there from the beginning. Each of them is an element, and sixty rows with fifty in each would take several times as
 * long to open as sixty fields. So of a longer list, only what one sees while it's closed is there at first, and whoever runs the page
 * brings the others. A build writes all of them, because nobody could choose anything before its code comes.
 */
const MANY = 12;
export const closed = ({ words, now }: Listed): Listed =>
  now > 0
    ? { words: [words[0] ?? "", words[now] ?? ""], now: 1 }
    : { words: words.slice(0, 1), now: 0 };

export const chipPadYOf = ({ padY, high, words }: Full): number =>
  Math.max(padY, Math.max(4, Math.floor((high - (words.line + 6)) / 2)));

export const chipRoundOf = ({ round, words }: Full): number =>
  Math.max(4, Math.min(round, Math.round((words.line + 6) / 2)));

/** Combobox ARIA and placeholder attributes for a searchable choice or an upgraded desktop choice. */
export function choiceSays(part: Part, cell: Cell): Attributes {
  const given = part.given[cell.at];
  const isSearch = isSearchChoice(cell.box);
  if (!isSearch && !isCustomSelect(part, cell.at)) {
    return {};
  }
  const popup = popupStateOf(part, cell, given);
  const { controlsId, activeId } = comboboxControlsOf(part, cell, popup.isOpen, popup.markedIndex);
  if (isSearch) {
    const hasChips = Boolean(cell.box.several && chosenChipsOf(part, cell.at, given).length > 0);
    const hint = hasChips ? "" : hintIn(part, cell);
    return {
      role: "combobox",
      "aria-autocomplete": "list",
      "aria-haspopup": "listbox",
      "aria-expanded": String(popup.isOpen),
      "aria-controls": controlsId,
      "aria-activedescendant": activeId,
      placeholder: hint || undefined,
    };
  }
  return {
    role: "combobox",
    "aria-haspopup": "listbox",
    "aria-expanded": String(popup.isOpen),
    "aria-controls": controlsId,
    "aria-activedescendant": activeId,
    "data-empty": mark(chosenAt(given) < 0),
  };
}

function comboboxControlsOf(
  part: Part,
  cell: Cell,
  isOpen: boolean,
  markedIndex: number,
): { readonly controlsId: string | undefined; readonly activeId: string | undefined } {
  const listCell = cell.optionsAt === undefined ? undefined : part.list.cells[cell.optionsAt + 1];
  const rawListId = listCell?.id ?? cell.pageListboxId;
  const targetId = listCell
    ? idIn(part, listCell.id)
    : rawListId === undefined
      ? undefined
      : `qd-${rawListId}`;
  const controlsId = isOpen || listCell ? targetId : undefined;
  const activeId =
    isOpen && rawListId !== undefined && markedIndex >= 0
      ? optionRowId(rawListId, markedIndex, listCell ? part.key : "")
      : undefined;
  return { controlsId, activeId };
}

export function chipsHtmlOf(chips: readonly OptionNow[], disabled: boolean): string {
  const off = disabled ? " disabled" : "";
  return chips
    .map(
      ({ says }, k) =>
        `<span class="c" data-chip="${k}"><span class="cs">${clean(says)}</span>` +
        `<button type="button" class="cx" tabindex="-1" aria-label="Remove ${clean(says)}"${off}>✕</button></span>`,
    )
    .join("");
}

/**
 * The element, and the sign behind it. `says` is all that the element says about its box. A browser that is asked to load the page
 * once more would bring back what somebody has chosen the last time, and no code would know.
 */
export function choiceHtml(part: Part, cell: Cell, says: string, isAhead: boolean): string {
  if (isSearchChoice(cell.box)) {
    const given = part.given[cell.at];
    const live = liveChoiceOf(part, cell.at);
    if (cell.box.several) {
      const chips = chosenChipsOf(part, cell.at, given);
      const query = live?.query ?? "";
      const val = query ? ` value="${clean(query)}"` : "";
      const inner = chipsHtmlOf(chips, isOff(cell, given));
      return `<span class="in">${inner}<input class="ci" type="text" size="1" autocomplete="off"${says}${val}></span><i class="e" aria-hidden="true">${SIGN.says}</i>`;
    }
    const shown = live?.isOpen ? live.query : chosenLabelOf(part, cell.at, given);
    const val = shown ? ` value="${clean(shown)}"` : "";
    return `<input class="in" type="text" size="1" autocomplete="off"${says}${val}><i class="e" aria-hidden="true">${SIGN.says}</i>`;
  }
  const all = { words: wordsIn(part, cell), now: nowIn(part, cell) };
  const list = listHtml(isAhead || all.words.length <= MANY + 1 ? all : closed(all));
  return `<select class="in" autocomplete="off"${says}>${list}</select><i class="e" aria-hidden="true">${SIGN.says}</i>`;
}
/**
 * What stands in its list. First comes the hint, which one sees as long as nothing is chosen, and which nobody can choose. Every option
 * is known by its number, because an `id` can be a text or a number, and HTML only knows texts.
 */
const listHtml = ({ words, now }: Listed): string =>
  words
    .map((says, k) => {
      const about = k === 0 ? '"" disabled hidden' : `"${k}"`;
      return `<option value=${about}${k === now ? " selected" : ""}>${clean(says)}</option>`;
    })
    .join("");
/** All words in the list, the hint first. */
export const wordsIn = (part: Part, cell: Cell): readonly string[] => [
  hintIn(part, cell),
  ...optionsIn(part.given[cell.at]).map(({ says }) => says),
];
/** Which of them one sees right now, by its number in there. */
export const nowIn = ({ given }: Part, { at }: Cell): number => 1 + chosenAt(given[at]);

/** What holds for every one of them. Its sign takes no press away from it. */
export const RULES: readonly string[] = [
  ".qd select,.qd button.in{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}",
  ".qd button.in{display:flex;align-items:center;overflow:hidden;white-space:nowrap}",
  `.qd .e{flex:none;width:${px(SIGN.wide)};display:flex;align-items:center;justify-content:center;pointer-events:none}`,
  ".qd span.c{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:3px 6px 3px 10px}",
  ".qd .cs{min-width:0;overflow:hidden;white-space:nowrap}",
  ".qd .cx{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1}",
  ".qd .ci{flex:1 1 64px;min-width:48px;width:0}",
  ".qd .ci:focus-visible{outline:none}",
];
/**
 * The sign stands behind the element, and its margin takes back all of the room for that. So it lies on the end of the box, and nothing
 * needs a `position`, by which a browser would draw it after its neighbors. Where larger letters have no room, the player gives the words
 * smaller ones, as it does with the hint of a field (src/web/fields.ts). Before that, no such element has a `style`.
 */
export const ownRules = (me: string, cell: Cell): string => {
  const { look } = cell;
  const { padX, words } = look;
  const isSearch = isSearchChoice(cell.box);
  const customBtn =
    !isSearch && (cell.optionsAt !== undefined || cell.pageOptionsAt !== undefined)
      ? `${me}>button.in[style]{font-size:calc(${px(words.size)}*var(--hint,1))}`
      : "";
  const base =
    `${me}>.e{margin:0 ${px(padX)} 0 ${px(-padX - SIGN.wide)};${fontOf(words)}}` +
    `${me}>select[style]{font-size:calc(${px(words.size)}*var(--hint,1))}` +
    customBtn;
  if (!isSearch || !cell.box.several) {
    return base;
  }
  const padY = chipPadYOf(look);
  const round = chipRoundOf(look);
  return (
    base +
    `${me}>span.in{display:flex;flex-wrap:wrap;align-items:center;align-content:center;gap:6px;padding-top:${px(padY)};padding-bottom:${px(padY)}}` +
    `${me} span.c{border-radius:${px(round)}}` +
    `${me} .cx{border-radius:${px(Math.max(3, round - 2))};font-size:${px(Math.round(words.size * 0.8))}}` +
    `${me} .ci{height:${px(words.line + 6)}}`
  );
};
/**
 * The list that a browser opens. In Chrome, its entries have the colors of their element, and that has none while the engine draws. So
 * they always have some of their own.
 */
export const listRule = ({ paper }: Skin): string =>
  `.qd option{color:${css(paper.ink)};background:${css(paper.ground)}}` +
  `.qd :has(>.in>.ci:focus-visible){outline:2px solid ${css(paper.ring)};outline-offset:2px}` +
  `.qd :is(.v,.w) :has(>.in>.ci:focus-visible){outline-offset:-2px}`;
/** As long as nothing is chosen, one sees the hint, in the color of all hints. */
export const hintRule = ({ paper }: Skin): string =>
  `.qd ${EMPTY}{color:${css(paper.hint)}}` +
  `.qd button.in[data-empty]:not(:disabled){color:${css(paper.hint)}}` +
  `.qd span.c{background:${css(paper.mark)}}`;

export function optionPlaceOf(row: Part, list: Cell, count: number): Attributes {
  const optionCell = list.rows?.cells[0];
  const given = optionCell === undefined ? undefined : row.given[0];
  const isSelected = optionCell !== undefined && isOn(optionCell, given);
  const { called } = handsOf(given);
  const isOne = isLong(list, count);
  const parentKey = row.key.includes(".") ? row.key.slice(0, row.key.lastIndexOf(".")) : "";
  return {
    id: optionRowId(list.id, row.number, parentKey),
    role: "option",
    "aria-selected": String(isSelected),
    "aria-label": typeof called === "string" && called !== "" ? called : undefined,
    "aria-posinset": isOne ? String(row.number + 1) : undefined,
    "aria-setsize": isOne ? String(count) : undefined,
  };
}

export function choiceListNameOf(part: Part, cell: Cell): Attributes {
  const resolved = resolveOptionsChoice(part, cell);
  const staticChoice = staticRowChoiceOf(part.list.cells, cell.rowChoice);
  return {
    "aria-label": resolved
      ? heardName(resolved.part, resolved.choice)
      : (staticChoice?.box.name ?? cell.box.name),
  };
}

export function choiceListboxOf(part: Part, cell: Cell, room: string): Attributes {
  const resolved = resolveOptionsChoice(part, cell);
  const choice = resolved?.choice ?? staticRowChoiceOf(part.list.cells, cell.rowChoice);
  return {
    id: idIn(part, cell.id),
    role: "listbox",
    tabindex: "-1",
    "aria-multiselectable": choice?.box.several ? "true" : undefined,
    ...choiceListNameOf(part, cell),
    style: room === "0px" ? undefined : `padding-bottom:${room}`,
  };
}

export const listOptionPressOf = (part: Part, cell: Cell, canPress: boolean): Attributes => ({
  "data-press": mark(canPress),
  "data-on": mark(isOn(cell, part.given[cell.at])),
});

export const CONTRAST: readonly string[] = [
  ".qd [role=option][aria-selected=true]{outline:3px solid Highlight;outline-offset:-3px}",
  ".qd span.c{background:Canvas!important;outline:1px solid CanvasText;outline-offset:-1px}",
  ".qd button.in[data-empty]{color:GrayText!important}",
  ".qd :has(>.in>.ci:focus-visible){outline-color:Highlight!important}",
];
