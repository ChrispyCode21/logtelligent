import { describe, expect, it } from 'vitest'
import type { ExerciseConfig, LoggedSet } from '../engine'
import { EMPTY_PROGRAM } from '../program/program'
import type { Program } from '../program/types'
import { exerciseTimeline, loggedPartners, loggedTogether, type TimelineEntry } from './timeline'

const bench: ExerciseConfig = {
  id: 'bench',
  name: 'Bench Press',
  tier: 'primary',
  repRange: { min: 3, max: 5 },
  targetRpe: 8,
  sets: 3,
  equipment: 'barbell',
  maxRelativeJump: 0.1,
  unilateral: false,
  seed: { weight: 225, reps: 5 },
}

const sets = (weight: number, reps: number[], rpe = 8): LoggedSet[] =>
  reps.map((r, i) => (i === 0 ? { weight, reps: r, rpe } : { weight, reps: r }))

const day = (n: number) => `2026-09-${String(n).padStart(2, '0')}T10:00:00Z`

/** A finished session on day n of the month; its id is n. */
const on = (n: number, logged: LoggedSet[]) => ({ sessionId: n, date: day(n), sets: logged })

describe('exerciseTimeline (SPEC §5.3)', () => {
  it('lists sessions newest first with each session e1RM; deloads are tagged with no e1RM', () => {
    const history = [
      on(1, sets(225, [5, 4, 3])),
      on(8, sets(235, [4, 3, 2])),
      on(15, sets(225, [4, 3, 2])),
      on(22, sets(200, [4, 4], 6)),
    ]
    const timeline = exerciseTimeline(bench, history)
    expect(timeline.map((t) => [t.sessionId, t.date, t.isDeload])).toEqual([
      [22, day(22), true],
      [15, day(15), false],
      [8, day(8), false],
      [1, day(1), false],
    ])
    expect(timeline[0].e1rm).toBeUndefined()
    expect(timeline[3].e1rm).toBeCloseTo(273.6, 1)
  })

  it('gives accessories no e1RM', () => {
    const curl = { ...bench, tier: 'accessory' as const, repRange: { min: 8, max: 12 } }
    expect(exerciseTimeline(curl, [on(1, sets(30, [12, 10]))])[0].e1rm).toBeUndefined()
  })
})

describe('exerciseTimeline with a replaced session (SPEC §5.2)', () => {
  it('shows the substitute with no e1RM, and the replaced session does not count for progression', () => {
    const substitute = { name: 'Machine press', sets: [{ weight: 150, reps: 10 }] }
    const timeline = exerciseTimeline(bench, [
      on(1, sets(225, [5, 4, 3])),
      { ...on(8, sets(235, [4])), replaced: true, substitute },
    ])
    expect(timeline[0]).toMatchObject({ sessionId: 8, date: day(8), substitute, e1rm: undefined })
    expect(timeline[1].e1rm).toBeCloseTo(273.6, 1)
  })
})

const entry = (sessionId: number, exerciseId: string): TimelineEntry => ({
  sessionId,
  exerciseId,
  date: day(sessionId),
  sets: sets(100, [5]),
  isDeload: false,
  unilateral: false,
})

describe('loggedTogether (SPEC §5.3)', () => {
  it('pairs exercises that shared a session, whatever their other sessions', () => {
    const partners = loggedTogether([
      entry(4, 'main'),
      entry(3, 'main'),
      entry(3, 'volume'),
      entry(2, 'volume'),
      entry(2, 'other-day'),
      entry(1, 'alone'),
    ])
    expect(partners).toEqual(
      new Map([
        ['main', ['volume']],
        ['volume', ['main', 'other-day']],
        ['other-day', ['volume']],
      ]),
    )
  })

  it('pairs nothing for a lift logged on different days', () => {
    expect(loggedTogether([entry(2, 'upper-a'), entry(1, 'upper-b')])).toEqual(new Map())
  })
})

describe('loggedPartners (SPEC §5.3)', () => {
  const main = { ...bench, id: 'main' }
  const volume = { ...bench, id: 'volume', tier: 'accessory' as const }
  const old = { ...bench, id: 'old', archived: true }
  const program: Program = {
    ...EMPTY_PROGRAM,
    days: [{ id: 'a', name: 'A', exercises: [main, volume, old] }],
  }

  it('gives each logged exercise and its partners, an archived one included', () => {
    expect(loggedPartners(program, [entry(1, 'main'), entry(1, 'old')])).toEqual(
      new Map([
        ['main', { exercise: main, others: [old] }],
        ['old', { exercise: old, others: [main] }],
      ]),
    )
  })

  it('drops ids that are not in the program', () => {
    expect(loggedPartners(program, [entry(1, 'main'), entry(1, 'gone')])).toEqual(
      new Map([['main', { exercise: main, others: [] }]]),
    )
  })

  it('pairs a replaced entry like any other', () => {
    const substitute = { name: 'Machine press', sets: sets(150, [10]) }
    const partners = loggedPartners(program, [entry(1, 'main'), { ...entry(1, 'volume'), substitute }])
    expect(partners).toEqual(
      new Map([
        ['main', { exercise: main, others: [volume] }],
        ['volume', { exercise: volume, others: [main] }],
      ]),
    )
  })
})
