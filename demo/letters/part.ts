// A board page drawn by `drawPart`, with the letters of `#web/letters`.
import { readText } from "@fitzzero/quickdraw-ui/bones";
import { bones, type Color, inDark, inLight, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { type BoardRuler, newRuler } from "#board/letters";
import { newPart, type Part, take } from "#engine/given";
import { layOut } from "#engine/layout";
import { type Cell, prepare } from "#engine/page";
import { drawPart, newDrawn, type Pen } from "#engine/part";
import type { Shapes } from "#engine/shape";
import { inContext } from "#web/context";
import { isRtl, type TextWriter } from "./scenes";

export interface PartScene {
  readonly kind: "part";
  readonly ground: Color;
  readonly shapes: Shapes;
  readonly width: number;
  readonly height: number;
}

export function buildPartScene(letters: TextWriter, isLight: boolean): PartScene {
  const skin = isLight ? inLight(bones) : inDark(bones);
  const parsed = readText(
    [
      "BoardCard: screen",
      "  Head: row",
      '    Title: title "ferry 11:45 => Wavecrest"',
      '    Action: button "Launch 🚀"',
      "  Search: field",
      '  Note: text "Tomorrow: fluffy office, 24 affine fjords and Übergrößenträger."',
      '  Arabic: text "ساعة المكتبة متقدمة 7 دقائق (تقريبًا)."',
      '  Hindi: text "पुस्तकालय की घड़ी 7 मिनट आगे चलती है"',
      "  Canvas: 300x76",
    ].join("\n"),
  );
  const page = prepare(parsed.tree, "BoardCard", skin, null);
  const part = newPart(page);
  take(part, {});
  const ruler = newRuler((text, font) => letters.wideOf(text, font));
  const [width, height] = [380, 360];
  layOut(part, ruler, { wide: width, high: height });
  const pen = demoPen(ruler, letters, skin);
  const drawn = newDrawn();
  drawPart(part, skin.paper, pen, drawn, -1);
  return { kind: "part", ground: skin.paper.ground, shapes: drawn.shapes, width, height };
}

function demoPen(ruler: BoardRuler, writer: TextWriter, skin: Skin): Pen {
  const names = { ...skin.words, ...skin.names };
  const writeCell = (part: Part, cell: Cell, ink: Color, shapes: Shapes): void => {
    const { at, look, box, place } = cell;
    if (box.kind === "picture" || box.kind === "model") {
      return;
    }
    const [x = 0, y = 0, wide = 0, high = 0] = [part.x[at], part.y[at], part.w[at], part.h[at]];
    const { padX, padY, lead, middle, words: font } = look;
    if (box.kind === "field") {
      const spot = { x: x + padX, y: y + (high - font.line) / 2, place, room: wide - padX * 2 };
      writer.put({ words: box.name, letters: font, ink: skin.paper.hint }, spot, shapes);
      return;
    }
    const text = part.words[at] ?? "";
    if (text === "") {
      return;
    }
    const lines = ruler.linesOf(part, at);
    const top = y + padY + Math.max(0, high - padY * 2 - lines.length * font.line) / 2;
    const rtl = isRtl(text);
    const room = Math.max(0, wide - padX * 2 - lead);
    for (const [k, ln] of lines.entries()) {
      const dx = middle ? (room - ln.wide) / 2 : rtl ? Math.max(0, room - ln.wide) : 0;
      const said = inContext(text, ln.from, ln.to, rtl);
      const spot = { x: x + padX + lead + dx, y: top + k * font.line, place };
      writer.put({ words: said, letters: font, ink, isRtl: rtl }, spot, shapes);
    }
  };
  return {
    begin: () => {
      writer.oldest = writer.next;
    },
    oldest: () => writer.oldest,
    gone: () => writer.gone,
    write: writeCell,
    name: (part, cell, shapes) => {
      const [x = 0, y = 0] = [part.x[cell.at], part.y[cell.at]];
      const wide = writer.wideOf(cell.box.name, names) + 6;
      const patch = { x: x + 8, y: y - names.line / 2, wide, high: names.line };
      shapes.box(patch, { place: cell.place, fill: cell.look.fill, round: 3 });
      writer.put(
        { words: cell.box.name, letters: names, ink: skin.paper.names },
        { x: patch.x + 3, y: patch.y, place: cell.place },
        shapes,
      );
    },
  };
}
