import {
  button,
  column,
  drawing,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Settings: screen.scrolls.wide(390).high(844)({
    Heading: title("Settings"),
    Messages: column({
      "About them": title("Messages"),
      Sounds: toggle("A sound for each one"),
      Night: toggle("Quiet at night"),
      When: text("From ten in the evening until seven."),
    }),
    Account: column({
      "About me": title("Account"),
      Email: row({
        "What it is": text("Email").rest,
        Address: text("ada@example.com").example,
      }),
      Devices: row({
        Where: column.rest({
          "My devices": text("Signed in on two other devices").example,
          Last: text("The last one an hour ago").example,
        }),
        Out: button("Sign out there").at("right middle"),
      }),
    }),
    "No way back": column({
      Careful: title("Delete my account"),
      "What goes": text("All your lists go with it, and nobody can bring them back."),
      Delete: button("Delete it").at("left"),
    }),
  }),
});
