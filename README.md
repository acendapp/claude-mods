# Claude mods

Three free mods for Claude Code. A mod is a small add-on that changes how Claude works or looks.

| Mod | What it does | Command |
|---|---|---|
| [chat-link](chat-link) | Lets your Claude chats send messages to each other by name | `/link-name`, `/link-send`, `/link-list` |
| [model-saver](model-saver) | Sends short, simple prompts to a cheaper model and shows which model answered | `/model-saver on` |
| [dashboard](dashboard) | A pane beside the chat with your to-do list and the messages you need to answer | `/dash` |

## You need

Claude Code, updated to the latest version, run in a terminal. Mods are an early-access feature of Claude Code: if the install line is refused, your version or account does not have them yet.

## Install

Open Claude Code in a terminal and paste these one at a time:

```
/plugin install chat-link --marketplace acendapp/claude-mods
/plugin install model-saver --marketplace acendapp/claude-mods
/plugin install dashboard --marketplace acendapp/claude-mods
```

The first one asks `Add marketplace?` Answer `y`, then press Enter to pick the scope.

## Use

1. **chat-link.** In each chat, type `/link-name` and a name (for example `/link-name leads`). From another chat: `/link-send leads Find ten coffee shops in Philly`.
2. **model-saver.** It is on once installed. The status line says which model answered each prompt. `/model-saver off` stops it. It does not promise a saving: see its README for when a cheaper model can cost more.
3. **dashboard.** Type `/dash`. It reads two files in the folder you run Claude in: `TODO.md` (lines like `- [ ] Call the plumber`) and `INBOX.md` (one message per line).

Each mod's folder has its own README with the details and limits.

## License

MIT
