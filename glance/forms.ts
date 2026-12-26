// The list of all forms.
import * as blocks from "./blocks";
import { always, type Form, wording } from "./form";
import * as html from "./html";
import * as json from "./json";
import * as marks from "./marks";
import * as ours from "./ours";
import { read, readAnswer } from "./parse";
import * as picture from "./picture";
import * as today from "./today";
import { write } from "./typed";

export const FORMS = {
  today,
  marks: wording(marks),
  blocks: wording(blocks),
  ours: wording(ours),
  /** Typed code. Its answers are read by TypeScript's parser, which goes on after a mistake. */
  typed: { ...wording({ read, write }), read: readAnswer },
  html: { write: html.write, read: html.read, asks: always, makes: always },
  json,
  picture,
} as const satisfies Record<string, Form>;

export type FormName = keyof typeof FORMS;

export const formOf = (name: FormName): Form => FORMS[name];
