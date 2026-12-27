// The pages of a small app that plans trips, row by row, as an agent writes them.
export const ROWS: readonly (readonly string[])[] = [
  [
    `Welcome: screen, 390 x 844
  Photo: picture, 360 high
  Words: rest
    Promise: title "Pack once, leave on time"
    More: text "Your trips, your lists, and whoever comes along."
  "Begin": button
  "I have been here before": link, middle`,
    `Sign in: screen, 390 x 844
  Head: 56 high, row
    "Back": link, left middle
  Card: rest
    "Good to see you": title
    "Mail": field
    "Password": field
    "Forgot it?": link
    "Stay signed in": switch
    "Sign in": button
  Other ways: row
    "Phone": button
    "Key": button`,
    `Forgot it: screen, 390 x 844
  Head: 56 high, row
    "Back": link, left middle
  Card: rest
    "A new password": title
    How: text "We send a link to your mail. It works for an hour."
    "Mail": field
    "Send link": button`,
  ],
  [
    `Trips: screen, 390 x 844
  Head: 64 high, row
    "Your trips": title, rest
    "New": button, middle
  Next: 210 high
    Photo: picture, 120 high
    "Lisbon in spring": title
    When: text "In 12 days, with Ben"
  Later: rest, scrolls
    Trip: row, many, 76 high
      Photo: picture, 76 wide
      Text: rest
        Place: title "A weekend by the sea"
        Days: text "3 days in June"
  Bar: 60 high, row
    "Trips": button
    "Lists": button
    "You": button`,
    `One trip: screen, 390 x 844
  Photo: picture, 180 high
  Head: row
    Names: rest
      "Lisbon in spring": title
      "4 April to 9 April": text
    "Edit": button, middle
  Who: 56 high, row
    Face: picture, 40 wide, many
    "Ask somebody": button, right middle
  Days: rest, scrolls
    Day: many, 92 high
      Date: title "Saturday"
      Plan: text "Old town, and the tram up the hill"
  "Pack for it": button`,
    `Who comes along: screen, 390 x 844
  Head: 64 high, row
    "Back": link, left middle
    "Who comes along": title, rest
  Find: 56 high, row
    "Name or mail": field, rest
    "Ask": button
  People: rest, scrolls
    Person: row, many, 64 high
      Face: picture, 40 wide
      Name: text "Ben", rest
      "Can change it": switch
  "Copy a link": button`,
  ],
  [
    `Pack: screen, 1280 x 800, row
  Side: 240 wide
    "Lisbon": title
    "Days": link
    "Pack": link
    "People": link
    "Money": link
    Weather: 150 high
      "In Lisbon": text
      "18 to 23 degrees": title
      "Rain on Monday": text
  Main: rest
    Head: 64 high, row
      "What comes along": title, rest
      "Find something": field, 220 wide
      "Add": button
    Lists: rest, row
      Clothes: rest
        "Clothes": title
        "Rain coat": switch
        "Two sweaters": switch
        "Five shirts": switch
        "Good shoes": switch
        "Something warm": switch
      Bath: rest
        "Bath": title
        "Toothbrush": switch
        "Sun cream": switch
        "Plasters": switch
        "Towel": switch
      Papers: rest
        "Papers": title
        "Passport": switch
        "Tickets": switch
        "Insurance": switch
        "Address of the flat": switch
    Foot: 72 high, row
      "6 of 11 are packed": text, rest
      "Ask Ben to bring": button
      "Done": button`,
    `Money: screen, 390 x 844
  Head: 64 high, row
    "Back": link, left middle
    "Money": title, rest
  Sum: 130 high
    "Ben owes you": text
    Amount: title "42.50"
    "Settle it": button
  Spent: rest, scrolls
    Item: row, many, 60 high
      What: text "Tram tickets", rest
      How much: title "12.40"
  "Add what you paid": button`,
  ],
];
