import 'server-only'
import { adminDb } from '@/lib/supabase/server'
import type { Trainer } from '@/lib/auth'

export interface DraftAnswer {
  action: 'confirm' | 'reject'
  player_id?: string
  episode_id?: string
  protocol_id?: string
  menu_row_id?: string
  injured_on?: string
  /** 日程の変更を反映するか（要確認の答え） */
  accept_schedule?: boolean
  /** 読み返して直した一行 */
  summary?: string
  /** 復帰の話に対する答え。true なら怪我を復帰にして故障者リストから外す */
  close_episode?: boolean
}

export class ConfirmError extends Error {}

export interface DigestPlan {
  day: string
  confirmed: number
  rejected: number
  left: number
  menus: {
    player: string
    name: string
    label: string
    injured: string
    period: string | null
    rest: boolean | null
    items: { id: string; name: string; sets: string | null; reps: string | null; rest: string | null; load: string | null }[]
  }[]
}

// A missing review is a dry run. The database recomputes everything from the
// trainer's pending drafts and compares it with the preview before committing.
export async function confirmDigest(trainer: Trainer, answers: Record<string, DraftAnswer>, reviewed: DigestPlan | null) {
  const { data, error } = await adminDb().rpc('rehab_digest', { tid: trainer.id, answers, reviewed })
  if (error?.code === 'P0001') throw new ConfirmError(error.message)
  if (error) throw error
  return data as DigestPlan
}
