import 'server-only'
import { motionUrl } from '@/lib/motion'
import { weekSince } from '@/lib/date'
import type { Delivery } from '@/lib/prescribe'

export interface PlayerDayItem {
  id: string
  name: string
  column: string
  category: string
  startPosition: string | null
  movement: string | null
  focus: string[]
  sets: string | null
  reps: string | null
  rest: string | null
  load: string | null
  videoUrl: string | null
  /** トレーナー向けのメモ（目的など）。選手の画面の読み込みでは取らない */
  trainerNote?: string | null
  done: boolean
  saving?: boolean
  saveFailed?: boolean
}

export interface PlayerDay {
  starts?: string | null
  menu: string | null
  date: string
  today: string
  canMoveForward: boolean
  episode: null | { label: string; week: number; period: string | null }
  rest: boolean
  /** その日の中心（「下半身メイン」など） */
  focus: string | null
  items: PlayerDayItem[] | null
}


type Ex = { name: string; start_position: string | null; movement: string | null; focus_points: unknown; default_sets_raw: string | null; default_reps_raw: string | null; default_rest_raw: string | null; default_load_raw: string | null; video_url: string | null; trainer_note?: string | null }

/** 処方の種目を、画面に出す形にする */
export function toItems(raw: unknown): PlayerDayItem[] {
  return (raw as { id: string; column_label: string; category_label: string; sort_order: number; done_at: string | null; exercise: Ex }[])
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((i) => ({
      id: i.id,
      name: i.exercise.name,
      column: i.column_label,
      category: i.category_label,
      startPosition: i.exercise.start_position,
      movement: i.exercise.movement,
      focus: Array.isArray(i.exercise.focus_points) ? (i.exercise.focus_points as string[]) : [],
      sets: i.exercise.default_sets_raw,
      reps: i.exercise.default_reps_raw,
      rest: i.exercise.default_rest_raw,
      load: i.exercise.default_load_raw,
      videoUrl: motionUrl(i.exercise.video_url),
      ...(i.exercise.trainer_note !== undefined ? { trainerNote: i.exercise.trainer_note } : {}),
      done: !!i.done_at,
    }))
}

export function playerDay(selected: Delivery, rx: {
  id: string; is_rest_day: boolean; items: unknown[]; period: string | null
} | null): PlayerDay {
  const today = selected.target_on
  const period = rx?.period ?? null
  return {
    menu: rx?.id ?? null,
    starts: selected.starts,
    date: today,
    today,
    canMoveForward: true,
    episode: selected.label && selected.injured
      ? { label: selected.label, week: weekSince(selected.injured, today), period }
      : null,
    rest: !!rx?.is_rest_day,
    focus: selected.focus,
    items: rx ? toItems(rx.items) : null,
  }
}
