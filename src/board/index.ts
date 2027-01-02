// A board for people and agents: one without a server, and what a server needs for one. docs/board.md and docs/server.md have
// all of it.
export { BOARD_PAGE } from "#board/board-page";
export { wrongHand, wrongSent } from "#board/check";
export { forAgent } from "#board/for-agent";
export { tellBoard, type ToldBoard } from "#board/lines";
export type { Point, Span } from "#board/rect";
export {
  type ActiveNote,
  type Answered,
  type HistoryEntry,
  type Kept,
  Room,
  type UndoPlan,
} from "#board/room";
export {
  type BoardRow,
  type Lies,
  type Notes,
  type Places,
  rowsOf,
  sayRows,
  type Size,
} from "#board/rows";
export type { Moved, Spot } from "#board/stroke";
export { isNewer, type Newer, NewerBoard } from "#board/stored";
export { TalkRoom } from "#board/talk-room";
export { type Step, stepsOf } from "#board/walk";
export { writeSteps } from "#board/walk-lines";
export { WALK_PAGE } from "#board/walk-page";
export {
  type Alone,
  alone,
  type Answer,
  type Beside,
  type Hand,
  type MovedStroke,
  type Note,
  type NoteStep,
  type Pin,
  type Sent,
  type Start,
  type Stroke,
  type Talk,
  type Thread,
  type Who,
  type Wire,
  type Word,
} from "#board/wire";
