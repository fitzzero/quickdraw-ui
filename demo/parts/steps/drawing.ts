import {
  button,
  column,
  drawing,
  field,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Booking: screen.wide(390).high(844)({
    Where: text("Step 2 of 4").example,
    Step: column.rest.scrolls.states({
      boat: {
        "Which boat": title("Your boat"),
        "Boat label": text("Boat name").for("Boat"),
        Boat: field,
        "To nights": button("Next").at("left"),
      },
      nights: {
        "How long": title("How many nights"),
        "Nights label": text("Nights").for("Nights"),
        Nights: field.takes("number"),
        "Nights nav": row({
          "Back to boat": button("Back"),
          "To contact": button("Next"),
        }),
      },
      contact: {
        "Who books": title("Where to write"),
        "Email label": text("Email").for("Email"),
        Email: field.takes("email"),
        "Contact nav": row({
          "Back to nights": button("Back"),
          "To check": button("Next"),
        }),
      },
      check: {
        Review: title("Check your berth"),
        Summary: text("Nordlys, 2 nights, ada@example.com").example,
        "Check nav": row({
          "Back to contact": button("Back"),
          Book: button("Book it"),
        }),
      },
      done: {
        Booked: title("Berth booked"),
        Note: text("We sent a note to ada@example.com.").example,
        Again: button("Book again").at("left"),
      },
    }),
  }),
});
