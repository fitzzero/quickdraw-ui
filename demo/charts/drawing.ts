import {
  button,
  column,
  drawing,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Charts: screen.wide(1200).high(760)({
    Head: row({
      Back: button("Back").to("Charts"),
      Which: title("Messages of a day").example,
      Says: text("By what is in them").example.rest,
      Week: button("7 days").to("Charts"),
      Day: button("24 hours").to("Charts"),
      Front: button("Front").to("Charts"),
    }),
    Body: row.rest({
      Middle: column.rest({
        History: picture.rest,
        Words: row({
          Lane: button("Photos").example.many.placed,
          Mark: text("18:00").example.many.placed,
        }),
      }),
      Reads: column.wide(300)({
        When: title("13:10").example,
        "How much": text("41 messages an hour").example,
        Share: picture.high(6).onlyIn("a whole"),
        Parts: column.rest.scrolls({
          Part: row.many({
            Sign: picture.wide(4).high(28).at("left middle"),
            About: column.rest({ Name: text("Photos").example, Meter: picture.high(4) }),
            Value: text("12").example.wide(48).at("right middle"),
          }),
        }),
        Ring: picture.high(210).onlyIn("a whole"),
      }),
    }),
  }),
  "Charts phone": screen.wide(390).high(844)({
    "Head phone": row({
      "Back phone": button("Back").to("Charts phone"),
      "Which phone": title("Messages of a day").example.rest,
      "Front phone": button("Depth").to("Charts phone"),
    }),
    "When phone": row({
      "At phone": title("13:10").example.rest,
      "Much phone": text("41 messages an hour").example,
    }),
    "History phone": picture.rest,
    "Words phone": row({
      "Lane phone": button("Photos").example.many.placed,
      "Mark phone": text("18:00").example.many.placed,
    }),
    "Range phone": row({
      "Week phone": button("7 days").rest.to("Charts phone"),
      "Day phone": button("24 hours").rest.to("Charts phone"),
    }),
    "Tiles phone": row.high(120)({
      "Tile phone": column.many.rest({
        "Tile name": text("Photos").example,
        "Tile line": picture.rest,
      }),
    }),
  }),
});
