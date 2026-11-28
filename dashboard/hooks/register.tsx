import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Todo } from '../types'

const PANE = 'dashboard'
const MOST = 40
// Bumped whenever the files may have changed, so the pane reads them again.
const rev = atom({ plugin: 'dashboard', key: 'rev' } as const, 0)

const ITEM = /^(\s*[-*+]\s+\[)([ xX])(\]\s+)(.*)$/
const BULLET = /^\s*(?:[-*+]|\d+[.)])\s+/

const parseTodos = (text: string): Todo[] =>
  text.split('\n').flatMap((row, line) => {
    const found = ITEM.exec(row)

    return found === null
      ? []
      : [{ line, isDone: found[2] !== ' ', text: (found[4] ?? '').trim() }]
  })

// One message per line or bullet. Headings and blank lines are skipped, and a
// ticked item (`- [x]`) counts as answered.
const parseMessages = (text: string): string[] =>
  text.split('\n').flatMap(row => {
    const item = ITEM.exec(row)

    if (item !== null) {
      return item[2] === ' ' ? [(item[4] ?? '').trim()] : []
    }
    const line = row.replace(BULLET, '').trim()

    return line === '' || line.startsWith('#') ? [] : [line]
  })

// The file's text, or null when there is no such file yet.
const readFile = ($: EngineInterface, path: string) =>
  $.fs.read(path).then(
    text => text,
    () => null,
  )

const cut = (text: string, columns: number) =>
  text.length <= columns ? text : `${text.slice(0, Math.max(1, columns - 3))}...`

// Ticks or unticks one item in the file itself, then has the pane read again.
// Declared at the top of the file: the engine follows `$` only into such a
// function.
const toggle = async ($: EngineInterface, todoFile: string, todo: Todo) => {
  const text = await readFile($, todoFile)
  const rows = text === null ? [] : text.split('\n')
  const found = ITEM.exec(rows[todo.line] ?? '')

  // Only when the line still holds that item: the file may have changed
  // since it was drawn, and then the next draw shows it as it is now.
  if (found !== null && (found[4] ?? '').trim() === todo.text) {
    rows[todo.line] = `${found[1]}${found[2] === ' ' ? 'x' : ' '}${found[3]}${found[4]}`
    await $.fs.write(todoFile, rows.join('\n'))
  }
  await update($, rev, n => n + 1)
}

export const register: Register = (on, options) => {
  const todoFile = String(options.todoFile ?? 'TODO.md')
  const inboxFile = String(options.inboxFile ?? 'INBOX.md')
  const openAtStart = options.openAtStart !== false

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'dash',
      description: 'Open the dashboard: your to-do list and the messages to answer',
      argumentHint: '[close]',
    })

    if (openAtStart && e.isInteractive) {
      // Unasked, so the engine seats it only where there is room beside the chat.
      void $.ui.open({ id: PANE, title: 'Dashboard' })
    }

    return next(e)
  })

  on('command.run', { command: 'dash' }, async ($, e) => {
    if (e.args.trim().toLowerCase() === 'close') {
      await $.ui.close({ id: PANE })

      return { text: 'Dashboard closed.' }
    }
    const opened = await $.ui.open({ id: PANE, title: 'Dashboard' })
    await update($, rev, n => n + 1)

    return {
      text: opened.isPlaced
        ? `Dashboard opened. To-do from ${todoFile}, messages from ${inboxFile}.`
        : `Dashboard is open but not drawn: ${opened.reason}`,
    }
  })

  // Claude may have edited either file during the turn.
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      await update($, rev, n => n + 1)
    }

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    // Reading it subscribes this drawing: a bump draws the pane again.
    await read($, rev)
    const todoText = await readFile($, todoFile)
    const inboxText = await readFile($, inboxFile)
    const todos = parseTodos(todoText ?? '')
    const messages = parseMessages(inboxText ?? '')
    const open = todos.filter(todo => !todo.isDone).length
    const columns = Math.max(12, e.props.bodyColumns - 5)

    if (e.props.placement === 'widget') {
      return (
        <Text>
          {open} to do, {messages.length} to answer
        </Text>
      )
    }

    return (
      <Box flexDirection="column">
        <Text bold>To-do ({open} open)</Text>
        {todoText === null && <Text dimColor>No {todoFile} in this folder yet.</Text>}
        {todoText !== null && todos.length === 0 && (
          <Text dimColor>No checklist items in {todoFile}.</Text>
        )}
        {todos.slice(0, MOST).map(todo => (
          <Button key={`todo-${todo.line}`} plain onPress={() => toggle($, todoFile, todo)}>
            {`${todo.isDone ? '[x]' : '[ ]'} ${cut(todo.text, columns)}`}
          </Button>
        ))}
        {todos.length > MOST && <Text dimColor>and {todos.length - MOST} more</Text>}
        <Text> </Text>
        <Text bold>Messages to answer ({messages.length})</Text>
        {inboxText === null && <Text dimColor>No {inboxFile} in this folder yet.</Text>}
        {inboxText !== null && messages.length === 0 && (
          <Text dimColor>Nothing to answer.</Text>
        )}
        {messages.slice(0, MOST).map(message => (
          <Text>{`- ${cut(message, columns)}`}</Text>
        ))}
        {messages.length > MOST && (
          <Text dimColor>and {messages.length - MOST} more</Text>
        )}
        <Text> </Text>
        <Button
          key="refresh"
          label="Refresh"
          hotkey="r"
          onPress={() => update($, rev, n => n + 1)}
        />
      </Box>
    )
  })
}
