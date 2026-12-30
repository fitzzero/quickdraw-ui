import {
  button,
  column,
  drawing,
  field,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Join: screen.scrolls.wide(390).high(844)({
    Column: column.wide(480).at("top middle")({
      Heading: title("A berth for your boat"),
      "Name label": text("Your name").for("Name"),
      Name: field("Ada Byron").takes("name"),
      "Name mistake": text("We need a name to call.").for("Name").onlyIn("wrong"),
      "Email label": text("E-mail address").for("Email"),
      Email: field("you@example.com").takes("email"),
      "Email mistake": text("That's no address.").for("Email").onlyIn("wrong"),
      "Password label": text("Password").for("Password"),
      Row: row({
        Password: field.takes("new password").rest,
        Show: button("Show"),
      }),
      "Password hint": text("At least 8 letters or signs.").for("Password"),
      "Password mistake": text("That's too short.").for("Password").onlyIn("wrong"),
      "Street label": text("Street and number").for("Street"),
      Street: field.takes("street"),
      "Row 2": row({
        Column: column.wide(140)({
          "Postcode label": text("Postcode").for("Postcode"),
          Postcode: field.takes("postcode"),
        }),
        "Column 2": column.rest({
          "City label": text("City").for("City"),
          City: field.takes("city"),
        }),
      }),
      Crew: title("Who comes along"),
      Sailor: column.many({
        "Phone label": text("Phone of Ben").example.for("Phone"),
        Row: row({
          Phone: field.takes("phone").rest,
          Remove: button("Remove"),
        }),
        "Phone mistake": text("Only numbers, please.").for("Phone").onlyIn("wrong"),
      }),
      "One more": button("One more"),
      "Row 3": row({
        "Storms label": text("Tell me when a storm comes").for("Storms").rest,
        Storms: toggle,
      }),
      Send: button("Join"),
    }),
  }),

  "Sign in": screen.wide(390).high(844)({
    Column: column.wide(320).at("middle")({
      Welcome: title("Welcome back"),
      "Address label": text("E-mail address").for("Address"),
      Address: field.takes("email"),
      "Secret label": text("Password").for("Secret"),
      Secret: field.takes("password"),
      "Secret mistake": text("They don't go together.").for("Secret").onlyIn("wrong"),
      Go: button("Sign in"),
    }),
  }),
});
