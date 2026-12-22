'use server'
import { revalidatePath } from 'next/cache'
import { requireTrainer } from '@/lib/auth'
import { confirmDigest, ConfirmError, type DraftAnswer, type DigestPlan } from '@/lib/confirm'
import { reprocessMemo } from '@/lib/memo'

export async function confirmAction(answers: Record<string, DraftAnswer>, reviewed: DigestPlan | null) {
  const trainer = await requireTrainer()
  try {
    const r = await confirmDigest(trainer, answers, reviewed)
    if (reviewed) revalidatePath('/digest')
    return { ok: true as const, ...r }
  } catch (e) {
    if (e instanceof ConfirmError) return { ok: false as const, message: e.message }
    console.error(e)
    return { ok: false as const, message: '処理結果を確認できません。下書きを更新して確認してください。' }
  }
}

export async function reprocessAction(memoId: string) {
  const trainer = await requireTrainer()
  try {
    const r = await reprocessMemo(trainer, memoId)
    revalidatePath('/digest')
    return { ok: true as const, ...r }
  } catch (e) {
    console.error(e)
    revalidatePath('/digest')
    return { ok: false as const, message: 'もう一度失敗しました。音声は残っています。' }
  }
}
