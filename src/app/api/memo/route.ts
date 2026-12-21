import { NextResponse } from 'next/server'
import { currentTrainer } from '@/lib/auth'
import { memoRequest, receipt } from '@/lib/memoDelivery'
import { ingestMemo } from '@/lib/memo'

// 2 分の録音（複数の選手）で 35 秒かかった（2026-11-19）。解釈が長引いても切れないよう、上限を広く取る
export const maxDuration = 300

export async function POST(req: Request) {
  const trainer = await currentTrainer()
  if (!trainer) return NextResponse.json({ message: 'ログインしてください。' }, { status: 401 })
  const form = await req.formData()
  const request = memoRequest(form, trainer.id)
  if (!request) return NextResponse.json({ message: 'ログイン中のアカウントを確認してください。' }, { status: 409 })
  const audio = form.get('audio')
  const text = form.get('text')
  try {
    const r =
      audio instanceof Blob
        ? await ingestMemo(trainer, { kind: 'voice', audio: await audio.arrayBuffer(), mimeType: audio.type }, request.id)
        : typeof text === 'string' && text.trim()
          ? await ingestMemo(trainer, { kind: 'text', text }, request.id)
          : null
    if (!r) return NextResponse.json({ message: '録音の音声を読み込めませんでした。' }, { status: 400 })
    if ('uploadFailed' in r) {
      return NextResponse.json({ message: '音声を保存できませんでした。' }, { status: 503 })
    }
    if ('received' in r && typeof r.received === 'string') {
      return NextResponse.json({ received: true, message: receipt(r.received) }, { status: r.received === 'failed' ? 500 : 200 })
    }
    return NextResponse.json({
      received: true,
      message: r.drafts ? `下書きを ${r.drafts} 件作成しました。` : '記録にする内容は見つかりませんでした。',
      drafts: r.drafts,
    })
  } catch (e) {
    console.error(e)
    return NextResponse.json(
      { message: 'メモの保存を確認できませんでした。' },
      { status: 500 },
    )
  }
}
