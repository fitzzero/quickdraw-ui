// A chart as a table, for whoever can't see it: a row for each lane, a column for each time below it, and one for the highest
// value. All numbers are those that were measured.
import { type ChartOptions, NOTHING, readsOf, type Tick, wordsOf } from "#chart/given";
import { valuesOf } from "#chart/series";
import { clean } from "#twin/html";

const cell = (tag: "td" | "th", says: string, scope?: "col" | "row"): string =>
  `<${tag}${scope ? ` scope="${scope}"` : ""}>${clean(says)}</${tag}>`;
export function tableOf(given: ChartOptions, times: readonly Tick[]): string {
  const { lanes, says, from, step } = given;
  const { amountOf, timeOf } = wordsOf(given);
  const columns = times.filter(({ at }) => at >= from);
  const reads = columns.map(({ at }) => readsOf(given, { at }).lanes);
  const heads = [...columns.map(({ at }) => timeOf(at)), "Highest"];
  const rows = lanes.map(({ name, of }, n) => {
    const values = valuesOf(of);
    const when = highestOf(values);
    const highest =
      when < 0 ? NOTHING : `${amountOf(values[when] ?? 0)}, ${timeOf(from + when * step)}`;
    const cells = reads.map((lane) => cell("td", lane[n]?.says ?? ""));
    return `<tr>${cell("th", name, "row")}${cells.join("")}${cell("td", highest)}</tr>`;
  });
  // The corner is no head of anything.
  const head = cell("td", "") + heads.map((one) => cell("th", one, "col")).join("");
  return `<table><caption>${clean(says)}</caption><thead><tr>${head}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
}
/** Where the highest value is, or -1 when there's none at all. */
function highestOf(values: Float64Array): number {
  let found = -1;
  for (let k = 0; k < values.length; k++) {
    const value = values[k] as number;
    if (!Number.isNaN(value) && (found < 0 || value > (values[found] as number))) {
      found = k;
    }
  }
  return found;
}
