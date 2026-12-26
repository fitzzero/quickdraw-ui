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

/** What is known about a box, one word behind the other. */
interface Facts<Self> extends Drawn {
  /** It takes all the room the others leave. */
  readonly rest: Self;
  /** One is drawn, any number can be there. */
  readonly many: Self;
  /** It can hold more than fits. */
  readonly scrolls: Self;

  wide(size: number): Self;
  high(size: number): Self;
  /** A solid slab. */
  thick(size: number): Self;

  /** It lies on another box and takes no room. */
  over(box: string): Self;
  at(place: Place): Self;
  behind(box: string, distance?: number): Self;
  inFrontOf(box: string, distance?: number): Self;
  rightOf(box: string, distance?: number): Self;
  leftOf(box: string, distance?: number): Self;
  above(box: string, distance?: number): Self;
  below(box: string, distance?: number): Self;
  /** Its front looks so many degrees to your left or right. */
  turned(degrees: number, side: "left" | "right"): Self;

  /** It's there only in this state of the box around it. */
  onlyIn(state: string): Self;
  /** An arrow to another box, and what happens there. */
  to(box: string, does?: string): Self;
}

/** What a box that holds others gets in its brackets. */
interface Holds {
  /** The boxes inside, in their order. */
  (inside: Boxes): Drawn;
  /** The boxes inside in each state, when all of them are there only in one. */
  states(inside: Readonly<Record<string, Boxes>>): Drawn;
}

/** A box that holds others. */
export interface Holder extends Facts<Holder>, Holds {}

/** A box that holds nothing, until it says which way its insides go. */
export interface Box extends Facts<Box> {
  /** It holds others, from left to right. */
  readonly row: Holder;
  /** It holds others, from top to bottom. */
  readonly column: Holder;
}

/** What a box is. In its brackets stands what the screen says. Without them, code gives the words. */
export interface Kind extends Box {
  (words: string): Box;
}

/** A screen holds its insides from top to bottom, or from left to right with `row`. */
export interface Screen extends Facts<Screen>, Holds {
  /** Its title. */
  (words: string): Screen;
  readonly row: Holder;
}

/** The same part once more. It holds what it holds where it was drawn. */
export type Part = Facts<Part>;

/** A plain box that holds nothing. */
export declare const box: Box;
/** A plain box with others inside, from left to right. */
export declare const row: Holder;
/** A plain box with others inside, from top to bottom. */
export declare const column: Holder;
export declare const screen: Screen;

export declare const title: Kind;
export declare const text: Kind;
export declare const picture: Kind;
export declare const button: Kind;
export declare const link: Kind;
export declare const field: Kind;
export declare const toggle: Kind;
/** A 3D model. */
export declare const model: Kind;

export declare const service: Kind;
export declare const database: Kind;
export declare const files: Kind;
export declare const queue: Kind;
export declare const job: Kind;
export declare const external: Kind;

/** The same part once more, by its address. */
export declare function same(part: string): Part;

/** A whole drawing: its screens, or the parts of a back end. */
export declare function drawing(boxes: Boxes): Drawn;
