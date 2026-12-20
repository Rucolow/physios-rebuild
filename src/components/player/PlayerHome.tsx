'use client'
import { useState, useEffect } from 'react'
import { cn } from '@/lib/cn'
import { Num } from '@/components/ui/Num'
import { DayMenu } from '@/components/menu/DayMenu'
import { Button } from '@/components/ui/Button'
import type { PlayerDay, PlayerDayItem } from '@/lib/playerDay'
import type { PlayerStage } from '@/lib/playerApp'

import { Activity, ArrowLeft, ArrowRight, ChevronRight } from 'lucide-react'
import { Brand, DateStamp } from '@/components/ui/Brand'

function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div className="track" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < done ? 'bg-gold-500' : ''} />
      ))}
    </div>
  )
}

export function PlayerHome({ token, name, day, stage }: { token: string; name: string; day: PlayerDay; stage: PlayerStage }) {
  const [items, setItems] = useState(day.items ?? [])
  const [page, setPage] = useState<'home' | 'finish' | 'report'>('home')
  const [sent, setSent] = useState(stage.condition.pain !== null && stage.condition.fatigue !== null)
  const [changed, setChanged] = useState(false)
  const done = items.filter((i) => i.done).length

  async function toggle(it: PlayerDayItem) {
    if (it.saving) return false
    setChanged(!it.done)
    const next = !it.done
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, done: next, saving: true, saveFailed: false } : x)))
    const res = await fetch(`/api/p/${token}/done`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId: it.id, done: next }),
    }).catch(() => null)
    setItems((prev) =>
      prev.map((x) => (x.id === it.id ? { ...x, done: res?.ok ? next : it.done, saving: false, saveFailed: !res?.ok } : x)),
    )
    return !!res?.ok
  }
  const complete = !!items.length && done === items.length && !items.some((i) => i.saving || i.saveFailed)
  function go(next: typeof page) {
    setPage(next)
  }
  useEffect(() => {
    if (complete && changed && page === 'home') {
      setChanged(false)
      setPage('finish')
    }
  }, [complete, changed, page])
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [page])

  return (
    <>
      <div hidden={page !== 'report'}>
        <div className="backbar">
          <button aria-label="戻る" onClick={() => go('home')}>
            <ArrowLeft />
          </button>
          今日の体調
        </div>
        <Report token={token} initial={stage.condition} date={day.date} onSent={() => setSent(true)} />
      </div>
      {page === 'finish' && (
        <section className="finish">
          <div className="stadium">
            <div className="split mast">
              <Brand />
              <button onClick={() => go('home')}>一覧に戻る</button>
            </div>
            <p className="stamp">SESSION COMPLETE</p>
            <h1>今日のメニューを完了</h1>
            <p className="finish-score">
              <span className="speed">{done}</span> <span className="speed">/ {items.length}</span>
            </p>
            <Progress done={done} total={items.length} />
          </div>
          <h2>おつかれさまでした、{name}さん。</h2>
          <p>{done} 種目の実施を記録しました。</p>
          {stage.ret && stage.ret.days > 0 && <p className="mt-8">全体練習への合流目安まで　あと {stage.ret.days} 日</p>}
          <Button className="race-action mt-10" variant="primary" onClick={() => go('report')}>
            {sent ? '今日の体調を確認する' : '今日の体調を報告する'}
            <ArrowRight size={20} />
          </Button>
        </section>
      )}
      {page === 'home' && (
        <div>
          <header className="split mast">
            <Brand />
            {name}
          </header>
          <div className="runner">
            <DateStamp date={day.date} />
            <h1>{day.rest ? '休みの日' : '今日のメニュー'}</h1>
            {!day.rest && items.length > 0 && (
              <>
                <p>
                  <span className="speed">{String(done).padStart(2, '0')}</span> <span className="speed">/ {items.length}</span>{' '}
                  種目完了
                </p>
                <strong>{day.focus}</strong>
                <Progress done={done} total={items.length} />
              </>
            )}
          </div>
          <button className="health-link" onClick={() => go('report')}>
            <Activity size={21} />
            今日の体調を報告<span>{sent ? '送信済み' : '未送信'}</span>
            <ChevronRight size={18} />
          </button>
          {day.rest || !items.length ? (
            <p className="py-6 text-navy-300">
              {day.rest
                ? '今日のメニューはありません。'
                : stage.episode
                  ? '今日のメニューはまだありません。'
                  : 'いま進めているリハビリはありません。'}
            </p>
          ) : (
            <DayMenu items={items} onToggle={toggle} checkable />
          )}
          {complete && (
            <button className="mt-6 text-gold-500" onClick={() => go('finish')}>
              完了画面を見る
            </button>
          )}
          {stage.episode && (
            <section className="paper mt-8">
              <h2 className="slash">復帰までの経過</h2>
              <p className="mt-3 text-center">
                {stage.ret
                  ? stage.ret.days > 0
                    ? `チーム合流まであと ${stage.ret.days} 日（${stage.ret.percent}%）`
                    : '合流目安日を迎えました'
                  : `受傷から ${stage.episode.week} 週目`}
              </p>
              <p className="mt-4 text-center text-sm text-navy-300">{stage.episode.label}</p>
              {stage.stage && (
                <div className="mt-6">
                  <div className="flex gap-1.5" aria-hidden="true">
                    {Array.from({ length: stage.stage.total }, (_, i) => (
                      <span
                        key={i}
                        className={cn(
                          'h-1.5 flex-1 rounded-pill',
                          i + 1 < stage.stage!.index
                            ? 'bg-emerald-400'
                            : i + 1 === stage.stage!.index
                              ? 'bg-gold-400'
                              : 'bg-layer-10',
                        )}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-3">
                    <p className="text-base font-bold text-gold-400">{stage.stage.name}</p>
                    <Num mono className="text-sm text-navy-400">
                      {stage.stage.index} / {stage.stage.total}
                    </Num>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </>
  )
}

const SCALE = [0, 1, 2, 3, 4, 5, 6]

/** 今日の報告。痛みと疲労を選び、ひとことを添えて送る */
function Report({
  token,
  initial,
  date,
  onSent,
}: {
  date: string
  onSent: () => void
  token: string
  initial: { pain: number | null; fatigue: number | null; comment: string | null }
}) {
  const [pain, setPain] = useState(initial.pain)
  const [fatigue, setFatigue] = useState(initial.fatigue)
  const [comment, setComment] = useState(initial.comment ?? '')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>(
    initial.pain !== null && initial.fatigue !== null ? 'sent' : 'idle',
  )
  const dirty = () => state === 'sent' && setState('idle')
  async function send() {
    setState('sending')
    const res = await fetch(`/api/p/${token}/condition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pain, fatigue, comment }),
    }).catch(() => null)
    if (res?.ok) onSent()
    setState(res?.ok ? 'sent' : 'error')
  }
  const Scale = ({
    title,
    value,
    set,
    none,
    severe,
  }: {
    title: string
    value: number | null
    set: (n: number) => void
    none: string
    severe: string
  }) => (
    <div>
      <p className="mb-2 text-sm font-bold text-white split">
        {title}
        <span className="text-gold-500">{value ?? '—'} / 6</span>
      </p>
      <div className="flex items-center justify-between gap-1" role="radiogroup" aria-label={title}>
        {SCALE.map((s) => (
          <button
            key={s}
            type="button"
            disabled={state === 'sending'}
            role="radio"
            aria-checked={value === s}
            onClick={() => {
              set(s)
              dirty()
            }}
            className={cn(
              'h-11 w-11 rounded-pill text-sm font-bold transition-colors duration-fast',
              value === s ? 'bg-gold-500 text-navy-900' : 'bg-layer-5 text-navy-300 hover:bg-layer-10 hover:text-white',
            )}
          >
            <Num>{s}</Num>
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between">
        <span className="text-2xs text-navy-500">{none}</span>
        <span className="text-2xs text-navy-500">{severe}</span>
      </div>
    </div>
  )
  return (
    <section className="condition">
      <DateStamp date={date} />
      <h2>今の調子を教えてください</h2>
      <Scale title="痛み" value={pain} set={setPain} none="痛みなし" severe="強い" />
      <Scale title="疲労" value={fatigue} set={setFatigue} none="疲れなし" severe="強い" />
      <div>
        <label htmlFor="report-comment" className="mb-2 block text-sm font-bold text-white">
          ひとこと　<small className="text-navy-400">任意</small>
        </label>
        <textarea
          disabled={state === 'sending'}
          id="report-comment"
          value={comment}
          onChange={(e) => {
            setComment(e.target.value)
            dirty()
          }}
          rows={3}
          className="w-full rounded-field border border-layer-10 bg-navy-900 px-3 py-2 text-sm text-white placeholder:text-navy-500 focus:border-gold-500 focus:outline-none"
          placeholder="気になることがあれば"
        />
      </div>
      <p className="text-center text-sm text-navy-300" role="status">
        {state === 'sent' ? '送信しました。変更すると再送できます。' : '担当トレーナーに届きます'}
      </p>
      <Button
        className="race-action"
        variant="primary"
        block
        size="lg"
        disabled={pain === null || fatigue === null || state === 'sending' || state === 'sent'}
        onClick={send}
      >
        {state === 'sending' ? '送っています…' : state === 'sent' ? '送りました' : '体調を送信する'}
      </Button>
      {state === 'error' && (
        <p role="alert" className="text-sm text-red-400">
          送れませんでした。もう一度お試しください。
        </p>
      )}
    </section>
  )
}
