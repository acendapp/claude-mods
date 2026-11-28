import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const

const PANE = {
  plugin: 'dashboard',
  component: 'Pane',
  requestId: 'dashboard',
  props: {
    title: 'Dashboard',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const TODO = ['# Today', '- [ ] Call the plumber', '- [x] Pay the invoice', 'a note'].join('\n')
const INBOX = [
  '# Inbox',
  '- Reply to Sam about Friday',
  '',
  '2. Confirm the venue',
  '- [x] Thank the caterer',
  '- [ ] Answer the survey',
  'Send the deck to the team',
].join('\n')

// Nothing sits beneath the mod in a test: these hooks stand for the engine,
// and `files` for the project folder. A missing file rejects, as on disk.
const engine = (on: On, files: Record<string, string>) => {
  const opened: string[] = []
  const closed: string[] = []

  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.open', (_, e) => {
    opened.push(e.id)

    return { value: { isPlaced: true } }
  })
  on('ui.close', (_, e) => {
    closed.push(e.id)

    return { value: undefined }
  })
  // The engine hands a path on resolved against the working directory, so a
  // file is known here by the end of its path.
  const named = (path: string) =>
    Object.keys(files).find(name => path === name || path.endsWith(`/${name}`))

  on('fs.read', (_, e) => {
    const name = named(e.path)

    return name === undefined
      ? { deny: `ENOENT: ${e.path}` }
      : { value: files[name] ?? '' }
  })
  on('fs.write', (_, e) => {
    files[named(e.path) ?? e.path] = e.text

    return { value: undefined }
  })

  return { opened, closed, files }
}

test('the pane lists the to-do items and the messages, on every surface', async ($, on) => {
  engine(on, { 'TODO.md': TODO, 'INBOX.md': INBOX })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect((await ui.find({ type: 'Text', text: /^To-do/ }))?.text).toBe('To-do (1 open)')
    expect((await ui.find({ key: 'todo-1' }))?.text).toBe('[ ] Call the plumber')
    expect((await ui.find({ key: 'todo-2' }))?.text).toBe('[x] Pay the invoice')
    expect(await ui.findAll({ type: 'Button' })).toHaveLength(3)

    // Headings, blank lines and the ticked item are left out.
    expect((await ui.find({ type: 'Text', text: /^Messages/ }))?.text).toBe(
      'Messages to answer (4)',
    )
    const messages = (await ui.findAll({ type: 'Text', text: /^- / })).map(one => one.text)
    expect(messages).toEqual([
      '- Reply to Sam about Friday',
      '- Confirm the venue',
      '- Answer the survey',
      '- Send the deck to the team',
    ])
    await ui.unmount()
  }
})

test('pressing an item ticks it in the file and the pane redraws, on every surface', async ($, on) => {
  const { files } = engine(on, { 'TODO.md': TODO, 'INBOX.md': INBOX })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })

    await ui.press({ key: 'todo-1' })

    expect(files['TODO.md']).toBe(TODO.replace('- [ ] Call', '- [x] Call'))
    expect((await ui.find({ key: 'todo-1' }))?.text).toBe('[x] Call the plumber')
    expect((await ui.find({ type: 'Text', text: /^To-do/ }))?.text).toBe('To-do (0 open)')

    await ui.press({ key: 'todo-1' })

    expect(files['TODO.md']).toBe(TODO)
    expect((await ui.find({ key: 'todo-1' }))?.text).toBe('[ ] Call the plumber')
    await ui.unmount()
  }
})

test('a file changed on disk shows after Refresh, and after a turn ends', async ($, on) => {
  const { files } = engine(on, { 'TODO.md': TODO, 'INBOX.md': '- one' })

  for (const surface of ['terminal', 'desktop'] as const) {
    files['INBOX.md'] = '- one'
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /^Messages/ }))?.text).toBe(
      'Messages to answer (1)',
    )

    files['INBOX.md'] = '- one\n- two'
    await ui.press({ key: 'refresh' })
    expect((await ui.find({ type: 'Text', text: /^Messages/ }))?.text).toBe(
      'Messages to answer (2)',
    )

    files['INBOX.md'] = '- one\n- two\n- three'
    await $.turn.complete({
      turnId: 't1',
      answer: 'done',
      durationMs: 1,
      isAborted: false,
      reason: 'answer',
    })
    expect((await ui.find({ type: 'Text', text: /^Messages/ }))?.text).toBe(
      'Messages to answer (3)',
    )
    await ui.unmount()
  }
})

test('with no files the pane says so and draws no item', async ($, on) => {
  engine(on, {})

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect(await ui.find({ type: 'Text', text: 'No TODO.md in this folder yet.' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'No INBOX.md in this folder yet.' })).toBeDefined()
    expect(await ui.findAll({ type: 'Button' })).toHaveLength(1)
    await ui.unmount()
  }
})

test(
  'the two files are the ones the options name',
  { options: { todoFile: 'notes/tasks.md', inboxFile: 'notes/replies.md' } },
  async ($, on) => {
    engine(on, { 'notes/tasks.md': '- [ ] Ship it', 'notes/replies.md': 'Write back to Lee' })

    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface })

      expect((await ui.find({ key: 'todo-0' }))?.text).toBe('[ ] Ship it')
      expect(await ui.find({ type: 'Text', text: '- Write back to Lee' })).toBeDefined()
      await ui.unmount()
    }
  },
)

test('as a desktop widget the pane is one line of counts', async ($, on) => {
  engine(on, { 'TODO.md': TODO, 'INBOX.md': INBOX })

  const ui = await $.ui.mount({
    ...PANE,
    surface: 'desktop',
    props: { ...PANE.props, placement: 'widget' },
  })

  expect((await ui.find({ type: 'Text' }))?.text).toBe('1 to do, 4 to answer')
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('/dash opens the pane, /dash close closes it, a session start opens it', async ($, on) => {
  const { opened, closed } = engine(on, {})
  const run = (args: string) =>
    $.command.run({
      command: 'dash',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: true, columns: 160 },
    })

  expect((await run('')).text).toBe(
    'Dashboard opened. To-do from TODO.md, messages from INBOX.md.',
  )
  expect(opened).toEqual(['dashboard'])
  expect((await run('close')).text).toBe('Dashboard closed.')
  expect(closed).toEqual(['dashboard'])

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(opened).toEqual(['dashboard', 'dashboard'])
})

test('a headless session start opens nothing', async ($, on) => {
  const { opened } = engine(on, {})

  await $.session.start({ cwd: '/', surface: null, isInteractive: false })

  expect(opened).toEqual([])
})

test(
  'with openAtStart off a session start opens nothing',
  { options: { openAtStart: false } },
  async ($, on) => {
    const { opened } = engine(on, {})

    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

    expect(opened).toEqual([])
  },
)
