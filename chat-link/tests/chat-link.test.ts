import { expect, mock, test } from 'claude-code/testing'
import type { On, SessionSendInput } from 'claude-code'
import type { Engine } from 'claude-code/testing'

const THIS = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'

// Nothing sits beneath the mod in a test: these hooks stand for the engine.
const engine = (on: On, entries: Record<string, unknown> = {}) => {
  const sent: SessionSendInput[] = []
  const shown: { toasts: string[]; status: (string | undefined)[]; commands: string[] } = {
    toasts: [],
    status: [],
    commands: [],
  }

  mock.store(on, entries)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: THIS }))
  on('command.register', (_, e) => {
    shown.commands.push(e.name)

    return { value: { command: e.name } }
  })
  on('ui.toast', (_, e) => {
    shown.toasts.push(e.text)

    return { value: undefined }
  })
  on('ui.status', (_, e) => {
    shown.status.push(e.text)

    return { value: undefined }
  })

  return { sent, shown }
}

// A slash command as the person typing it at the prompt raises it.
const run = ($: Engine, command: string, args = '') =>
  $.command.run({
    command,
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 120 },
  })

const START = { cwd: '/', surface: 'terminal', isInteractive: true } as const

test('session start registers the three commands', async ($, on) => {
  const { shown } = engine(on)

  await $.session.start(START)

  expect(shown.commands).toEqual(['link-name', 'link-send', 'link-list'])
})

test('/link-name saves this session id under the name', async ($, on) => {
  engine(on)

  const named = await run($, 'link-name', 'Leads')

  expect(named.text).toContain('"leads"')

  // Read back through the mod: the store beneath it now holds the name.
  const bare = await run($, 'link-name')

  expect(bare.text).toBe(`This chat: leads. Session id: ${THIS}`)

  const listed = await run($, 'link-list')

  expect(listed.text).toStartWith(`leads  ${THIS}  (this chat)`)
})

test('/link-send to a saved name sends to that session, with a return address', async ($, on) => {
  const { sent } = engine(on, { 'name:emails': OTHER, 'name:leads': THIS })
  on('session.send', (_, e) => {
    sent.push(e)

    return { isDelivered: true }
  })

  const ran = await run($, 'link-send', 'emails write to the three leads')

  expect(sent).toHaveLength(1)
  expect(sent[0]?.to).toBe(OTHER)
  expect(sent[0]?.origin).toEqual({ kind: 'plugin', name: 'chat-link' })
  expect(sent[0]?.text).toContain('From chat "leads"')
  expect(sent[0]?.text).toContain(THIS)
  expect(sent[0]?.text).toEndWith('write to the three leads')
  expect(ran.text).toStartWith('Sent to emails.')
})

test('/link-send reports a send the engine did not deliver', async ($, on) => {
  engine(on)
  on('session.send', () => ({ isDelivered: false, reason: 'that session is not running' }))

  const ran = await run($, 'link-send', `${OTHER} hello`)

  expect(ran.text).toBe(`Not delivered to ${OTHER}: that session is not running`)
})

test('/link-send without a message sends nothing', async ($, on) => {
  const { sent } = engine(on)
  on('session.send', (_, e) => {
    sent.push(e)

    return { isDelivered: true }
  })

  const ran = await run($, 'link-send', 'emails')

  expect(ran.text).toStartWith('Usage:')
  expect(sent).toHaveLength(0)
})

test('a message from another session raises a notice and is passed on unchanged', async ($, on) => {
  const { shown } = engine(on)
  const queued: string[] = []
  on('session.receive', (_, e) => {
    queued.push(e.text)

    return { text: e.text }
  })

  const got = await $.session.receive({
    origin: { kind: 'peer' },
    text: 'Found 12 leads.\nList attached.',
  })

  expect(got).toEqual({ text: 'Found 12 leads.\nList attached.' })
  expect(queued).toEqual(['Found 12 leads.\nList attached.'])
  expect(shown.toasts).toEqual(['Message from another chat: Found 12 leads.'])
  expect(shown.status).toEqual(['chat-link: last message in: Found 12 leads.'])
})

test('a delivery that is not from a peer raises no notice', async ($, on) => {
  const { shown } = engine(on)
  on('session.receive', (_, e) => ({ text: e.text }))

  await $.session.receive({ origin: { kind: 'task-notification' }, text: 'build done' })

  expect(shown.toasts).toEqual([])
})
