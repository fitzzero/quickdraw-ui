import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Order: screen.scrolls.wide(390).high(844)({
    Heading: title("Your berth"),
    Summary: text("Two nights at the north pier, $48."),
    More: button("How the price is made").at("left").to("Breakdown", "unfolds"),
    Breakdown: column.onlyIn("open")({
      Nights: row({
        "What it is": text("Two nights").rest,
        Amount: text("$42"),
      }),
      Harbour: row({
        "Harbour fee": text("Harbour fee").rest,
        Fee: text("$6"),
      }),
    }),
    Book: button("Book this berth"),
  }),
});
