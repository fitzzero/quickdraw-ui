// What a call says to a reader. Every form gets the same words around it.
import { createHash } from "node:crypto";
import { type Call, isRow, type Item, itemsFor, type Paper, type Task } from "./calls";
import type { FormName } from "./forms";
import * as ops from "./ops";
import * as ours from "./ours";

const list = (items: readonly Item[]): string =>
  items.map(({ text }, index) => `${index + 1}. ${text}`).join("\n");

/**
 * The last sentence says what the questions mean by a box. Blocks and typed code have `box` as
 * a word for the plain ones only, and without it a small model counts no others.
 */
const HOW =
  'each on a line of its own, like "1: answer". Write nothing else. Use the names as they ' +
  "stand in the drawing. Several names are separated by commas. In the questions, every " +
  "screen, button, text, service, database and so on is called a box.";

function readPrompt(task: Task, form: FormName, text: string, asked: string): string {
  const answerThem = `Answer the questions about it, ${HOW}\n\n${asked}\n`;
  if (task === "guess") {
    return (
      "There is a drawing, and you can't see it. Answer the questions about it all the same, " +
      `${HOW}\n\n${asked}\n`
    );
  }
  if (form === "picture") {
    return `Here is a drawing.\n\n${answerThem}`;
  }
  const page = task === "read-page" ? `This is how it is written:\n\n${ours.PAGE}\n` : "";
  return `Here is a drawing as text.\n\n${page}<drawing>\n${text}</drawing>\n\n${answerThem}`;
}

function changePrompt(task: Task, text: string, items: readonly Item[]): string {
  const [these, dont] =
    items.length === 1
      ? ["Make this change", "the change doesn't mention"]
      : ["Make these changes", "the changes don't mention"];
  const small = task === "change-small" || task === "ten-small";
  const how = small
    ? `${these}. Give back only the changes, one a line. There are only five verbs, and these ` +
      `lines are examples of them:\n\n${ops.PAGE}`
    : `${these} and give back the whole drawing in the same form, and nothing else. ` +
      `Everything ${dont} stays exactly as it is.\n`;
  return `Here is a drawing as text.\n\n<drawing>\n${text}</drawing>\n\n${how}\n${list(items)}\n`;
}

/** What a call says. `text` is the drawing in its form, as the last call of a row left it. */
export function promptOf({ task, form, step }: Call, paper: Paper, text: string): string {
  if (isRow(task)) {
    return changePrompt(task, text, (paper.tens ?? []).slice(step - 1, step));
  }
  if (task === "change" || task === "change-small") {
    return changePrompt(task, text, itemsFor(paper.changes, form));
  }
  return readPrompt(task, form, text, list(itemsFor(paper.questions, form)));
}

/** A short mark of a prompt. When it changes, the saved answer belongs to another question. */
export const markOf = (prompt: string, text: string, form: FormName): string =>
  createHash("sha256")
    .update(prompt + (form === "picture" ? text : ""))
    .digest("hex")
    .slice(0, 12);
