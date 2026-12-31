// With `?walk`, one walks through this one: where a message goes.
import { readText } from "@fitzzero/quickdraw-ui/bones";
import { type Lies, type Start, tellBoard } from "@fitzzero/quickdraw-ui/board";

const TEXT = `Ada: screen, 390 x 844
  Ada's bar: row, 64 high
    Back: button "Back"
    With Ben: title "Ben", rest
  Ada's list: rest, scrolls
    Question: 270 wide, right
      Ada said: text "Are we still on for tonight?"
    Answer: 270 wide
      Ben said: text "Sure! When are you here?"
    New: 270 wide, right
      Ada says: text "I'm on my way"
  Write: row
    Draft: field "Write a message", rest
    Send: button "Send"
  No connection: 320 wide, over Ada, middle
    Sorry: title "No connection"
    Waits: text "Your message waits here."
    Again: button "Try again"
Server: row, 630 wide
  Door: service, 190 wide, 96 high
  Database: database, 190 wide, 96 high
  Loudspeaker: service, 190 wide, 96 high
Ben: screen, 390 x 844
  Ben's bar: row, 64 high
    Ben back: button "Back"
    With Ada: title "Ada", rest
  Ben's list: rest, scrolls
    Asked: 270 wide
      Ada asked: text "Are we still on for tonight?"
    Answered: 270 wide, right
      Ben answered: text "Sure! When are you here?"
    Arrived: 270 wide
      Ben reads: text "I'm on my way"
  Ben writes: row
    Ben's draft: field "Write a message", rest
    Ben sends: button "Send"
Send -> Door: sends
Door -> Database: writes it down
Database -> Loudspeaker: then
Loudspeaker -> Ben's list: tells
`;
const STEPS = `step 1: "Ada and Ben have the same chat open, each on their own phone.", look at everything
step 2: "Ada writes something and presses Send.", look at Ada.Write
step 3: "On her own phone it's there at once. Nobody else knows of it yet.", show New, look at Ada
step 4: "It goes to the server. At the door somebody asks: is it really Ada, and is she in this chat?", show Door, look at Door
step 5: "And without a connection? Then it waits on her phone, and she can try again.", show No connection
step 6: "The server writes it down first. Only then anybody else hears of it.", show Database
step 7: "Now it tells every phone that has this chat open.", show Loudspeaker, Loudspeaker -> Ben's list
step 8: "And there it is, on Ben's phone.", show Arrived, look at Ben
step 9: "That was the whole way: two phones and a server, on one board.", look at everything
`;

/** The board with its steps, just as an agent would have written them there. */
function walk(): Start {
  const { tree } = readText(TEXT);
  let count = 0;
  const sizeOf: Lies["sizeOf"] = () => ({ wide: 390, high: 844 });
  const { beside } = tellBoard(
    { tree, places: new Map(), notes: [], sizeOf },
    STEPS,
    () => `step ${(count += 1)}`,
  );
  const places = { Ada: [0, 0], Server: [500, 640], Ben: [1250, 0] } as const;
  return { n: 0, text: TEXT, beside: { places, notes: beside.notes ?? [] } };
}
export const WALK = walk();
