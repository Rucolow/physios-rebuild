import 'server-only'
import { adminDb } from '@/lib/supabase/server'

export type Delivery = {
  player_id: string
  target_on: string
  episode: string | null
  menu: string | null
  starts: string | null
  injured: string | null
  label: string | null
  proto: string | null
  period_id: string | null
  focus: string | null
}

// One transaction per request. The same selector is used when recording a set.
export async function ensureDays(trainer: string, players: string[], dates: string[]): Promise<Delivery[]> {
  if (!players.length) return []
  const { data, error } = await adminDb().rpc('rehab_days', {
    p_trainer: trainer, p_players: players, p_dates: dates,
  })
  if (error) throw error
  return data
}
