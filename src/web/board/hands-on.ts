// Everything with which somebody does something at a board: hands, keys, and the field where they type. And who has the
// focus after that.
import type { Measure } from "#web/board/aim";
import { Editor } from "#web/board/editor";
import { Field } from "#web/board/field";
import { askFor } from "#web/board/ask";
import { Hand } from "#web/board/hand";
import { openMenu } from "#web/board/hand-menu";
import { Keyboard } from "#web/board/keyboard";
import type { Panel } from "#web/board/panel";
import type { Desk } from "#web/board/press";
import type { Surface } from "#web/board/surface";

export class HandsOn {
  readonly field: Field;
  readonly hand: Hand;
  readonly keyboard: Keyboard;
  readonly editor: Editor;
  private readonly surface: Surface;
  private readonly panel: Panel;

  /** `onRoom` hears that the editor covers more or less of the window. */
  constructor(
    surface: Surface,
    panel: Panel,
    { measure, onRoom }: { readonly measure: () => Measure; readonly onRoom: () => void },
    signal: AbortSignal,
  ) {
    [this.surface, this.panel] = [surface, panel];
    this.field = new Field(surface, signal, (isLeft) => this.afterTyping(isLeft));
    panel.addField(this.field.element);
    this.hand = new Hand(panel.canvas, surface, this.desk(measure), signal);
    this.keyboard = new Keyboard(surface, this.field, this.hand, panel, signal);
    const { field, keyboard } = this;
    this.editor = new Editor({ surface, field, clipboard: keyboard.clipboard }, panel, onRoom);
    panel.board.addEventListener("pointerdown", () => this.takeFocus(), { signal });
  }
  private desk(measure: () => Measure): Desk {
    const { field, panel, surface } = this;
    const said = new Set<string>();
    return {
      measure,
      write: (path) => field.write(path),
      change: (note, isNew) => field.change(note, isNew),
      writeOn: (at) => {
        const [x, y] = surface.pointAt(at);
        field.writeOn([x, y - surface.sentences.letters.line / 2]);
      },
      sayAt: (box) => {
        const { talk } = surface;
        if (talk) {
          talk.begin(box);
        } else if (box === undefined) {
          panel.say("Press on a box to say something about it.");
        } else {
          // An app without threads still has the drawing, and that can say something at its boxes.
          field.sayAt(box);
        }
      },
      menu: (press) => openMenu(this.editor.doing, panel, press),
      finish: () => {
        field.finish();
        panel.bars.close();
      },
      say: (what) => panel.say(what),
      sayOnce: (what) => {
        if (!said.has(what)) {
          said.add(what);
          panel.say(what);
        }
      },
      made: (box) => {
        surface.tools.done();
        if (box !== undefined) {
          askFor(surface, field, box);
        }
      },
    };
  }

  /** Somebody presses a button of a bar. `isByHand` is false for a key: whoever came there with those stays there. */
  press(press: () => void, isByHand: boolean): void {
    const { field, surface, panel } = this;
    field.finish();
    if (isByHand && surface.talk?.isWriting) {
      // Whoever presses there is at the board again. But the press itself can begin another word.
      panel.board.focus({ preventScroll: true });
    }
    press();
    if (isByHand || !panel.focused) {
      this.takeFocus();
    }
  }
  /**
   * Keys belong to the board while somebody has to do with it, but not to one that only came into sight. Whoever writes
   * in a thread points at boxes, and goes on writing.
   */
  takeFocus(): void {
    const { panel, field, surface } = this;
    const { bars, board } = panel;
    const isTyping = field.isOpen || bars.isTyping || surface.talk?.isWriting === true;
    if (!isTyping && !bars.keys.isOpen && panel.focused !== board) {
      board.focus({ preventScroll: true });
    }
  }
  /** Whoever `isLeft` has gone somewhere else with the focus, and wants to stay there. */
  private afterTyping(isLeft: boolean): void {
    this.keyboard.goBack();
    if (!isLeft) {
      this.takeFocus();
    }
  }
  /** Somebody may only look from now on. Nothing comes of what they were about to do. */
  stop(): void {
    if (!this.surface.canDraw) {
      this.hand.cancel();
      this.field.finish(false);
    }
  }
  /** Right before a picture. */
  step(): void {
    this.field.step();
    this.hand.step();
    this.keyboard.step();
    this.surface.angle.stay(() => this.editor.step());
  }
}
