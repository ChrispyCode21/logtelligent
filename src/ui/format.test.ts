import { describe, expect, it } from 'vitest'
import {
  formatNameList,
  formatBreakNote,
  formatCountedSets,
  formatE1rm,
  formatEntryTag,
  formatExtras,
  formatLinearReason,
  formatPlanNote,
  formatPrescription,
  formatRepRange,
  formatSet,
  formatSetCount,
  formatSets,
  formatSetsWithExtras,
  formatTrainingMax,
  formatWavesReason,
  formatWavesSet,
  formatWavesWeek,
  formatWeight,
} from './format'

describe('formatSet', () => {
  it('shows the RPE when logged', () => {
    expect(formatSet({ weight: 225, reps: 4, rpe: 8 })).toBe('225 × 4 @ 8')
    expect(formatSet({ weight: 225, reps: 4, rpe: 8.5 })).toBe('225 × 4 @ 8.5')
  })

  it('shows effort in the program’s scale (SPEC §5.6)', () => {
    expect(formatSet({ weight: 225, reps: 4, rpe: 8 }, 'repsLeft')).toBe('225 × 4 · 2 left')
    expect(formatSet({ weight: 225, reps: 4, rpe: 8 }, 'perceived')).toBe('225 × 4 · Challenging')
    expect(formatSet({ weight: 225, reps: 4, rpe: 8.5 }, 'repsLeft')).toBe('225 × 4 · 1 left')
    expect(formatSet({ weight: 225, reps: 4 }, 'repsLeft')).toBe('225 × 4')
  })

  it('leaves the RPE out when not logged', () => {
    expect(formatSet({ weight: 15, reps: 20 })).toBe('15 × 20')
  })
})

describe('formatSets', () => {
  it('joins sets with a middle dot', () => {
    expect(
      formatSets([
        { weight: 225, reps: 4, rpe: 8 },
        { weight: 225, reps: 3 },
      ]),
    ).toBe('225 × 4 @ 8 · 225 × 3')
  })

  it('uses the program’s scale for every set', () => {
    expect(
      formatSets(
        [
          { weight: 225, reps: 4, rpe: 8 },
          { weight: 225, reps: 3 },
        ],
        'repsLeft',
      ),
    ).toBe('225 × 4 · 2 left · 225 × 3')
  })

  it('is empty for no sets', () => {
    expect(formatSets([])).toBe('')
  })
})

describe('formatWeight', () => {
  it('shows pounds', () => {
    expect(formatWeight(225, 'barbell')).toBe('225 lb')
    expect(formatWeight(22.5)).toBe('22.5 lb')
  })

  it('shows bodyweight loads as added weight', () => {
    expect(formatWeight(0, 'bodyweight')).toBe('Bodyweight')
    expect(formatWeight(10, 'bodyweight')).toBe('BW + 10 lb')
  })
})

describe('formatE1rm', () => {
  it('rounds to one decimal', () => {
    expect(formatE1rm(271.0844)).toBe('271.1 lb')
    expect(formatE1rm(250)).toBe('250.0 lb')
  })
})

describe('formatBreakNote', () => {
  it('says how much the estimate was lowered for each tier', () => {
    expect(formatBreakNote(0.9)).toBe('Returning from a break: estimate lowered 10%.')
    expect(formatBreakNote(0.85)).toBe('Returning from a break: estimate lowered 15%.')
    expect(formatBreakNote(0.8)).toBe('Returning from a break: estimate lowered 20%.')
  })
})

describe('formatPlanNote (SPEC §6.6–6.7)', () => {
  it('a revert to a real past success says so (D2)', () => {
    expect(formatPlanNote({ plan: 'revert' })).toBe(
      'Last session missed the minimums, so the weight is back to your last successful numbers.',
    )
  })

  it('a revert one load step below the failed weight says the weight was lowered (E4c)', () => {
    expect(formatPlanNote({ plan: 'revert', unlifted: true, steppedDown: true })).toBe(
      'Weight lowered one step.',
    )
  })

  it('a revert that couldn’t drop below the lightest load points to the starting numbers (D9, D10)', () => {
    expect(formatPlanNote({ plan: 'revert', unlifted: true, atLightestLoad: true })).toBe(
      "You're at the lightest load and still missing the minimums. Check this exercise's starting numbers, or add lighter loads.",
    )
  })

  it('a revert to unlifted numbers at the weight that failed has no note (E4g)', () => {
    expect(formatPlanNote({ plan: 'revert', unlifted: true })).toBeNull()
  })

  it('after a deload, primary lifts on the e1RM rule say so; accessories go back to the last success', () => {
    expect(formatPlanNote({ plan: 'resume', predictedReps: 4 })).toBe(
      'Deload done: weight picked from your estimated 1RM.',
    )
    expect(formatPlanNote({ plan: 'resume' })).toBe('Deload done: back to your last successful numbers.')
  })

  it('a resume to numbers never lifted says only that the deload is over (E4f)', () => {
    expect(formatPlanNote({ plan: 'resume', unlifted: true })).toBe('Resuming after the deload.')
  })

  it('a normal suggestion has no note', () => {
    expect(formatPlanNote({ plan: 'normal' })).toBeNull()
  })
})

describe('formatPrescription (SPEC §5.1)', () => {
  const bench = {
    tier: 'primary' as const,
    sets: 3,
    repRange: { min: 5, max: 7 },
    unilateral: false,
    equipment: 'barbell' as const,
    targetRpe: 8,
  }

  it('shows tier, sets × reps and the equipment label', () => {
    expect(formatPrescription(bench)).toBe('Primary · 3 × 5–7 · Barbell')
  })

  it('shows a Linear exercise’s scheme and increment, one rep number and no effort target', () => {
    const squat = {
      ...bench,
      repRange: { min: 5, max: 5 },
      progression: { scheme: 'linear', increment: 5 },
    } as const
    expect(formatPrescription(squat, 'rpe')).toBe('Primary · Linear +5 lb · 3 × 5 · Barbell')
  })

  it('shows a Waves exercise’s scheme and increment, with no sets × reps and no effort target', () => {
    const press = { ...bench, progression: { scheme: 'waves', increment: 5 } } as const
    expect(formatPrescription(press, 'rpe')).toBe('Primary · Waves +5 lb · Barbell')
    expect(formatPrescription({ ...press, tier: 'accessory', unilateral: true }, 'rpe')).toBe(
      'Accessory · Waves +5 lb · Barbell',
    )
  })

  it('shows a range with equal ends as one number, whatever the scheme', () => {
    expect(formatPrescription({ ...bench, repRange: { min: 5, max: 5 } }, 'rpe')).toBe(
      'Primary · 3 × 5 @ RPE 8 · Barbell',
    )
    expect(formatRepRange(8, 12)).toBe('8–12')
  })

  it('adds a primary’s effort target in the scale given', () => {
    expect(formatPrescription(bench, 'rpe')).toBe('Primary · 3 × 5–7 @ RPE 8 · Barbell')
    expect(formatPrescription(bench, 'repsLeft')).toBe('Primary · 3 × 5–7 with 2 reps left · Barbell')
  })

  it('says per side for one side at a time, and gives accessories no target', () => {
    const lunge = { ...bench, tier: 'accessory' as const, repRange: { min: 10, max: 12 }, unilateral: true }
    expect(formatPrescription({ ...lunge, equipment: 'dumbbell' }, 'rpe')).toBe(
      'Accessory · 3 × 10–12 per side · Dumbbell',
    )
  })
})

describe('formatSetCount (SPEC §5.2, §5.4)', () => {
  const set = { weight: 225, reps: 5 }
  const extra = { weight: 185, reps: 8, extra: true }

  it('shows logged of wanted during a session, adding any extras', () => {
    expect(formatSetCount([set, set], 3)).toBe('2 of 3 sets')
    expect(formatSetCount([set, set, set, extra], 3)).toBe('3 of 3 sets + 1 extra')
    expect(formatSetCount([set, set, set, extra, extra], 3)).toBe('3 of 3 sets + 2 extras')
  })

  it('shows only what was logged for a past session', () => {
    expect(formatSetCount([set])).toBe('1 set')
    expect(formatSetCount([set, set, extra])).toBe('2 sets + 1 extra')
  })
})

describe('extra sets on a line (SPEC §5.2)', () => {
  const sets = [
    { weight: 225, reps: 5, rpe: 8 },
    { weight: 225, reps: 4 },
    { weight: 185, reps: 8, extra: true },
  ]

  it('separates prescribed sets from extras', () => {
    expect(formatCountedSets(sets)).toBe('225 × 5 @ 8 · 225 × 4')
    expect(formatExtras(sets)).toBe('Extra: 185 × 8')
    expect(formatExtras(sets.slice(0, 2))).toBeUndefined()
  })

  it('puts them on one line, extras last and tagged', () => {
    expect(formatSetsWithExtras(sets)).toBe('225 × 5 @ 8 · 225 × 4 · Extra: 185 × 8')
    expect(formatSetsWithExtras(sets.slice(0, 2))).toBe('225 × 5 @ 8 · 225 × 4')
  })
})

describe('formatNameList', () => {
  it('joins up to three names, then counts the rest', () => {
    expect(formatNameList([])).toBe('')
    expect(formatNameList(['Bench Press'])).toBe('Bench Press')
    expect(formatNameList(['Bench Press', 'Deadlift'])).toBe('Bench Press and Deadlift')
    expect(formatNameList(['A', 'B', 'C'])).toBe('A, B and C')
    expect(formatNameList(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C and 2 more')
  })
})

describe('Waves on screen (SPEC §6.11)', () => {
  it('words the week, with week 4 as a deload', () => {
    expect(formatWavesWeek(2)).toBe('Week 2 of 4')
    expect(formatWavesWeek(4)).toBe('Week 4 of 4 · Deload')
  })

  it('words each set, marking the AMRAP set with its minimum', () => {
    expect(formatWavesSet({ weight: 160, reps: 5 })).toBe('160 × 5')
    expect(formatWavesSet({ weight: 210, reps: 5, amrap: true })).toBe('210 × 5+ (AMRAP)')
  })

  it('words the training max', () => {
    expect(formatTrainingMax(245)).toBe('Training max 245 lb')
  })

  it('words each reason, and a start and a mid-cycle week as none', () => {
    expect(formatWavesReason({ kind: 'start' })).toBeNull()
    expect(formatWavesReason({ kind: 'continue' })).toBeNull()
    expect(formatWavesReason({ kind: 'increase', increment: 10 })).toBe('Training max +10 lb')
    expect(formatWavesReason({ kind: 'drop' })).toBe(
      'Training max lowered 10%: an AMRAP was missed last cycle',
    )
    expect(formatWavesReason({ kind: 'break' })).toBe('Returning from a break: training max lowered 10%')
  })
})

describe('formatLinearReason (SPEC §6.10)', () => {
  it("words each reason, and a fresh start's as none", () => {
    expect(formatLinearReason({ kind: 'start' })).toBeNull()
    expect(formatLinearReason({ kind: 'increase', increment: 7.5 })).toBe('+7.5 lb')
    expect(formatLinearReason({ kind: 'topOfLoads' })).toBe('Top of the loads: +1 rep')
    expect(formatLinearReason({ kind: 'repeat' })).toBe('Repeat: reps missed last time')
    expect(formatLinearReason({ kind: 'reset' })).toBe('Reset: missed 3 times in a row')
    expect(formatLinearReason({ kind: 'break' })).toBe('Returning from a break: weight lowered 10%.')
  })
})

describe('formatEntryTag (SPEC §5.1)', () => {
  const heavy = {
    tier: 'primary' as const,
    sets: 3,
    repRange: { min: 3, max: 5 },
    unilateral: false,
    equipment: 'barbell' as const,
  }
  const waves = { ...heavy, progression: { scheme: 'waves' as const, increment: 10 } }
  const volume = { ...heavy, tier: 'accessory' as const, sets: 5, repRange: { min: 10, max: 10 } }

  it('names the scheme, or the tier of an Adaptive exercise', () => {
    expect(formatEntryTag(waves, [volume])).toBe('Waves')
    expect(formatEntryTag(volume, [waves])).toBe('Accessory')
  })

  it('gives the summary line when another entry would read the same', () => {
    const lighter = { ...heavy, repRange: { min: 6, max: 8 } }
    expect(formatEntryTag(heavy, [lighter])).toBe('Primary · 3 × 3–5 · Barbell')
    expect(formatEntryTag(lighter, [heavy])).toBe('Primary · 3 × 6–8 · Barbell')
  })

  it('gives no tag with no other entry', () => {
    expect(formatEntryTag(waves, [])).toBeUndefined()
  })

  it('tells a Linear entry from an Adaptive one, and two Linear entries by their summary lines', () => {
    const linear = { ...heavy, progression: { scheme: 'linear' as const, increment: 5 } }
    const lighter = { ...linear, repRange: { min: 8, max: 8 } }
    expect(formatEntryTag(linear, [heavy])).toBe('Linear')
    expect(formatEntryTag(linear, [lighter])).toBe('Primary · Linear +5 lb · 3 × 3–5 · Barbell')
    expect(formatEntryTag(lighter, [linear])).toBe('Primary · Linear +5 lb · 3 × 8 · Barbell')
  })
})
