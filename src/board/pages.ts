// For tests only: the pages that the robot in robot.ts draws.
import { readText } from "#bones/text";
import type { Box } from "#bones/tree";

const read = (text: string): readonly Box[] => {
  const { tree, wrong } = readText(text);
  if (wrong.length > 0) {
    throw new Error(wrong.map(({ line, what }) => `line ${line}: ${what}`).join(", "));
  }
  return tree.boxes;
};

/** The six pages of the glance test, without their states and what lies on top. */
export const PAGES = read(`
Lair: screen, 390 x 844
  Bar: 64 high, row
    "Menu": button
    "My hoard": title, rest
  Hoard: rest, scrolls
    Gold: 120 high
    Ruby: 120 high
Landing: screen, 1280 x 800
  Bar: 64 high, row
    Path: link, rest
    "GitHub": link
  Page: rest, scrolls
    Hero: 608 high
      Logo: picture, 104 x 104, middle
      Name: title, middle
      Tagline: text, 560 wide, middle
      Buttons: row, middle
        "Play the demo": button
        "View on GitHub": link
      Chips: row, middle
        Chip: text, many
    Promise: title "Everything wired, nothing hidden"
    Features: row
      Feature: button, 300 wide, many
        Icon: picture, 28 x 28
        Title: title
        Story: text
        "View the code": text
    Terminal: 900 wide, scrolls, middle
      Command: text, many
    Links: row, middle
      "Fork it": link
      "npm": link
Chats page: screen, 1280 x 800, row
  Sidebar: 280 wide
    "Home": link
    "Chats": link
    User: button
  Main: rest
    Head: row
      "Your chats": title, rest
      "New chat": button
    List: rest, scrolls
      Chat row: 72 high, many
Game: screen, 1280 x 800, row
  Sidebar: 280 wide
    "Home": link
    "Chats": link
    "Game": link
    "Scores": link
    User: button
  Main: rest
    Bar: 64 high, row
      Path: link, rest
      "GitHub": link
    World: rest
Admin page: screen, 1280 x 800, row
  Sidebar: 280 wide
    "Admin": title
    Links: rest
      "Users": link
      "Chats": link
      "Documents": link
    "Back to App": link
  Main: rest
    Head: 56 high, row
      Title: title
      Count: text, rest
      "Add New": button
    Columns: 36 high, row
      "ID": text
      "Created At": button
      "Email": button
      "Name": button
      "Is Guest": text
    Entries: rest, scrolls
      Entry: 34 high, row, many
    Foot: 40 high, row, right
      Rows per page: button
      Which rows: text
      Back: button
      Next: button
  Details: 300 wide
    Top: row
      "Details": title, rest
      Close: button
    Fields: rest, scrolls
      Field: many
        Label: text
        Value: text
    Access
      "Service Access": title
      Service: switch, many
      All: row
        "Grant All": button, rest
        "Revoke All": button, rest
    "Edit": button
    "Delete": button
Quay: screen, 1280 x 800
  Masthead: 56 high, row
    "Brask yard": title, rest
    Tide: text
    Bell: button
    "Come aboard": button
  Planking: row, rest
    Gangway: 220 wide, scrolls
      "Berths": link
      "Timber": link
      "Crew": link
      "Toll": link
      "Locks": link
      Pennant: 28 high, many
    Moorings: rest, scrolls
      Barge: 96 high, row, many
        Hull: picture, 72 x 72
        Keel: title, rest
        Berthed: text
        Overdue: text "Past its day"
    Manifest: 320 wide
      Cargo: title
      Weight: text
      Remark: field "Write a remark"
      "Seal it": button
`);

/** Pages with free room: bars at the end of it, something in its middle, and more above and below those. */
export const ROOMY = read(`
Chat: screen, 390 x 844
  Head: row
    "Back": link
    "Grandma": title, rest
  Write: row, bottom
    "Message": field, rest
    "Send": button
Player: screen, 390 x 844
  Song: title "Rain on the roof"
  "Play": button, 120 x 120, middle
  Tabs: 56 high, row, bottom
    "Songs": link
    "Lists": link
    "Me": link
Timer: screen, 390 x 844
  Top: title "Egg timer"
  Time: 200 x 80, middle
  "Start": button, 200 x 44, middle
  Foot: 40 high, bottom
Map: screen, 390 x 844
  Search: field "Where to?"
  Hint: 32 high, bottom
  Bar: 64 high, row, bottom
    "Near me": button
    "Bus": button
Sign in: screen, 390 x 844
  "Mail": field, 280 wide, middle
  "Password": field, 280 wide, middle
  "Go in": button, 280 x 44, middle
  Help: 44 high, bottom
Empty: screen, 390 x 844
  Bar: 56 high, bottom
Shop: screen, 1280 x 800
  Bar: row, 64 high
    Logo: picture, 120 x 40
    "Search": field, 400 wide, middle
    "Cart": button, 96 wide, right
  Goods: rest
Post: screen, 1280 x 800, row
  Side: 280 wide
    "Write": button
    "Inbox": link
    "Sent": link
    Me: 56 high, bottom
  List: 400 wide
    First: 72 high
    Second: 72 high
    "More": button, bottom
  Page: rest
    Nothing: 240 x 80, middle
`);
