// What the editor shows of a field alone: what somebody types there, and the texts for it that nobody has drawn yet. A switch can
// have a label as well.
import type { AboutField } from "#board/adjust-field";
import { type Takes, TAKES } from "#bones/takes";
import type { Asked, Lines } from "#web/board/layer-lines";
import type { Option } from "#web/board/popup";

export type { AboutField } from "#board/adjust-field";

type Ways = Pick<Asked, "look" | "want">;
/** The first one is anything. */
const takesOf = (now: Takes | undefined, { look, want }: Ways): readonly Option[] =>
  [undefined, ...TAKES].map((to) => ({
    ...{ says: to ?? "anything", isOn: to === now },
    onTry: (isThere) => look(isThere ? { do: "takes", to } : undefined),
    onChoose: () => want({ do: "takes", to }),
  }));
export function fillField(
  { takes: list, texts, newLook }: Lines,
  ways: Ways,
  field: AboutField | undefined,
): void {
  const { takes, lacks = [] } = field ?? {};
  list.show(takesOf(takes, ways));
  for (const as of ["label", "mistake"] as const) {
    texts[as].hidden = !lacks.includes(as);
  }
  // Nobody can draw anything in a field. So it has no states but those of its texts.
  newLook.element.hidden = field !== undefined;
}
