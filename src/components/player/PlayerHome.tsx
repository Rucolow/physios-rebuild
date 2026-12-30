'use client'
import { dailyHero } from '@/lib/dailyHero'
import photos from '@/lib/dailyPhotos.json'
import type { CSSProperties } from 'react'
import { ThemePicker } from '@/components/ui/Theme'
import { useState, useEffect, useRef } from 'react'
import { Report } from './Report'
import { useReport } from './useReport'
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

export function PlayerHome({
  token,
  name,
  day,
  stage,
}: {
  token: string
  name: string
  day: PlayerDay
  stage: PlayerStage
}) {
  const photo = dailyHero(day.today, photos)
  const [items, setItems] = useState(day.items ?? [])
  const [page, setPage] = useState<'home' | 'finish' | 'report'>('home')
  const form = useReport(token, day, stage.condition)
  const sent = !!form.saved.revision && !form.dirty
  const [stopped, setStopped] = useState(stage.stopped)
  const [undo, setUndo] = useState('')
  const [offline, setOffline] = useState(false)

  const pending = items.some((i) => i.saving)
  const failed = items.filter((i) => i.saveFailed)
  const next = items.find((i) => !i.done && !stopped.includes(i.id))
  const unsafe = pending || failed.length > 0 || form.dirty
  const editing = useRef(unsafe)
  editing.current = unsafe
  const latest = useRef(0)
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(''), 6000)
    return () => clearTimeout(t)
  }, [undo])
  useEffect(() => {
    const pop = () => setPage(history.state?.fieldPage === 'report' ? 'report' : 'home')
    pop()
    const warn = (e: BeforeUnloadEvent) => {
      if (editing.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('popstate', pop)
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('popstate', pop)
      window.removeEventListener('beforeunload', warn)
    }
  }, [])
  useEffect(() => {
    let active = true
    async function check() {
      if (document.hidden || pending || form.busy) return
      const version = latest.current
      try {
        const r = await fetch('/api/p/' + token + '/condition', { cache: 'no-store' })
        if (!active || version !== latest.current) return
        if (r.status === 404) {
          form.setStale('このリンクは使えません。担当者に再発行を依頼してください。')
          return
        }
        if (!r.ok) throw new Error()
        const data = await r.json()
        if (!active || version !== latest.current) return
        setOffline(false)
        const changed =
          data.date !== day.date ||
          data.menu !== day.menu ||
          data.revision !== form.saved.revision ||
          JSON.stringify(data.items) !== JSON.stringify(items.map((i) => [i.id, i.done]))
        if (changed) {
          if (!editing.current) location.reload()
          else
            form.setStale(
              '日付、メニューまたは記録が変わりました。未送信の内容を確認してから最新の画面を開いてください。',
            )
        } else if (data.reviewed !== form.saved.reviewed) form.setSaved({ ...form.saved, reviewed: data.reviewed })
      } catch {
        if (active) setOffline(true)
      }
    }
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) void check()
    }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', restore)
    window.addEventListener('online', check)
    const timer = setInterval(check, 300000)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
      window.removeEventListener('pageshow', restore)
    }
  }, [day.date, day.menu, token, items, form.saved, form.busy, pending])
  function jump(id: string) {
    const el = document.getElementById('move-' + id)
    el?.scrollIntoView({ block: 'center' })
    el?.querySelector('button')?.focus({ preventScroll: true })
  }
  const [changed, setChanged] = useState(false)
  const done = items.filter((i) => i.done).length

  async function toggle(it: PlayerDayItem) {
    if (it.saving || form.stale || form.busy) return false
    if (form.draft.itemId === it.id && !it.done) {
      go('report')
      return false
    }
    latest.current++
    setChanged(!it.done)
    const next = !it.done
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, saving: true, saveFailed: false } : x)))
    const res = await fetch(`/api/p/${token}/done`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId: it.id, done: next, date: day.date, menu: day.menu }),
    }).catch(() => null)
    if (res?.status === 409 || res?.status === 404)
      form.setStale('メニューの日付またはリンクが変わりました。最新の画面を開いてください。')
    if (res?.ok) setUndo(next ? it.id : '')
    setItems((prev) =>
      prev.map((x) =>
        x.id === it.id ? { ...x, done: res?.ok ? next : it.done, saving: false, saveFailed: !res?.ok } : x,
      ),
    )
    return !!res?.ok
  }
  const complete = !!items.length && done === items.length && !items.some((i) => i.saving || i.saveFailed)
  function go(next: typeof page) {
    if (next === 'report' && history.state?.fieldPage !== 'report')
      history.pushState({ fieldPage: 'report' }, '', location.href)
    if (next === 'home' && history.state?.fieldPage === 'report') {
      history.back()
      return
    }
    setPage(next)
  }
  useEffect(() => {
    if (complete && changed && page === 'home' && !form.dirty) {
      setChanged(false)
      setPage('finish')
    }
  }, [complete, changed, page, form.dirty])
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [page])

  return (
    <>
      {form.stale && (
        <aside role="alert" className="paper my-4 space-y-3">
          <p>{form.stale}</p>
          <button
            className="text-gold-400"
            onClick={() => {
              if (!unsafe || confirm('未送信の内容を確認しましたか？古い画面の変更は送信されません。')) {
                form.discard()
                editing.current = false
                location.reload()
              }
            }}
          >
            最新の画面を開く
          </button>
        </aside>
      )}
      {offline && <p role="alert">最新の状態を確認できません。通信環境を確認してください。</p>}
      {/* Keep editable controls out of the initial HTML. Browser input helpers can
          modify them before hydration. The draft lives in useReport across views. */}
      {page === 'report' && (
        <div>
          <div className="backbar">
            <button aria-label="戻る" onClick={() => go('home')}>
              <ArrowLeft />
            </button>
            今日の体調
          </div>
          <Report
            day={day}
            guidance={stage.guidance}
            form={form}
            onStop={(id) => {
              setStopped((prev) => [...prev, id])
              setItems((prev) => prev.map((i) => (i.id === id ? { ...i, done: false, saveFailed: false } : i)))
            }}
          />
        </div>
      )}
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
          {stage.ret && stage.ret.days > 0 && (
            <p className="mt-8">全体練習への合流目安まで　あと {stage.ret.days} 日</p>
          )}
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
            <span className="min-w-0 truncate">{name}</span>
            <ThemePicker />
          </header>
          <div
            className={photo ? 'runner daily-photo' : 'runner'}
            style={photo ? ({
              '--daily-photo': `url("${photo}")`,
              '--daily-avif': `url("${photo.replace(/\.webp$/, '.avif')}")`,
            } as CSSProperties) : undefined}
          >
            <DateStamp date={day.date} />
            <h1>{day.rest ? '休みの日' : '今日のメニュー'}</h1>
            {!day.rest && items.length > 0 && (
              <>
                <p>
                  <span className="speed">{String(done).padStart(2, '0')}</span>{' '}
                  <span className="speed">/ {items.length}</span> 種目完了
                </p>
                <strong>{day.focus}</strong>
                <Progress done={done} total={items.length} />
              </>
            )}
          </div>
          <button className="health-link" data-error={form.state === 'error'} onClick={() => go('report')}>
            <Activity size={21} />
            今日の体調を報告
            <span>
              {form.state === 'error'
                ? '送信失敗・再送'
                : form.busy
                  ? '送信中'
                  : form.dirty
                    ? '変更未送信'
                    : sent
                      ? form.saved.reviewed === null
                        ? '送信済み'
                        : form.saved.reviewed
                          ? '確認済み'
                          : '送信済み・確認待ち'
                      : '未送信'}
            </span>
            <ChevronRight size={18} />
          </button>
          {failed.length > 0 && (
            <button role="alert" className="min-h-11 text-red-400" onClick={() => jump(failed[0].id)}>
              未保存 {failed.length}件・確認する
            </button>
          )}
          {next && items.indexOf(next) > 3 && (
            <button className="min-h-11 w-full text-left font-bold text-gold-400" onClick={() => jump(next.id)}>
              続きから　{items.indexOf(next) + 1} / {items.length}　{next.name}
            </button>
          )}
          {stopped.length > 0 && (
            <p className="py-2 text-sm text-navy-200">途中終了の報告を送信済みです。実施した種目のみ完了に含めます。</p>
          )}
          {day.rest || !items.length ? (
            <p className="py-6 text-navy-300">
              {day.rest
                ? '今日のメニューはありません。'
                : stage.episode
                  ? day.menu
                    ? '今の時期に登録された種目はありません。'
                    : day.starts && day.starts > day.today
                      ? `${Number(day.starts.slice(5, 7))}月${Number(day.starts.slice(8))}日から開始予定です。`
                      : '担当者が時期を確定すると、ここに表示されます。'
                  : 'いま進めているリハビリはありません。'}
              <span className="mt-2 block">予定と違う場合は担当者にご確認ください。</span>
            </p>
          ) : (
            <>
              <div className="field-tools text-sm" role="status">
                {pending ? (
                  '保存中…'
                ) : undo && items.some((i) => i.id === undo && i.done) ? (
                  <button className="min-h-11 text-gold-400" onClick={() => toggle(items.find((i) => i.id === undo)!)}>
                    直前の完了を取り消す
                  </button>
                ) : done === 0 ? (
                  '種目名で動画・説明　左の丸で完了'
                ) : (
                  ''
                )}
              </div>
              <DayMenu
                items={items}
                onToggle={toggle}
                checkable
                stopped={stopped}
                onStop={(it) => {
                  if (form.busy || form.stale) return false
                  if (form.draft.itemId && form.draft.itemId !== it.id && !confirm('報告中の中断種目を変更しますか？'))
                    return false
                  form.edit({ itemId: it.id, sets: '', consult: true })
                  go('report')
                  return true
                }}
              />
            </>
          )}
          <details className="mt-6 text-sm text-navy-200">
            <summary className="cursor-pointer py-3">使い方・担当者への連絡</summary>
            <p>ご本人の氏名と日付を確認してください。リンクは転送せず、紛失時は担当者へ再発行を依頼してください。</p>
            <p className="mt-2">
              種目名で動画・説明、左の丸で完了と取り消し。途中で終える時は種目の詳細から体調と理由を送れます。体調は練習前後や変化があった時に報告できます。
            </p>
            <p className="mt-2 whitespace-pre-wrap break-words">
              {stage.guidance ||
                '報告は担当トレーナーが確認します。急ぎの相談やメニューが想定と違う時は直接連絡してください。'}
            </p>
          </details>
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
                    ? `合流目安まであと ${stage.ret.days} 日（期間の${stage.ret.percent}%経過）`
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
