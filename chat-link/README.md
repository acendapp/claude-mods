# chat-link

Send a message from one Claude Code chat to another chat on the same machine by a short name, and see a notice when a message arrives.

## What it does

- `/link-name <name>` saves this chat's session id under a name (for example `leads`, `emails`, `manager`). `/link-name` alone shows this chat's names and its session id.
- `/link-send <name-or-id> <message>` sends the message to that chat. The message carries a return address (the sender's name and session id), so the other chat can answer.
- `/link-list` lists the names saved on this machine.
- When a message from another chat or agent reaches this chat, a toast and a status line show its first line. The message itself is passed on untouched: the engine queues it and this chat's Claude reads it on its own turn.

## Using it with three chats

1. Open three chats with the mod loaded. In each, run one of `/link-name leads`, `/link-name emails`, `/link-name manager`.
2. In the manager chat: `/link-send leads Find ten leads and send the list to emails with /link-send.`
3. The leads chat shows the notice, and its Claude reads the message as a message from another session and acts on it.

## Limits

- Claude Code already lets a chat's model message another running session with its built-in SendMessage tool. This mod adds a command a person can type, names that are easy to say, a return address, and an on-screen notice. It does not add the ability itself.
- Nothing manages the chats for you: one chat "manages" the others only in the sense that you, or its Claude, send them messages.
- A chat that is closed is not delivered to; the command says so. A saved name is not removed when its chat closes, and a new chat takes it over by running `/link-name` again.
- Delivered means queued at the other chat, not read. The other chat's Claude may hold a message for its person before acting.
- Names are kept in the mod's own store on this machine. They do not travel to another computer.

## Tests

`claude plugin test <this folder>`

## Install

In Claude Code, in a terminal:

```
/plugin install chat-link --marketplace acendapp/claude-mods
```
