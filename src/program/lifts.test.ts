import { describe, expect, it } from 'vitest'
import { sameDayEntries } from './lifts'
import { EMPTY_PROGRAM } from './program'
import type { Program, ProgramExercise } from './types'

const exercise = (id: string, name: string, archived?: boolean): ProgramExercise => ({
  id,
  name,
  tier: 'accessory',
  repRange: { min: 8, max: 12 },
  targetRpe: 8,
  sets: 3,
  equipment: 'barbell',
  maxRelativeJump: 0.1,
  unilateral: false,
  archived,
})

const program: Program = {
  ...EMPTY_PROGRAM,
  days: [
    {
      id: 'a',
      name: 'A',
      exercises: [
        exercise('squat', 'Back Squat'),
        exercise('curl', 'Leg Curl'),
        exercise('squat-volume', 'back-squat'),
        exercise('squat-old', 'Back Squat', true),
      ],
    },
    { id: 'b', name: 'B', exercises: [exercise('squat-b', 'Back Squat')] },
  ],
}

const ids = (id: string) => sameDayEntries(program, id).map((e) => e.id)

describe('sameDayEntries (SPEC §5.1)', () => {
  it("gives the active exercises of the exercise's day in its lift, itself included", () => {
    expect(ids('squat')).toEqual(['squat', 'squat-volume'])
    expect(ids('curl')).toEqual(['curl'])
  })

  it('does not count the same lift on another day', () => {
    expect(ids('squat-b')).toEqual(['squat-b'])
  })

  it('is empty for an archived or unknown exercise', () => {
    expect(ids('squat-old')).toEqual([])
    expect(ids('nothing')).toEqual([])
  })
})
