# dashboard

A pane beside the chat with two lists: your to-do list, and the messages you still need to answer. Both are read from plain markdown files in the folder the session runs in.

## What it does

- `/dash` opens the pane. `/dash close` closes it. It also opens when a session starts, where the window is wide enough for a side pane (turn that off with the `openAtStart` option).
- To-do: every checklist line (`- [ ] task`, `- [x] done`) of `TODO.md`. Press an item to tick or untick it; the file itself is changed.
- Messages to answer: every line or bullet of `INBOX.md`. Headings and blank lines are skipped, and a ticked item (`- [x]`) counts as answered and is left out.
- The pane reads the files again when you press Refresh (or `r` while the pane has the keyboard), after you tick an item, and each time Claude finishes a turn.

## Options

- `todoFile` (default `TODO.md`) and `inboxFile` (default `INBOX.md`): paths relative to the session's folder.
- `openAtStart` (default on).

## Limits

- The messages are whatever is written in the inbox file, by you or by Claude. This mod does not read email, Slack or any other service. To fill it from a real inbox, ask Claude to write the messages into the file using whatever connector it has.
- The command is `/dash` because `/dashboard` is a name Claude Code keeps for itself.
- A change you make to a file in an editor shows after Refresh or the next turn, not at once.
- It adds a pane; it does not change colors or the rest of the interface.
- Each list draws its first 40 entries and says how many more there are.

## Tests

`claude plugin test <this folder>`

## Install

In Claude Code, in a terminal:

```
/plugin install dashboard --marketplace acendapp/claude-mods
```
