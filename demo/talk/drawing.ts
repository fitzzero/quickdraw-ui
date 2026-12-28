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
  Talk: screen.wide(390).high(844)({
    Head: row.high(56)({
      Topic: title("Harbour picnic").example.rest,
    }),
    Messages: column.rest.scrollsFromTheEnd({
      Older: button("Older messages").onlyIn("more").at("top middle"),
      Message: column.many.states({
        theirs: {
          Bubble: column.at("left")({
            Who: text("Ada").example,
            Says: text("Who brings the lemonade?").example,
          }),
        },
        mine: {
          Own: text("I do.").example.at("right"),
          Sent: text("Sent").at("right"),
        },
      }),
      Coming: column.many({
        Own: text("I bring the lamps.").example.at("right"),
        Sending: text("Sending…").at("right"),
      }),
      Hint: text("Say hello.").at("middle").onlyIn("empty"),
    }),
    Write: row({
      Draft: field("Write a message").rest.linesUpTo(5),
      Send: button("Send").at("bottom"),
    }),
  }),
});
