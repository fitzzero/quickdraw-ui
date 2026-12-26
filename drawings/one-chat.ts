import {
  box,
  button,
  column,
  drawing,
  field,
  link,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  "Chats page": screen.row.wide(1280).high(800)({
    Sidebar: column.wide(280)({
      Home: link("Home"),
      Chats: link("Chats"),
      User: button,
    }),
    Main: column.rest({
      Head: row({
        "Your chats": title("Your chats").rest,
        "New chat": button("New chat").to("Chat page", "goes there"),
      }),
      List: column.rest.scrolls.states({
        filled: {
          "Chat row": box.many.high(72).to("Chat page", "goes there"),
        },
        loading: {
          "Gray row": box.many.high(72),
        },
        empty: {
          Hint: text("You don't have any chats yet."),
        },
      }),
    }),
  }),

  "Chat page": screen.row.wide(1280).high(800)({
    Sidebar: same("Chats page.Sidebar"),
    Main: column.rest({
      Bar: row.high(64)({
        Path: link.rest,
        GitHub: link("GitHub"),
      }),
      Messages: column.rest.scrolls({
        "Load older": button("Load older"),
        Message: column.many.wide(480)({
          Name: text,
          Body: text,
        }),
        "My message": column.many.wide(480).at("right")({
          Body: text,
        }),
        "Not sent": column.wide(480).at("right").onlyIn("refused")({
          Reason: text,
          Retry: button("Retry"),
        }),
        Hint: text("No messages yet. Start the conversation!").at("middle").onlyIn("empty"),
      }),
      Composer: row({
        Draft: field("Type a message...").rest,
        Send: button.wide(64),
      }),
    }),
    Details: column.wide(300)({
      Title: title,
      Rename: button.onlyIn("moderator").to("Title", "turns it into a field"),
      Invite: field("Enter username").onlyIn("moderator"),
      Members: column.rest.scrolls({
        Member: row.many.high(40)({
          Name: text.rest,
          Role: text,
          Remove: button.onlyIn("moderator").to("Confirm", "opens"),
        }),
      }),
      "Delete chat": button("Delete chat").onlyIn("admin").to("Confirm", "opens"),
    }),
    Confirm: column.wide(444).over("Chat page").at("middle")({
      Question: title,
      Buttons: row.at("right")({
        Cancel: button("Cancel").to("Confirm", "closes"),
        Delete: button("Delete").to("Chats page", "goes there"),
      }),
    }),
    Note: text("Connection lost").over("Chat page").at("bottom").onlyIn("offline"),
  }),

  "Chat phone": screen.wide(390).high(844)({
    Bar: row.high(64)({
      Menu: button.to("Drawer", "opens"),
      Path: link.rest,
      Info: button.to("Side", "opens"),
    }),
    Messages: same("Chat page.Messages").rest,
    Composer: same("Chat page.Composer"),
    Drawer: same("Chats page.Sidebar").over("Chat phone").at("left"),
    Side: same("Chat page.Details").over("Chat phone").at("right"),
  }),
});
