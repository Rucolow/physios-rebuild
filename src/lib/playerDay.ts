import 'server-only'
import { adminDb } from '@/lib/supabase/server'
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


export const ITEMS_SELECT =
  'items:prescription_item(id, column_label, category_label, sort_order, done_at, exercise:exercise_id(name, start_position, movement, focus_points, default_sets_raw, default_reps_raw, default_rest_raw, default_load_raw, video_url))'

/** トレーナーの画面用。選手の画面と同じ列に trainer_note を足す */
export const TRAINER_ITEMS_SELECT =
  'items:prescription_item(id, column_label, category_label, sort_order, done_at, exercise:exercise_id(name, start_position, movement, focus_points, default_sets_raw, default_reps_raw, default_rest_raw, default_load_raw, video_url, trainer_note))'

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
      videoUrl: i.exercise.video_url,
      ...(i.exercise.trainer_note !== undefined ? { trainerNote: i.exercise.trainer_note } : {}),
      done: !!i.done_at,
    }))
}

export async function loadPlayerDay(selected: Delivery, today: string): Promise<PlayerDay> {
  const { data: rx } = selected.menu
    ? await adminDb().from('prescription')
        .select(`id, is_rest_day, row:menu_row_id(period_raw), ${ITEMS_SELECT}`)
        .eq('id', selected.menu).eq('player_id', selected.player_id).single().throwOnError()
    : { data: null }
  const period = (rx?.row as unknown as { period_raw: string } | null)?.period_raw ?? null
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
