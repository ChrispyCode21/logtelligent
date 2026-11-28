import { adaptive, schemeFor, sessionE1rm, type ExerciseConfig, type LoggedSet } from '../engine'
import { liftExercises } from '../program/lifts'
import { findExercise } from '../program/program'
import type { Program, ProgramExercise } from '../program/types'
import type { Session, Substitute } from '../session/types'
import { progressionHistory } from './lifts'
import type { LoggedExerciseSession } from './sessions'

export interface TimelineEntry {
  sessionId: number
  /** Which exercise of the lift this was (SPEC §6.9). */
  exerciseId: string
  date: string
  sets: LoggedSet[]
  isDeload: boolean
  /** Set when the exercise was replaced that session; no e1RM then (SPEC §5.2). */
  substitute?: Substitute
  /** The session's note for next time (SPEC §5.2). */
  note?: string
  /** That session's e1RM (SPEC §5.3): Adaptive primary lifts only, none for deloads or replaced sessions. */
  e1rm?: number
  /** Over 10 effective reps: counted toward the running e1RM only when nothing lower is (SPEC §6.4). */
  highReps?: boolean
  unilateral: boolean
  /** The day it was logged on, in a lift's timeline (SPEC §6.9). */
  dayName?: string
}

/**
 * An exercise's finished sessions for the history view, newest first. `history` may hold its Linear
 * group's sessions too (`progressionHistory`, SPEC §6.10): they're replayed, but only this
 * exercise's own are shown.
 */
export function exerciseTimeline(config: ExerciseConfig, history: LoggedExerciseSession[]): TimelineEntry[] {
  const scheme = schemeFor(config)
  return scheme
    .replay(config, history)
    .filter((s) => s.exerciseId === undefined || s.exerciseId === config.id)
    .map((s) => {
      // History's e1RM is Adaptive's; a Linear exercise has none (SPEC §8).
      const e1rm =
        config.tier === 'primary' && scheme === adaptive && !s.isDeload && !s.replaced
          ? sessionE1rm(s)
          : undefined
      return {
        sessionId: s.sessionId,
        exerciseId: config.id,
        date: s.date,
        sets: s.sets,
        isDeload: !!s.isDeload,
        substitute: s.substitute,
        note: s.note,
        e1rm,
        highReps: e1rm !== undefined && !!s.highReps,
        unilateral: config.unilateral,
      }
    })
    .reverse()
}

/**
 * A lift's finished sessions on every day, newest first (SPEC §5.3, §6.9). Each exercise is
 * replayed on its own, so deloads and stacks stay per exercise, except a Linear group's (§6.10).
 */
export function liftTimeline(program: Program, sessions: Session[], name: string): TimelineEntry[] {
  const dayNames = new Map(program.days.map((d) => [d.id, d.name]))
  const dayOf = new Map(sessions.map((s) => [s.id, s.dayId && dayNames.get(s.dayId)]))
  return liftExercises(program, name)
    .flatMap((e) => exerciseTimeline(e, progressionHistory(program, sessions, e)))
    .map((entry) => ({ ...entry, dayName: dayOf.get(entry.sessionId) }))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || b.sessionId - a.sessionId)
}

/**
 * For each exercise in a lift's timeline that was ever logged in one session with others of the
 * lift, those others (SPEC §5.3). Read from what was logged, not the program's current days.
 */
export function loggedTogether(entries: TimelineEntry[]): Map<string, string[]> {
  const bySession = new Map<number, string[]>()
  for (const { sessionId, exerciseId } of entries)
    bySession.set(sessionId, [...(bySession.get(sessionId) ?? []), exerciseId])
  const partners = new Map<string, Set<string>>()
  for (const ids of bySession.values()) {
    if (ids.length < 2) continue
    for (const id of ids) {
      const others = partners.get(id) ?? new Set<string>()
      for (const other of ids) if (other !== id) others.add(other)
      partners.set(id, others)
    }
  }
  return new Map([...partners].map(([id, others]) => [id, [...others]]))
}

/**
 * `loggedTogether` as program exercises, archived ones included: each logged exercise with its
 * partners. Ids no longer in the program are dropped.
 */
export function loggedPartners(
  program: Program,
  entries: TimelineEntry[],
): Map<string, { exercise: ProgramExercise; others: ProgramExercise[] }> {
  return new Map(
    [...loggedTogether(entries)].flatMap(([id, otherIds]) => {
      const exercise = findExercise(program, id)
      if (!exercise) return []
      const others = otherIds.flatMap((other) => findExercise(program, other) ?? [])
      return [[id, { exercise, others }] as const]
    }),
  )
}
