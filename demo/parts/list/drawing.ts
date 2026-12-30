import {
  button,
  column,
  drawing,
  link,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  People: screen.wide(390).high(844)({
    Heading: title("People"),
    List: column.rest.scrolls.states({
      filled: {
        Person: row.many({
          Face: picture.wide(44).high(44),
          Who: link.column.rest({
            Name: text("Ada Moss").example,
            About: text("Wrote an hour ago").example,
          }),
          Remove: button("Remove").at("right middle"),
        }),
      },
      loading: {
        Wait: text("One moment, please.").at("middle"),
      },
      empty: {
        Nobody: text("Nobody is here yet.").at("middle"),
        Invite: button("Invite somebody").at("middle"),
      },
      failed: {
        Sorry: text("They couldn't come.").at("middle"),
        Why: text("The server took too long.").example.at("middle"),
        Again: button("Try again").at("middle"),
      },
    }),
  }),
});
