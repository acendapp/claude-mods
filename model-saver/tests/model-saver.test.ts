import { expect, test } from 'claude-code/testing'
import type { On, TurnStepInput } from 'claude-code'
import type { Engine } from 'claude-code/testing'

// Nothing sits beneath the mod in a test: these hooks stand for the engine.
// The `turn.step` one is where a session sends the request, so the model it
// reads on `e` is the model the engine would send the request to.
const engine = (on: On, answeredBy?: string) => {
  const requested: string[] = []
  const status: (string | undefined)[] = []

  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.status', (_, e) => {
    status.push(e.text)

    return { value: undefined }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  // eslint-disable-next-line require-yield
  on('turn.step', async function* (_, e) {
    requested.push(e.model)

    return {
      turnId: e.turnId,
      index: e.index,
      answer: 'ok',
      toolUses: [],
      stopReason: 'end_turn',
      usage:
        answeredBy === undefined
          ? null
          : {
              input_tokens: 1,
              output_tokens: 1,
              cache_creation_input_tokens: 0,
              cache_read_input_tokens: 0,
              model: answeredBy,
            },
    }
  })

  return { requested, status }
}

const step = async ($: Engine, e: Partial<TurnStepInput> & { turnId: string }) => {
  const stream = $.turn.step({ index: 0, model: 'opus', messageCount: 1, ...e })

  // Read to the end as the query loop does: the generator's return value is
  // the response as it left the mod.
  let read = await stream.next()

  while (read.done !== true) {
    read = await stream.next()
  }

  return read.value
}

const turn = async ($: Engine, turnId: string, text: string) => {
  await $.turn.start({ turnId, text })

  return step($, { turnId })
}

const run = ($: Engine, args: string) =>
  $.command.run({
    command: 'model-saver',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 120 },
  })

test('a short, simple prompt is requested from the cheap model', async ($, on) => {
  const { requested, status } = engine(on, 'claude-haiku-test-id')

  const response = await turn($, 't1', 'what does git stash do?')

  expect(requested).toEqual(['haiku'])
  expect(response.answer).toBe('ok')
  expect(status.at(-1)).toBe(
    'model-saver: answered by claude-haiku-test-id instead of opus (short, simple prompt)',
  )
})

test('every request of an easy turn goes to the cheap model, a subagent request never', async ($, on) => {
  const { requested } = engine(on)

  await turn($, 't1', 'list the files here')
  await step($, { turnId: 't1', index: 1, messageCount: 3 })
  await step($, { turnId: 't1', index: 0, agentId: 'agent-1', model: 'sonnet' })

  expect(requested).toEqual(['haiku', 'haiku', 'sonnet'])
})

test('a hard word, a long prompt, several lines or no prompt stay on the chosen model', async ($, on) => {
  const { requested, status } = engine(on)

  await turn($, 't1', 'refactor the auth module')
  expect(status.at(-1)).toBe('model-saver: kept opus ("refactor" marks hard work)')
  await turn($, 't2', `summarise ${'this '.repeat(60)}`)
  expect(status.at(-1)).toBe('model-saver: kept opus (prompt over 200 characters)')
  await turn($, 't3', 'rename it\nand tell me')
  expect(status.at(-1)).toBe('model-saver: kept opus (several lines or code)')
  await turn($, 't4', '')
  expect(status.at(-1)).toBe('model-saver: kept opus (no typed prompt)')

  expect(requested).toEqual(['opus', 'opus', 'opus', 'opus'])
})

test('/model-saver off stops the routing and on brings it back', async ($, on) => {
  const { requested } = engine(on)

  expect((await run($, 'off')).text).toBe(
    'model-saver is off, every prompt stays on your model.',
  )
  await turn($, 't1', 'what time zone is UTC?')
  expect((await run($, 'on')).text).toBe('model-saver is on, easy prompts go to haiku.')
  await turn($, 't2', 'what time zone is UTC?')
  expect((await run($, 'sideways')).text).toStartWith('Usage:')

  expect(requested).toEqual(['opus', 'haiku'])
})

test(
  'the options set the cheap model, the length and the conversation limit',
  { options: { cheapModel: 'sonnet', maxChars: 12, maxMessages: 10 } },
  async ($, on) => {
    const { requested, status } = engine(on)

    await turn($, 't1', 'hello there')
    await turn($, 't2', 'hello there, friend')
    await $.turn.start({ turnId: 't3', text: 'hello there' })
    await step($, { turnId: 't3', messageCount: 11 })

    expect(requested).toEqual(['sonnet', 'opus', 'opus'])
    expect(status.at(-1)).toBe('model-saver: kept opus (conversation over 10 messages)')
  },
)

test('session start registers the command and says where easy prompts go', async ($, on) => {
  const { status } = engine(on)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(status).toEqual(['model-saver: on, easy prompts go to haiku'])
})
