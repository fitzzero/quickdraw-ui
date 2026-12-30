import {
  button,
  column,
  drawing,
  row,
  screen,
  table,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Moorings: screen.wide(1180).high(760)({
    Head: row({
      Title: title("Moorings").rest,
      Count: text("1,000 boats").example,
      "To nights": button("Night watch").to("Nights"),
    }),
    Boats: table.rest.scrolls({
      Heads: row({
        "By boat": button("Boat").rest,
        "By home": button("Home port"),
        "By berth": button("Berth"),
        "By length": button("Length"),
        "By day": button("Here since"),
        "Paid head": text("Paid").wide(56),
      }),
      Boat: row.many.high(48)({
        Name: text("Nordlys").example,
        Home: text("Tromsø").example,
        Berth: text("C 14").example,
        Length: text("12.4 m").example,
        Day: text("3 May").example,
        Paid: text("Yes").onlyIn("paid"),
        Ask: button("Ask").onlyIn("due"),
      }),
    }),
    None: text("No boat is in the harbour.").onlyIn("empty"),
    Chosen: column.onlyIn("chosen")({
      "Chosen name": title("Nordlys").example,
      "Chosen says": text("From Tromsø, at C 14 since 3 May.").example,
    }),
  }),
  Nights: screen.wide(1180).high(760)({
    "Nights head": row({
      "Nights title": title("Night watch").rest,
      "One more": button("One more night"),
      Back: button("Moorings").to("Moorings"),
    }),
    Watches: table.rest.scrolls({
      Days: row({
        Who: text("Who"),
        Night: text("Mon 4").example.many,
        "All head": text("All nights"),
      }),
      Watch: row.many({
        "Who watches": text("Ada").example,
        When: text("22 to 2").example.many,
        "All nights": text("4").example,
      }),
    }),
  }),
});
