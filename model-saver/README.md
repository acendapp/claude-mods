# model-saver

Sends the requests of a short, simple prompt to a cheaper model, and leaves every other prompt on the model you chose.

## What it does

- When a turn starts, the prompt is judged by a plain text rule: easy means at most 200 characters, one line, no code block, and none of a list of words that mark hard work (refactor, debug, design, fix, write, test, plan and so on).
- For an easy prompt, every model request of that turn is sent to the cheap model (`haiku` unless you set another). A hard prompt is not touched. Subagents are not touched.
- The status line under the prompt says what happened each turn: `model-saver: answered by <model id> instead of <your model> (short, simple prompt)` or `model-saver: kept <your model> (<why>)`. The model id is the one the API reported for the response.
- `/model-saver off` stops it for the session, `/model-saver on` brings it back, `/model-saver` shows the state.

## Options

- `cheapModel` (default `haiku`): an alias or a full model id.
- `maxChars` (default 200): a longer prompt always stays on your model.
- `maxMessages` (default 0, no limit): past this many messages in the conversation, nothing is rerouted.

## Limits

- The rule is text matching, not understanding. A short prompt can be hard ("is this safe?") and will still go to the cheap model. Turn it off, or add a word such as "think", when the answer matters.
- A rule was chosen over asking a model to grade each prompt because grading adds a model request, and a wait, to every turn.
- Saving money is not guaranteed. A request to a different model cannot reuse the prompt cache of the model you were on, so in a long conversation the cheap model reads the whole conversation at its full input price, and that can cost more than a cached request to the expensive model. `maxMessages` exists for this. Check `/usage` before claiming a figure.
- On models that check it, switching model can drop the earlier thinking from the conversation.
- The choice lasts one turn. `/model` and the session's own model are never changed.
- If your organization or session blocks the cheap model, the request fails as any request to a blocked model would.

## Tests

`claude plugin test <this folder>`

## Install

In Claude Code, in a terminal:

```
/plugin install model-saver --marketplace acendapp/claude-mods
```
