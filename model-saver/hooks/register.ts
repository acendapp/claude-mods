import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Verdict } from '../types'

const isOn = atom({ plugin: 'model-saver', key: 'isOn' } as const, true)

// Words that mark work worth the model the person chose. The rule is plain
// text matching on purpose: it costs nothing and adds no wait, where asking a
// model to grade each prompt would add a request to every turn.
const HARD =
  /\b(refactor\w*|debug\w*|architect\w*|design\w*|implement\w*|migrat\w*|optimi[sz]\w*|investigat\w*|analy[sz]\w*|review\w*|audit\w*|prove|proof|plan\w*|strateg\w*|security|vulnerab\w*|performance|concurren\w*|deadlock|fix\w*|bug\w*|fail\w*|error\w*|crash\w*|broken|build|write|rewrite|create|test\w*|deploy\w*|think|careful\w*|step by step)\b/i

const judge = (text: string, maxChars: number): Verdict => {
  const prompt = text.trim()

  if (prompt === '') {
    return { isEasy: false, why: 'no typed prompt' }
  }

  if (prompt.length > maxChars) {
    return { isEasy: false, why: `prompt over ${maxChars} characters` }
  }

  if (prompt.includes('```') || prompt.includes('\n')) {
    return { isEasy: false, why: 'several lines or code' }
  }
  const word = HARD.exec(prompt)?.[0]

  return word === undefined
    ? { isEasy: true, why: 'short, simple prompt' }
    : { isEasy: false, why: `"${word.toLowerCase()}" marks hard work` }
}

export const register: Register = (on, options) => {
  const cheap = String(options.cheapModel ?? 'haiku')
  const maxChars = Number(options.maxChars ?? 200)
  const maxMessages = Number(options.maxMessages ?? 0)
  // One verdict per turn of the main conversation, made from its prompt and
  // held for every request of that turn, so a turn never changes model midway.
  const verdicts = new Map<string, Verdict>()

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'model-saver',
      description: 'Turn cheap-model routing of easy prompts on or off',
      argumentHint: '[on|off|status]',
    })
    $.ui.status(`model-saver: on, easy prompts go to ${cheap}`)

    return next(e)
  })

  on('command.run', { command: 'model-saver' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()

    if (word === 'on' || word === 'off') {
      await update($, isOn, () => word === 'on')
    } else if (word !== '' && word !== 'status') {
      return { text: 'Usage: /model-saver [on|off|status]' }
    }
    const state = (await read($, isOn))
      ? `on, easy prompts go to ${cheap}`
      : 'off, every prompt stays on your model'

    $.ui.status(`model-saver: ${state}`)

    return { text: `model-saver is ${state}.` }
  })

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) {
      verdicts.set(e.turnId, judge(e.text, maxChars))
    }

    return next(e)
  })

  on('turn.complete', ($, e, next) => {
    if (e.agentId === undefined) {
      verdicts.clear()
    }

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    const verdict = e.agentId === undefined ? verdicts.get(e.turnId) : undefined

    // A subagent's request, or a turn this module never saw start.
    if (verdict === undefined) {
      return yield* next(e)
    }

    if (verdict.isRouted === undefined) {
      const isLong = maxMessages > 0 && e.messageCount > maxMessages

      if (!(await read($, isOn))) {
        verdict.isRouted = false
        verdict.why = 'switched off'
      } else if (verdict.isEasy && isLong) {
        verdict.isRouted = false
        verdict.why = `conversation over ${maxMessages} messages`
      } else {
        verdict.isRouted = verdict.isEasy && e.model !== cheap
      }
    }

    if (!verdict.isRouted) {
      $.ui.status(`model-saver: kept ${e.model} (${verdict.why})`)

      return yield* next(e)
    }

    $.ui.status(`model-saver: asked ${cheap} instead of ${e.model} (${verdict.why})`)
    const response = yield* next({ ...e, model: cheap })
    // The id the API says answered, when the response carried usage.
    const answeredBy = response.usage?.model

    if (answeredBy !== undefined) {
      $.ui.status(
        `model-saver: answered by ${answeredBy} instead of ${e.model} (${verdict.why})`,
      )
    }

    return response
  })
}
