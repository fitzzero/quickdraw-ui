// With `?walk`, one walks through this one: where a message goes.
import type { NoteStep, Start } from "@fitzzero/quickdraw-ui/board";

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
const STEPS: readonly (Omit<NoteStep, "n"> & { readonly says: string })[] = [
  { says: "Ada and Ben have the same chat open, each on their own phone.", looks: [""] },
  { says: "Ada writes something and presses Send.", looks: ["Ada.Write"] },
  {
    says: "On her own phone it's there at once. Nobody else knows of it yet.",
    ...{ shows: ["Ada.Ada's list.New"], looks: ["Ada"] },
  },
  {
    says: "It goes to the server. At the door somebody asks: is it really Ada, and is she in this chat?",
    ...{ shows: ["Server.Door"], looks: ["Server.Door"] },
  },
  {
    says: "And without a connection? Then it waits on her phone, and she can try again.",
    shows: ["Ada.No connection"],
  },
  {
    says: "The server writes it down first. Only then anybody else hears of it.",
    shows: ["Server.Database"],
  },
  {
    says: "Now it tells every phone that has this chat open.",
    shows: ["Server.Loudspeaker", "Server.Loudspeaker -> Ben.Ben's list"],
  },
  { says: "And there it is, on Ben's phone.", shows: ["Ben.Ben's list.Arrived"], looks: ["Ben"] },
  { says: "That was the whole way: two phones and a server, on one board.", looks: [""] },
];
export const WALK: Start = {
  ...{ n: 0, text: TEXT },
  beside: {
    places: { Ada: [0, 0], Server: [500, 640], Ben: [1250, 0] },
    notes: STEPS.map(({ says, ...step }, k) => ({
      ...{ id: `step ${k + 1}`, says },
      step: { n: k + 1, ...step },
    })),
  },
};
