import { revalidatePath } from 'next/cache'
import { assertOwnPlayer, requireTrainer } from '@/lib/auth'
import { adminDb } from '@/lib/supabase/server'
import { localTime } from '@/lib/date'
import { randomBytes } from 'node:crypto'

async function rotate(id: string, previous: string) {
  'use server'
  const trainer = await requireTrainer()
  await assertOwnPlayer(trainer.id, id)
  const { error } = await adminDb()
    .from('player')
    .update({ share_token: randomBytes(24).toString('base64url') })
    .eq('id', id)
    .eq('trainer_id', trainer.id)
    .eq('share_token', previous)
    .select('id')
    .single()
  if (error) throw new Error('再発行できません。画面を更新してください。')
  revalidatePath('/players/' + id)
}

export function RotateLink({ id, token }: { id: string; token: string }) {
  return (
    <details className="mt-3 text-sm text-navy-200">
      <summary className="cursor-pointer py-3">紛失・誤送信時に再発行</summary>
      <p>現在のリンクはすぐに無効になります。新しいリンクを本人だけに渡してください。</p>
      <form action={rotate.bind(null, id, token)}>
        <button className="min-h-11 text-gold-400">旧リンクを無効にして再発行</button>
      </form>
    </details>
  )
}

async function acknowledge(id: string, event: string) {
  'use server'
  const trainer = await requireTrainer()
  await assertOwnPlayer(trainer.id, id)
  const { error } = await adminDb()
    .from('player_report_event')
    .update({ reviewed_at: new Date().toISOString() })
    .eq('player_id', id)
    .eq('id', event)
    .is('reviewed_at', null)
  if (error) throw new Error('確認を保存できませんでした。')
  revalidatePath('/players/' + id)
  revalidatePath('/dashboard')
}

export async function ReportHistory({ id }: { id: string }) {
  const trainer = await requireTrainer()
  await assertOwnPlayer(trainer.id, id)
  const query = () =>
    adminDb().from('player_report_event').select('*').eq('player_id', id).order('recorded_at', { ascending: false })
  const [recent, unread] = await Promise.all([query().limit(100), query().is('reviewed_at', null).eq('legacy', false)])
  const error = recent.error || unread.error
  const data = Array.from(new Map([...(unread.data ?? []), ...(recent.data ?? [])].map((e) => [e.id, e])).values())
  if (error) return <p role="alert">送信履歴を取得できませんでした。再読み込みしてください。</p>
  if (!data.length) return null
  return (
    <section className="paper mb-5 space-y-3">
      <h2 className="slash">送信ごとの報告</h2>
      <p className="text-sm text-navy-200">未確認と最新100件。集計は日ごとの最終値。</p>
      {data.map((event) => (
        <article className="border-t border-layer-10 pt-3 text-sm" key={event.id}>
          <strong>
            {event.reported_on}　{localTime(trainer.time_zone, event.recorded_at)}　痛み {event.pain_score}／6　疲労{' '}
            {event.fatigue}／6
          </strong>
          {event.consult && <p className="text-gold-400">相談希望</p>}
          {event.exercise_name && (
            <p>
              途中終了　{event.exercise_name}　{event.sets_done !== null && event.sets_done + 'セット実施'}
            </p>
          )}
          <p className="whitespace-pre-wrap break-words">{event.comment}</p>
          {event.legacy ? (
            '前回の記録'
          ) : event.reviewed_at ? (
            '確認済み'
          ) : (
            <form action={acknowledge.bind(null, id, event.id)}>
              <button className="min-h-11 font-bold text-gold-400">確認済みにする</button>
            </form>
          )}
        </article>
      ))}
    </section>
  )
}
