import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { inputsOf } from "#bones/index";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import Chats from "../../demo/chats/drawing";
import Dinner from "../../demo/dinner/drawing";
import Join from "../../demo/join/drawing";
import Members from "../../demo/members/drawing";
import Menus from "../../demo/menus/drawing";
import PartDialog from "../../demo/parts/dialog/drawing";
import PartSettings from "../../demo/parts/settings/drawing";
import Scores from "../../demo/scores/drawing";
import Talk from "../../demo/talk/drawing";
import Things from "../../demo/things/drawing";
import Settings from "../../drawings/settings";

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}

it("formats labels, kinds and mistakes as in the brief", () => {
  const tree = read(`Profile: screen
  Email label: text "E-mail address", for Email
  Email: field "you@example.com", takes email
  Email mistake: text "That's no address.", for Email, only in wrong
  Size label: text "Shirt size", for Size
  Size: choice "Choose a size"
  Papers label: text "Papers", for Papers
  Papers: field "Add files", takes files
  Hidden: field "Not active", disabled
`);
  expect(inputsOf(tree, "Profile")).toBe(
    "E-mail address: email, can be wrong · Shirt size: one out of a list · Papers: files",
  );
  expect(inputsOf(tree, "Nowhere")).toBe("");
});

it("handles every input kind, multi-line fields, switch labels and choices", () => {
  const tree = read(`Form: screen
  Plain: field "Short"
  Lines: field "Bio", 4 lines
  Grow: field "Note", up to 5 lines
  Tall: field "Story", 120 high
  Rest: field "Full", rest
  Row: row
    Inline: field "One line", rest
  Photo: field "Photo", takes picture, 120 high
  Closed: choice "Small", "Medium", "Large"
  Open: choice "A", "B", row
  Many: choice "X", "Y", row, several
  Find label: text "Member", for Find
  Find: choice "Search", takes search
  Tags label: text "Tags", for Tags
  Tags: choice "Add tags", takes search, several
  Alerts label: text "Alerts", for Alerts
  Alerts: switch "By email"
  Same label: text "Sound", for Sound
  Sound: switch "Sound"
  Agree: tick "I agree"
  Loud label: text "Loudness", for Loud
  Loud: slider
  Slider 2: slider
`);
  expect(inputsOf(tree, "Form")).toBe(
    [
      "Short: words",
      "Bio: words, 4 lines",
      "Note: words, up to 5 lines",
      "Story: words, many lines",
      "Full: words, many lines",
      "One line: words",
      "Photo: picture",
      "Closed: one out of a list",
      "Open: one of a few",
      "Many: several of a few",
      "Member: one out of a list, with search",
      "Tags: several out of a list, with search",
      "Alerts By email: switch",
      "Sound: switch",
      "I agree: tick",
      "Loudness: slider",
      "Slider 2: slider",
    ].join(" · "),
  );
});

it("tracks shared parts, outer mistakes, .as(...) states, and unreachable near menus", () => {
  const tree = read(`Usual: screen
  Form: same as Form
  Post: same as Mail
  Post mistake: text "No post gets there", for Post, only in wrong
  Side: same as Side
Wrong: screen
  Form: same as Form, as wrong
Shut: screen
  Side: same as Side, as signed out
Form
  Email label: text "E-mail", for Email
  Email: field, takes email
  Email mistake: text "That's no address", for Email, only in wrong
  Wrap
    Note: field "Notes"
    Note mistake: text "Too long", for Note, only in wrong
Mail: field, takes email
Side
  Me: button, only in signed in
  Menu: over Side, below Me
    Quick: field "Quick search"
  Out: text "Signed out", only in signed out
`);
  expect(inputsOf(tree, "Usual")).toBe(
    "E-mail: email, can be wrong · Notes: words, can be wrong · Post: email, can be wrong · Quick search: words",
  );
  expect(inputsOf(tree, "Wrong")).toBe("E-mail: email · Notes: words");
  expect(inputsOf(tree, "Shut")).toBe("");
  expect(inputsOf(tree, "Mail")).toBe("Mail: email");
});

it("finds a label and mistake on a repeated field that shares its part's name", () => {
  const tree = read(`Join: screen
  Mail label: text "E-mail", for Mail
  Mail: same as Mail
  Mail mistake: text "That's no address", for Mail, only in wrong
Mail: field, takes email
`);
  expect(inputsOf(tree, "Join")).toBe("E-mail: email, can be wrong");
  expect(inputsOf(tree, "Mail")).toBe("Mail: email");
});

it("keeps a queried over/near root while still dropping unreachable nested menus", () => {
  const tree = read(`Page: screen
  Trigger: button "Open"
  Menu: same as Panel, over Page, below Trigger, as closed
Panel
  Find: field "Find"
  Hidden: button "Hidden", only in open
  Sub: over Panel, below Hidden
    Deep: field "Deep"
  Closed: text "Closed", only in closed
`);
  expect(inputsOf(tree, "Page.Menu")).toBe("Find: words");
});

it("matches longOf precedence when reused fields override lines with high or rest", () => {
  const tree = read(`Form: screen
  Short: same as Long, 48 high
  Edge: same as Long, 64 high
  Tall: same as Grow, 90 high
  Fill: same as Long, rest
  Row: row
    Inline: same as Long, rest
    Inline grow: same as Grow, rest
  Float: same as Grow, rest, over Form
Long: field "Long", 6 lines
Grow: field "Grow", up to 5 lines
`);
  expect(inputsOf(tree, "Form")).toBe(
    [
      "Long: words",
      "Long: words",
      "Grow: words, many lines",
      "Long: words, many lines",
      "Long: words, 6 lines",
      "Grow: words, up to 5 lines",
      "Grow: words, up to 5 lines",
    ].join(" · "),
  );
});

it("summarizes every screen of the starter drawing in src/board/app.txt", () => {
  const app = read(readFileSync("src/board/app.txt", "utf8"));
  const summary = Object.fromEntries(
    app.boxes
      .filter(({ kind }) => kind === "screen")
      .map(({ name }) => [name, inputsOf(app, name)])
      .filter(([, text]) => text !== ""),
  );
  expect(summary).toEqual({
    "Your chats": "Chat Title: words",
    "Your chats phone": "Chat Title: words",
    "One chat": "Type a message...: words · Chat Title: words · Enter username: words",
    "One chat phone": "Type a message...: words · Chat Title: words · Enter username: words",
    Profile: "Display name: words",
    "Profile phone": "Display name: words",
    Account: "Notifications: switch · Dark Mode: switch",
    "Account phone": "Notifications: switch · Dark Mode: switch",
    Game: "Pick a snake name…: words · Party code (like K7QD): words · Type a message...: words",
    "Game phone":
      "Pick a snake name…: words · Party code (like K7QD): words · Type a message...: words",
    Discord: "Pick a snake name…: words · Party code (like K7QD): words · Type a message...: words",
    "Discord phone":
      "Pick a snake name…: words · Party code (like K7QD): words · Type a message...: words",
    "One service": "New value: words · Admin: switch · Field: words",
    "One service phone": "New value: words · Admin: switch · Field: words",
  });
  expect(inputsOf(app, "Landing")).toBe("");
  expect(inputsOf(app, "Sign in")).toBe("");
});

it("summarizes the demo forms and settings drawings accurately", () => {
  expect(inputsOf(Dinner, "Dinner")).toBe("Something else?: words");
  expect(inputsOf(Join, "Join")).toBe(
    [
      "Your name: name, can be wrong",
      "E-mail address: email, can be wrong",
      "Password: new password, can be wrong",
      "Street and number: street",
      "Postcode: postcode",
      "City: city",
      "Phone of Ben: phone, can be wrong",
      "Tell me when a storm comes: switch",
    ].join(" · "),
  );
  expect(inputsOf(Join, "Sign in")).toBe(
    "E-mail address: email · Password: password, can be wrong",
  );
  expect(inputsOf(Chats, "Chats")).toBe(
    "Write a message: words, up to 5 lines · Chat title: words",
  );
  expect(inputsOf(Talk, "Talk")).toBe("Write a message: words, up to 5 lines");
  expect(inputsOf(Members, "Members")).toBe(
    "Chat title: words · Name: words · Write a message: words, up to 5 lines",
  );
  expect(inputsOf(Menus, "Plans")).toBe("Another name: words · What for?: words");
  expect(inputsOf(Menus, "Plans.New plan")).toBe("What for?: words");
  expect(inputsOf(Menus, "New plan")).toBe("What for?: words");
  expect(inputsOf(Menus, "Plans.Plan menu")).toBe("Another name: words");
  expect(inputsOf(Menus, "Plans.Order")).toBe("");
  expect(inputsOf(Things, "Repairs")).toBe("Only urgent ones: switch · A toaster, a bike: words");
  expect(inputsOf(Scores, "High scores")).toBe("Others play, too: switch");
  expect(inputsOf(PartDialog, "Lists")).toBe("What is it called?: words, can be wrong");
  expect(inputsOf(PartSettings, "Settings")).toBe(
    "A sound for each one: switch · Quiet at night: switch",
  );
  expect(inputsOf(Settings, "Settings")).toBe(
    [
      "Mute: switch",
      "Louder at night: switch",
      "A few words about you: words, 2 lines",
      "Shirt size: one out of a list",
      "Fit: one of a few",
      "Extras: several of a few",
      "Packed: tick",
      "Terms: tick",
    ].join(" · "),
  );
  expect(inputsOf(Settings, "Away")).toBe(
    "From: date · To: date, can be wrong · When does your day end?: time · Your color in the calendar: color · Your birthday: birthday",
  );
  expect(inputsOf(Settings, "Boat")).toBe("Photo: picture, can be wrong · Papers: files");
  expect(inputsOf(Settings, "Evening")).toBe("Loudness: slider, can be wrong · Bright: slider");
  expect(inputsOf(Settings, "Invite")).toBe(
    "Who comes along?: one out of a list, with search, can be wrong · Guests: several out of a list, with search",
  );
});
