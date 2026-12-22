import 'server-only'
import type { Delivery } from './prescribe'
import { playerDay } from './playerDay'
import { adminDb } from '@/lib/supabase/server'
import { daysBetween, weekSince } from '@/lib/date'
import { calculateRejoin } from '@/lib/rejoin'

export interface PlayerStage {
  today: string
  episode: null | { label: string; week: number }
  /** 復帰見込み（トレーナーが決めた日）。無ければ null */
  ret: null | { days: number; percent: number }
  participation: 'full' | 'limited' | 'out' | null
  stage: null | { index: number; total: number; name: string; next: string | null }
  guidance: string | null
  stopped: string[]
  condition: {
    revision: string | null
    reviewed: boolean | null
    pain: number | null
    fatigue: number | null
    comment: string | null
  }
}

interface Snapshot {
  name: string
  guidance: string | null
  selected: Delivery
  rx: Parameters<typeof playerDay>[1]
  rows: { id: string; period_raw: string }[]
  cond: { updated_at: string; pain_score: number; fatigue: number; comment: string | null } | null
  events: { reviewed_at: string | null; stopped_item: string | null }[]
  eps: Parameters<typeof calculateRejoin>[0]
  steps: Parameters<typeof calculateRejoin>[1]
}

// Link validity, trainer-local day, prescription and report share one transaction.
export async function loadPlayerHome(token: string) {
  const { data } = await adminDb().rpc('rehab_home', { p_token: token }).throwOnError()
  if (!data) return null
  const { name, guidance, selected, rx, rows, cond, events, eps, steps } = data as Snapshot
  const today = selected.target_on
  const day = playerDay(selected, rx)
  const rejoin = calculateRejoin(eps, steps, today)
  let stage: PlayerStage['stage'] = null
  const ep = selected.injured && selected.label ? { injured_on: selected.injured, label: selected.label } : null
  if (selected.proto) {
    const i = (rows ?? []).findIndex((r) => r.id === selected.period_id)
    if (rows && i >= 0)
      stage = { index: i + 1, total: rows.length, name: rows[i].period_raw, next: rows[i + 1]?.period_raw ?? null }
  }
  let ret: PlayerStage['ret'] = null
  const r = rejoin.get(selected.player_id)
  if (ep && r?.fullOn) {
    const span = Math.max(1, daysBetween(ep.injured_on, r.fullOn))
    ret = {
      days: daysBetween(today, r.fullOn),
      percent: Math.round(Math.min(1, Math.max(0, daysBetween(ep.injured_on, today) / span)) * 100),
    }
  }
  const status: PlayerStage = {
    today,
    episode: ep ? { label: ep.label, week: weekSince(ep.injured_on, today) } : null,
    ret,
    participation: r ? r.status : 'full',
    stage,
    guidance,
    stopped: events.flatMap((e) => (e.stopped_item ? [e.stopped_item] : [])),
    condition: {
      revision: cond?.updated_at ?? null,
      reviewed: events.length ? !!events[0]?.reviewed_at : null,
      pain: cond?.pain_score ?? null,
      fatigue: cond?.fatigue ?? null,
      comment: cond?.comment ?? null,
    },
  }
  return { name, day, stage: status }
}
