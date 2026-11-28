import type { EngineInterface, Register, SessionSendAddress } from 'claude-code'

// A name a chat goes by ("leads", "emails", "manager"). Names live in this
// mod's own store, one key each, so every chat on the machine reads the same.
const KEY = 'name:'
const NAME = /^[a-z0-9][a-z0-9_-]{0,31}$/
const SESSION_ID =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|session_[\w-]+)$/i

const firstLine = (text: string) => (text.trim().split('\n')[0] ?? '').slice(0, 80)

const names = async ($: EngineInterface) => {
  const found: { name: string; sessionId: string }[] = []

  for (const key of await $.store.keys()) {
    const sessionId = key.startsWith(KEY) ? await $.store.get(key) : undefined

    if (typeof sessionId === 'string') {
      found.push({ name: key.slice(KEY.length), sessionId })
    }
  }

  return found
}

const whoAmI = async ($: EngineInterface) => {
  const sessionId = await $.session.id()
  const mine = (await names($)).filter(one => one.sessionId === sessionId)

  return { sessionId, names: mine.map(one => one.name) }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'link-name',
      description: 'Give this chat a name other chats can send to, or show its id',
      argumentHint: '[name]',
    })
    await $.command.register({
      name: 'link-send',
      description: 'Send a message to another chat by its name or session id',
      argumentHint: '<name-or-id> <message>',
    })
    await $.command.register({
      name: 'link-list',
      description: 'List the chat names saved on this machine',
    })

    return next(e)
  })

  on('command.run', { command: 'link-name' }, async ($, e) => {
    const name = e.args.trim().toLowerCase()
    const me = await whoAmI($)

    if (name === '') {
      const known = me.names.length === 0 ? 'no name yet' : me.names.join(', ')

      return { text: `This chat: ${known}. Session id: ${me.sessionId}` }
    }

    if (!NAME.test(name)) {
      return { text: 'A name is 1-32 of a-z, 0-9, - and _, starting with a letter or digit.' }
    }

    await $.store.set(KEY + name, me.sessionId)
    $.ui.status(`chat-link: this chat is "${name}"`)

    return {
      text: `This chat is now "${name}". From another chat: /link-send ${name} <message>`,
    }
  })

  on('command.run', { command: 'link-list' }, async $ => {
    const sessionId = await $.session.id()
    const rows = (await names($)).map(
      one => `${one.name}  ${one.sessionId}${one.sessionId === sessionId ? '  (this chat)' : ''}`,
    )

    return {
      text:
        rows.length === 0
          ? 'No names saved. Run /link-name <name> in each chat.'
          : `${rows.join('\n')}\nA name stays saved after its chat closes; a send to a closed chat is not delivered.`,
    }
  })

  on('command.run', { command: 'link-send' }, async ($, e) => {
    const [, target = '', message = ''] = /^\s*(\S+)\s*([\s\S]*)$/.exec(e.args) ?? []

    if (target === '' || message.trim() === '') {
      return { text: 'Usage: /link-send <name-or-id> <message>' }
    }

    const saved = await $.store.get(KEY + target.toLowerCase())
    // A saved name or a bare id goes to that session; anything else is passed
    // on as written, a name the engine's own listing of sessions may know.
    const to: SessionSendAddress =
      typeof saved === 'string'
        ? { sessionId: saved }
        : SESSION_ID.test(target)
          ? { sessionId: target }
          : target
    const me = await whoAmI($)
    const from = me.names[0] === undefined ? '' : `"${me.names[0]}" `
    const text = `From chat ${from}(session ${me.sessionId}):\n${message.trim()}`
    const sent = await $.session.send({ to, text })

    return {
      text: sent.isDelivered
        ? `Sent to ${target}. Delivered to its queue; that chat reads it on its own turn.`
        : `Not delivered to ${target}: ${sent.reason}`,
    }
  })

  // A message for this chat's main conversation, from another session or agent.
  // The delivery is passed on untouched: this only puts a notice on screen.
  on('session.receive', ($, e, next) => {
    const isFromPeer =
      e.origin.kind === 'peer' ||
      e.origin.kind === 'peer-send-message' ||
      e.origin.kind === 'coordinator'

    if (isFromPeer && e.agentId === undefined) {
      const line = firstLine(e.text)

      $.ui.toast(`Message from another chat: ${line}`)
      $.ui.status(`chat-link: last message in: ${line}`)
    }

    return next(e)
  })
}
