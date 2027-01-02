// The arrows over the pages, with what they do. Words are always as large, however far away one is.
import { PAD } from "#board/words-on-arrows";
import type { Letters } from "#skin/skin";
import { arrowNearOf, drawArrow } from "#web/board/arrow-lines";
import { wordsSeen } from "#web/board/arrow-words";
import { type Lead, leadsSeen, sharesOn } from "#web/board/arrows";
import { faded } from "#web/board/ink";
import { ringAt } from "#web/board/mark-step";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";
import { titleLetters } from "#web/board/titles";

export { markStep } from "#web/board/mark-step";

export function markArrows(
  over: Over,
  surface: Surface,
  /** Says whether somebody writes there right now. Then the words are in a field of their own. */
  field: { readonly isAt: (name: string) => boolean },
  words: Letters,
  /** From the side, the letters in this part of the window go over most of what is higher than the lines. */
  penAt: (words: Parameters<Over["patch"]>[0]) => Over = () => over,
): void {
  const { hand, arrows, ground } = over.tint;
  const letters = titleLetters(words);
  const shareOf = sharesOn(surface);
  const isMeant = ({ name }: Lead): boolean => name === surface.led || name === surface.hovered;
  // What the hand means lies on top, and all of it is strong. So one can follow it wherever others cross it.
  const seen = leadsSeen(surface, shareOf);
  const leads = [...seen].sort((one, two) => +isMeant(one) - +isMeant(two));
  const near = arrowNearOf(over.view.zoom);
  for (const lead of leads) {
    const pale = isMeant(lead) ? 1 : 0.45 + 0.55 * near;
    const color = faded(isMeant(lead) ? hand : arrows, shareOf(lead) * pale);
    const drawn = surface.leading.drawnOf(lead.name);
    const apart = [ringAt(surface, lead.from), ringAt(surface, lead.to)] as const;
    const look = isMeant(lead) ? { color, line: 3 } : { color, quiet: lead.quiet };
    drawArrow(over, lead.path, { ...look, apart, drawn });
  }
  // No line goes through words. Those of an arrow can only lie on others while the hand means it.
  const places = wordsSeen(surface, seen);
  for (const lead of leads) {
    const [rect, share] = [places.get(lead.name), shareOf(lead)];
    // They stand about in the middle of its way, so they come once the line is there.
    const isThere = surface.leading.drawnOf(lead.name) > 0.5;
    if (rect && isThere && !field.isAt(lead.name)) {
      const [edge, ink] = isMeant(lead) ? [hand, hand] : [0, arrows];
      over.patch(rect, { fill: faded(ground, share), edge, round: 5 });
      penAt(rect).words(lead.does, letters, [rect.x + PAD, rect.y - 1], faded(ink, share));
    }
  }
}
