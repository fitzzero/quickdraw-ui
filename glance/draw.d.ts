// The words of the drawing as typed code. Only the compiler reads this file: it knows every
// word, so a wrong one is an error before anybody draws anything. Nothing here ever runs.

declare const drawn: unique symbol;

/** A box as a drawing holds it. Only the words below make one. */
export interface Drawn {
  readonly [drawn]: true;
}

/** Boxes by their names. */
export type Boxes = Readonly<Record<string, Drawn>>;

export type Place =
  | "middle"
  | "left"
  | "right"
  | "top"
  | "bottom"
  | "top left"
  | "top right"
  | "bottom left"
  | "bottom right";

/** A box and what is known about it, one word behind the other. */
export interface Box extends Drawn {
  /** What is inside, from top to bottom. */
  (inside: Boxes): Drawn;
  /** What is inside in each of its states, when all of it is there only in one. */
  states(inside: Readonly<Record<string, Boxes>>): Drawn;

  /** What is inside goes from left to right. */
  readonly row: Box;
  /** It takes all the room the others leave. */
  readonly rest: Box;
  /** One is drawn, any number can be there. */
  readonly many: Box;
  /** It can hold more than fits. */
  readonly scrolls: Box;

  /** What the screen says. */
  says(words: string): Box;
  wide(size: number): Box;
  high(size: number): Box;
  /** A solid slab. */
  thick(size: number): Box;

  /** It lies on another box and takes no room. */
  over(box: string): Box;
  at(place: Place): Box;
  behind(box: string, distance?: number): Box;
  inFrontOf(box: string, distance?: number): Box;
  rightOf(box: string, distance?: number): Box;
  leftOf(box: string, distance?: number): Box;
  above(box: string, distance?: number): Box;
  below(box: string, distance?: number): Box;
  /** Its front looks so many degrees to your left or right. */
  turned(side: "left" | "right", degrees: number): Box;

  /** It's there only in this state of the box around it. */
  onlyIn(state: string): Box;
  /** An arrow to another box, and what happens there. */
  to(box: string, does?: string): Box;
}

/** A plain box. */
export declare const box: Box;
/** A plain box with its insides from left to right. */
export declare const row: Box;
export declare const screen: Box;

export declare const title: Box;
export declare const text: Box;
export declare const picture: Box;
export declare const button: Box;
export declare const link: Box;
export declare const field: Box;
export declare const toggle: Box;
/** A 3D model. */
export declare const model: Box;

export declare const service: Box;
export declare const database: Box;
export declare const files: Box;
export declare const queue: Box;
export declare const job: Box;
export declare const external: Box;

/** The same part once more, by its address. */
export declare function same(part: string): Box;

/** A whole drawing: its screens, or the parts of a back end. */
export declare function drawing(boxes: Boxes): Drawn;
