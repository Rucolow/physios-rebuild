'use client'
import { DateStamp } from '@/components/ui/Brand'
import { Button } from '@/components/ui/Button'
import type { PlayerDay } from '@/lib/playerDay'
import type { useReport } from './useReport'

function Scale({
  title,
  value,
  none,
  set,
  disabled,
}: {
  title: string
  value: number | null
  none: string
  set: (n: number) => void
  disabled: boolean
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-bold text-white split">
        {title}
        <span className="text-gold-500">{value ?? '—'} / 6</span>
      </p>
      <div className="flex justify-between gap-1" role="radiogroup" aria-label={title}>
        {[0, 1, 2, 3, 4, 5, 6].map((s) => (
          <label key={s} className="score-choice">
            <input
              className="sr-only"
              type="radio"
              disabled={disabled}
              name={title}
              aria-label={String(s)}
              checked={value === s}
              onChange={() => set(s)}
            />
            <span>{s}</span>
          </label>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-navy-300">
        <span>{none}</span>
        <span>強い</span>
      </div>
    </div>
  )
}
export function Report({
  day,
  guidance,
  form,
  onStop,
}: {
  day: PlayerDay
  guidance: string | null
  form: ReturnType<typeof useReport>
  onStop: (id: string) => void
}) {
  const { saved, draft, edit, dirty, state, busy, stale } = form
  const item = day.items?.find((i) => i.id === draft.itemId)
  const sent = !!saved.revision && !dirty
  const invalid = draft.sets !== '' && !/^\d{1,3}$/.test(draft.sets)
  return (
    <section className="condition">
      <DateStamp date={day.date} />
      <h2>今の調子を教えてください</h2>
      {item && (
        <aside className="paper mb-5 space-y-3">
          <strong>途中で終了　{item.name}</strong>
          <label className="flex items-center justify-between gap-2">
            実施セット数（任意）
            <input
              className="w-20 rounded-field bg-navy-900 p-2"
              inputMode="numeric"
              maxLength={3}
              value={draft.sets}
              disabled={busy || !!stale}
              onChange={(e) => edit({ sets: e.target.value })}
            />
          </label>
          {invalid && <p role="alert">0〜999の整数で入力してください。</p>}
          <button className="text-gold-400" disabled={busy || !!stale} onClick={() => edit({ itemId: null, sets: '' })}>
            中断の指定を外す
          </button>
        </aside>
      )}
      <Scale
        title="痛み"
        value={draft.pain}
        set={(pain) => edit({ pain })}
        none="痛みなし"
        disabled={busy || !!stale}
      />
      <Scale
        title="疲労"
        value={draft.fatigue}
        set={(fatigue) => edit({ fatigue })}
        none="疲れなし"
        disabled={busy || !!stale}
      />
      <div>
        <label htmlFor="report-comment" className="block font-bold text-white">
          ひとこと　
          <small className="text-navy-300">
            任意　{draft.comment.length > 1000 ? '文字数超過' : '残り' + (1000 - draft.comment.length) + '文字'}
          </small>
        </label>
        <textarea
          id="report-comment"
          className="w-full rounded-field border border-layer-10 px-3 py-2 text-white"
          disabled={busy || !!stale}
          value={draft.comment}
          onChange={(e) => edit({ comment: e.target.value })}
          rows={3}
          placeholder="気になることがあれば"
        />
        {draft.comment.length > 1000 && <p role="alert">1000文字以内にしてください。末尾も確認してください。</p>}
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input
          className="h-5 w-5"
          type="checkbox"
          checked={draft.consult}
          disabled={busy || !!stale}
          onChange={(e) => edit({ consult: e.target.checked })}
        />
        担当トレーナーに相談したい
      </label>
      <p className="text-sm text-navy-200 whitespace-pre-wrap break-words">
        {guidance || '後から確認します。急ぎの相談は直接ご連絡ください。'}
      </p>
      <p className="text-center text-sm text-navy-200" role="status">
        {sent
          ? saved.reviewed === null
            ? '前回の送信済み記録'
            : saved.reviewed
              ? '担当者が確認しました'
              : '送信済み・担当者の確認待ち'
          : saved.revision
            ? '前回送信　痛み ' + saved.pain + '／6 ・ 疲労 ' + saved.fatigue + '／6'
            : '担当トレーナーに届きます'}
      </p>
      {state === 'error' && (
        <p role="alert" className="mb-3 text-red-400">
          送信を確認できません。入力はこの画面に残っています。
        </p>
      )}
      <Button
        className="race-action"
        variant="primary"
        block
        size="lg"
        disabled={
          !!stale ||
          invalid ||
          draft.comment.length > 1000 ||
          draft.pain === null ||
          draft.fatigue === null ||
          busy ||
          sent
        }
        onClick={async () => {
          if ((await form.send()) && item) onStop(item.id)
        }}
      >
        {busy
          ? '送っています…'
          : sent
            ? '送りました'
            : state === 'error'
              ? '再送する'
              : item
                ? '途中終了と体調を送る'
                : saved.revision
                  ? '今日の報告を更新'
                  : '体調を送信する'}
      </Button>
      <p className="mt-3 text-sm text-navy-300">同日の再送も履歴に残り、集計には最後の報告が使われます。</p>
      {dirty && !busy && (
        <button
          className="mt-3 min-h-11 text-sm text-gold-400"
          onClick={() => {
            if (confirm('未送信の入力を取り消しますか？')) form.discard()
          }}
        >
          未送信の入力を取り消す
        </button>
      )}
    </section>
  )
}
