import {
  button,
  column,
  drawing,
  field,
  link,
  picture,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  "Your chats": screen.row.wide(1280).high(800)({
    Sidebar: column.wide(280)({
      Brand: row({
        Logo: picture.wide(32).high(32),
        quickdraw: title("quickdraw").rest,
      }),
      Places: column.rest.scrolls({
        Home: link("Home"),
        Chats: link("Chats").on,
        Recent: text("Recent"),
        "Recent chat": link.many,
        Game: link("Game"),
        "High Scores": link("High Scores"),
      }),
      User: button.row.to(
        "User menu",
        "opens",
      )({
        Face: picture.wide(36).high(36),
        Who: column.rest({
          "My name": text,
          "My email": text,
        }),
      }),
      "User menu": column.wide(200).over("Places").at("bottom left")({
        Profile: link("Profile"),
        Account: link("Account"),
        "Sign Out": button("Sign Out").to("User menu", "closes"),
      }),
    }),
    Page: column.rest({
      Bar: row.high(64)({
        "Page name": text("Your chats").rest,
        GitHub: link("GitHub"),
      }),
      Main: column.rest.scrolls({
        Head: row.wide(800).at("top middle")({
          Heading: title("Your Chats").rest,
          "New Chat": button("New Chat").to("Your chats.Name the chat", "opens"),
        }),
        List: column
          .wide(800)
          .at("top middle")
          .states({
            filled: {
              Chat: column.many.high(72)({
                "Chat title": text,
                About: text,
              }),
            },
            empty: {
              "Nothing yet": text("You don't have any chats yet.").at("top middle"),
              "First one": button("Create Your First Chat").at("top middle"),
            },
          }),
        Toast: row.over("Page.Main").at("bottom middle")({
          "What happened": text.rest,
          Close: button("✕"),
        }),
      }),
    }),
    "Name the chat": column.wide(444).over("Your chats").at("middle")({
      Question: title("Create New Chat"),
      "Chat Title": field("Chat Title"),
      Buttons: row.at("right")({
        Cancel: button("Cancel").to("Your chats.Name the chat", "closes"),
        Create: button("Create").to("Your chats.Name the chat", "closes"),
      }),
    }),
  }),

  "Your chats phone": screen.wide(390).high(844)({
    Bar: row.high(64)({
      Menu: button("☰").to("Your chats phone.Sidebar", "opens"),
      "Page name": text("Your chats").rest,
      GitHub: link("GitHub"),
    }),
    Main: same("Your chats.Main").rest,
    Sidebar: same("Your chats.Sidebar").over("Your chats phone").at("left"),
    "Name the chat": same("Your chats.Name the chat")
      .wide(358)
      .over("Your chats phone")
      .at("middle"),
  }),
});
