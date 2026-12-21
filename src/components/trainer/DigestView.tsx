'use client'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Modal } from '@/components/ui/Modal'
import { Check, Pause, Play, CircleCheck } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/Button'
import { Num } from '@/components/ui/Num'
import { StateWord } from '@/components/ui/StateWord'
import { confirmAction, reprocessAction } from '@/app/(trainer)/digest/actions'
import type { InterpretedSegment } from '@/lib/llm/interpret'
import type { DraftAnswer } from '@/lib/confirm'

const ANSWERS_KEY = 'physios:digest-answers'
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`

export interface DigestItem {
  id: string
  kind: 'karte' | 'injury' | 'menu_row' | 'schedule'
  status: 'pending' | 'confirmed' | 'rejected'
  carried: boolean
  localDate: string
  time: string
  playerId: string | null
  playerName: string | null
  reason: 'player' | 'protocol' | 'menu_row' | 'schedule' | null
  seg: InterpretedSegment
  audioUrl: string | null
  answer: DraftAnswer | null
}

export interface DigestContext {
  today: string
  timeZone: string
  players: { id: string; name: string }[]
  protocols: { id: string; title: string }[]
  rows: Record<string, { id: string; row_index: number; week_hint: number | null; period_raw: string }[]>
  episodes: Record<string, { protocolId: string | null; label: string; week: number; currentRowId: string | null }>
}

interface Props {
  dateLabel: { full: string; wd: string }
  pending: DigestItem[]
  resolved: DigestItem[]
  failed: { id: string; time: string; audioUrl: string | null; silent?: boolean; typed?: boolean; missingAudio?: boolean }[]
  ctx: DigestContext
  /** 見本の表示。確定を押しても書かない */
  preview?: boolean
}

/** 答えの初期値。AI が言葉から読んだもの（話した時期・一人に決まった選手）だけを入れる */
function initialAnswer(it: DigestItem, ctx: DigestContext): DraftAnswer {
  const a: DraftAnswer = { action: 'confirm' }
  if (it.kind === 'menu_row' && it.playerId && it.seg.menu_row_index != null) {
    const ep = ctx.episodes[it.playerId]
    const row = ep?.protocolId ? ctx.rows[ep.protocolId]?.find((r) => r.row_index === it.seg.menu_row_index) : undefined
    if (row) a.menu_row_id = row.id
  }
  if (it.kind === 'injury') {
    if (it.seg.protocol_candidates.length === 1) a.protocol_id = it.seg.protocol_candidates[0]
    a.injured_on = it.seg.injured_on ?? it.localDate
  }
  return a
}

/** 復帰の話で、その選手に進行中の怪我があるとき。復帰にするかを答えてもらう */
function asksReturn(it: DigestItem, a: DraftAnswer | undefined, ctx: DigestContext): boolean {
  const playerId = a?.player_id ?? it.playerId
  return it.kind === 'karte' && !!it.seg.returned && !!playerId && !!ctx.episodes[playerId]
}

function unanswered(it: DigestItem, a: DraftAnswer | undefined, ctx: DigestContext): boolean {
  if (!a) return true
  if (a.action === 'reject') return false
  if (!it.playerId && !a.player_id && it.kind !== 'schedule') return true
  if (asksReturn(it, a, ctx)) return a.close_episode === undefined
  if (it.kind === 'injury') return !a.protocol_id || !a.menu_row_id
  if (it.kind === 'menu_row') return !a.menu_row_id
  if (it.kind === 'schedule') return !a.accept_schedule
  return false
}

export function DigestView({ dateLabel, pending, resolved, failed, ctx, preview }: Props) {
  const router = useRouter()
  const [answers, setAnswers] = useState<Record<string, DraftAnswer>>(() =>
    Object.fromEntries(pending.map((it) => [it.id, initialAnswer(it, ctx)])),
  )
  const [review, setReview] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [busy, start] = useTransition()

  // 画面を開いた後に入った下書きには答えがまだ無いので、初期値から始める
  const answerOf = (it: DigestItem) => answers[it.id] ?? initialAnswer(it, ctx)
  const set = (it: DigestItem, patch: Partial<DraftAnswer>) =>
    setAnswers((prev) => ({ ...prev, [it.id]: { ...(prev[it.id] ?? initialAnswer(it, ctx)), ...patch } }))

  // 答えは記録するまで端末に残す（途中で画面を離れたり読み込み直したりしても消えないように）
  const restored = useRef(false)
  useEffect(() => {
    if (preview) return
    try {
      const saved = JSON.parse(window.localStorage.getItem(ANSWERS_KEY) ?? '{}') as Record<string, DraftAnswer>
      const ids = new Set(pending.map((it) => it.id))
      const keep = Object.fromEntries(Object.entries(saved).filter(([id]) => ids.has(id)))
      if (Object.keys(keep).length) setAnswers((prev) => ({ ...prev, ...keep }))
    } catch {}
    restored.current = true
    // 開いたときに一度だけ読む
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (preview || !restored.current) return
    try {
      window.localStorage.setItem(ANSWERS_KEY, JSON.stringify(answers))
    } catch {}
  }, [answers, preview])

  const needs = pending.filter((it) => it.reason !== null || asksReturn(it, answerOf(it), ctx))
  const open = pending.filter((it) => unanswered(it, answerOf(it), ctx))
  const ready = pending.length - open.length
  const carried = pending.filter((it) => it.carried).length

  function jumpToOpen() {
    const first = open[0]
    if (first) document.getElementById(`draft-${first.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const batch = pending.filter((it) => !unanswered(it, answerOf(it), ctx))
  const records = batch.filter((it) => answerOf(it).action !== 'reject')
  const onlyNotes = records.length > 0 && records.every((it) => it.kind === 'karte')
  function confirm() {
    setReview(false)
    if (ready === 0) {
      jumpToOpen()
      return
    }
    setResult(null)
    if (preview) {
      setResult('見本の画面なので記録はしません。')
      return
    }
    start(async () => {
      const r = await confirmAction(Object.fromEntries(batch.map((it) => [it.id, answerOf(it)])))
      if (r.ok) {
        setResult(
          (r.confirmed || !r.rejected ? `${r.confirmed} 件を記録しました。` : `${r.rejected} 件を記録しないことにしました。`) +
            (r.prescriptions ? `明日のメニューを ${r.prescriptions} 人分組みました。` : '') +
            (r.left ? `残り ${r.left} 件。` : ''),
        )
        router.refresh()
      } else setResult(r.message)
    })
  }

  return (
    <main className="digest px-5 py-4 md:px-6 md:py-8">
      <div className="mx-auto max-w-read space-y-6 pb-40">
        <section>
          <div className="split">
            <h1>
              下書き <span className="text-gold-500">{pending.length} 件</span>
            </h1>
            <span className="text-sm text-navy-300">
              {dateLabel.full.slice(5)}（{dateLabel.wd[0]}）
            </span>
          </div>
          {!pending.length && (
            <p className="mt-3 text-navy-300">
              {resolved.length ? '今日の記録は確定しました。' : 'まだ今日の記録はありません。'}
            </p>
          )}
        </section>
        <Modal
          open={review}
          onOpenChange={setReview}
          title="記録内容の確認"
          placement="review"
          closeLabel="編集に戻る"
          busy={busy}
          footer={
            <Button variant="primary" className="race-action" disabled={busy || !ready} onClick={confirm}>
              {onlyNotes && batch.length === records.length
                ? `${records.length} 件をカルテに記録`
                : `${batch.length} 件の処理を確定`}
              <Check size={20} />
            </Button>
          }
        >
          <div className="summary-list">
            <div className="split">
              <h2>記録する {records.length} 件</h2>
              <span>{dateLabel.full.slice(5)}</span>
            </div>
            {batch.map((it) => {
              const a = answerOf(it)
              const name = ctx.players.find((p) => p.id === (a.player_id ?? it.playerId))?.name ?? it.playerName ?? '日程'
              const row = Object.values(ctx.rows)
                .flat()
                .find((r) => r.id === a.menu_row_id)
              return (
                <section key={it.id} className="paper">
                  <div className="split">
                    <span className="initial">{name[0]}</span>
                    <b className="flex-1">{name}</b>
                    {a.action === 'reject' ? <strong>記録しない</strong> : <CircleCheck className="text-emerald-400" />}
                  </div>
                  <p>{a.summary ?? it.seg.summary}</p>
                  {a.action !== 'reject' && (
                    <>
                      {it.kind === 'schedule' && it.seg.kickoff_at && (
                        <p>
                          {formatKickoff(it.seg.kickoff_at, ctx.timeZone)}　{it.seg.schedule_note}
                        </p>
                      )}
                      {a.protocol_id && (
                        <p>
                          {ctx.protocols.find((p) => p.id === a.protocol_id)?.title}　{a.injured_on}
                        </p>
                      )}
                      {row && <p>{row.period_raw}</p>}
                      {a.close_episode !== undefined && <p>{a.close_episode ? '復帰にする' : '復帰にしない'}</p>}
                      {a.player_id && !it.playerId && <p className="text-emerald-400">名簿の「{name}」で確認済み</p>}
                    </>
                  )}
                </section>
              )
            })}
            {onlyNotes && (
              <>
                <h3 className="slash">保存先</h3>
                <p>各選手のカルテに記録します。名前と本文に誤りがあれば、戻って編集してください。</p>
              </>
            )}
            {!!open.length && <p>未回答の {open.length} 件は保留します。</p>}
          </div>
        </Modal>

        {result && pending.length === 0 && (
          <p role="status" className="rounded-field border border-layer-10 bg-layer-5 px-4 py-3 text-sm text-navy-100">
            {result}
          </p>
        )}

        {carried > 0 && (
          <div className="flex w-full items-center gap-3 rounded-field border border-gold-500/30 bg-gold-500/10 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white">前の日の下書きが残っています</p>
              <p className="text-2xs text-navy-300">
                <Num>{carried}</Num> 件。日付の付いた行です。今日の分と一緒に記録できます。
              </p>
            </div>
          </div>
        )}

        {pending.length > 0 && (
          <section className="drafts">
            {pending.map((it) => (
              <Row key={it.id} it={it} a={answerOf(it)} ctx={ctx} onChange={(p) => set(it, p)} />
            ))}
          </section>
        )}

        {failed.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-base font-bold text-white">処理できなかったメモ</h2>
            <div className="glass overflow-hidden rounded-card border border-layer-10 divide-y divide-layer-5">
              {failed.map((m) => (
                <div key={m.id} className="flex items-center gap-4 px-5 py-3">
                  <span className="min-w-11 shrink-0 font-mono text-sm text-navy-400 nums">{m.time}</span>
                  <p className="min-w-0 flex-1 text-sm text-navy-200">
                    {m.missingAudio
                      ? '音声を保存できませんでした。録音した画面に残っていれば再送してください。'
                      : m.silent
                        ? '声が入っていませんでした。7 日たつと消えます。'
                        : m.typed
                          ? '文のメモを記録にできませんでした。'
                          : '文字起こしか解釈に失敗しました。'}
                  </p>
                  {m.audioUrl && !m.silent && <AudioButton url={m.audioUrl} start={0} />}
                  {!m.silent && !m.missingAudio && <RetryButton memoId={m.id} />}
                </div>
              ))}
            </div>
          </section>
        )}

        {resolved.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-base font-bold text-white">記録済み</h2>
            <div className="glass overflow-hidden rounded-card border border-layer-10 divide-y divide-layer-5">
              {resolved.map((it) => (
                <div key={it.id} className="flex items-start gap-4 px-5 py-4">
                  <span className="w-11 shrink-0 pt-0.5 font-mono text-sm text-navy-500 nums">{it.time}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-navy-400">{it.playerName ?? '日程'}</p>
                    <p className="mt-1 text-sm text-navy-500">{it.answer?.summary ?? it.seg.summary}</p>
                  </div>
                  <StateWord tone="none">{it.status === 'confirmed' ? '確定済み' : '記録しない'}</StateWord>
                </div>
              ))}
            </div>
          </section>
        )}

        <p className={pending.length ? 'sr-only' : 'text-center text-2xs text-navy-500'}>
          カルテは「選手」から選手名を選び、「カルテ」で確認できます。
        </p>
      </div>

      {pending.length > 0 && (
        <div className="digest-action fixed inset-x-0 bottom-above-nav z-header md:left-rail border-t border-layer-5 glass px-4 py-3">
          <div className="mx-auto flex max-w-read items-center gap-4">
            <button
              type="button"
              onClick={jumpToOpen}
              className="min-w-0 flex-1 text-left text-2xs text-navy-400"
              aria-live="polite"
            >
              {result ?? <>{open.length ? `未回答の ${open.length} 件は保留します` : `要確認 ${needs.length} 件は回答済み`}</>}
            </button>
            <Button variant="primary" size="md" disabled={busy} onClick={() => (ready ? setReview(true) : jumpToOpen())}>
              {busy
                ? '記録しています'
                : ready === 0
                  ? '次の要確認へ'
                  : open.length
                    ? `${ready} 件を確認する`
                    : '記録内容を確認する'}
            </Button>
          </div>
        </div>
      )}
    </main>
  )
}

function Row({
  it,
  a,
  ctx,
  onChange,
}: {
  it: DigestItem
  a: DraftAnswer
  ctx: DigestContext
  onChange: (p: Partial<DraftAnswer>) => void
}) {
  const playerId = a.player_id ?? it.playerId
  const playerName = playerId ? (ctx.players.find((p) => p.id === playerId)?.name ?? null) : null
  const rejected = a.action === 'reject'
  const isOpen = unanswered(it, a, ctx)
  const returnable = asksReturn(it, a, ctx)
  // 読むだけの行は道具をしまっておき、本文を押したときだけ出す（10 行あっても読み物として読めるように）
  const [tools, setTools] = useState(false)
  const [editing, setEditing] = useState(false)
  const summary = a.summary ?? it.seg.summary
  const showTools = it.reason !== null || returnable || tools || rejected || it.kind === 'karte'

  const title =
    it.kind === 'schedule'
      ? '試合の日程の変更'
      : it.kind === 'injury'
        ? `${playerName ?? '選手'} の新しい怪我`
        : it.kind === 'menu_row'
          ? `${playerName ?? '選手'} のメニューの時期`
          : (playerName ?? 'どの選手ですか')

  return (
    <div id={`draft-${it.id}`} className={cn('paper scroll-mt-20', rejected && 'bg-layer-3')}>
      <span className={cn('w-11 shrink-0 pt-0.5 font-mono text-sm nums', rejected ? 'text-navy-500' : 'text-navy-400')}>
        {it.carried && <span className="block text-2xs text-gold-400">{md(it.localDate)}</span>}
        {it.time}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <p className={cn('min-w-0 flex-1 text-sm', rejected ? 'text-navy-400' : 'font-bold text-white')}>{title}</p>
          {rejected ? (
            <StateWord tone="none">記録しない</StateWord>
          ) : it.reason || returnable ? (
            <StateWord tone={isOpen ? 'watch' : 'none'}>{isOpen ? '要確認' : '回答済み'}</StateWord>
          ) : a.summary !== undefined ? (
            <StateWord tone="none">直した</StateWord>
          ) : (
            <span className="text-sm text-emerald-400">記録可能</span>
          )}
        </div>
        {!rejected && !it.playerId && it.kind !== 'schedule' && (
          <div className="choose-player">
            <PlayerChoice it={it} a={a} ctx={ctx} onChange={onChange} />
            <p>保存する要点</p>
          </div>
        )}
        {editing ? (
          <div className="mt-2 space-y-2">
            <textarea
              autoFocus
              defaultValue={summary}
              rows={3}
              onBlur={(e) => {
                const v = e.target.value.trim()
                onChange({ summary: v && v !== it.seg.summary ? v : undefined })
                setEditing(false)
              }}
              className="w-full rounded-field border border-gold-500 bg-layer-5 p-3 text-sm text-white focus:outline-none"
            />
            <p className="text-2xs text-navy-500">枠の外を押すと直したものが残ります。</p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => (it.kind === 'karte' && !rejected ? setEditing(true) : setTools((v) => !v))}
            aria-expanded={it.kind === 'karte' ? undefined : showTools}
            className={cn('mt-1 block w-full text-left text-sm', rejected ? 'text-navy-500' : 'text-navy-200')}
          >
            {summary}
          </button>
        )}
        {it.seg.alert && !rejected && (
          <p className="mt-2 flex items-start gap-2 text-sm text-navy-200">
            <StateWord tone="act" className="pt-0.5">
              注意
            </StateWord>
            {it.seg.alert}
          </p>
        )}

        {!rejected && (
          <div className="mt-3 space-y-3 empty:hidden">
            {returnable && playerId && (
              <div className="space-y-2">
                <p className="text-2xs font-medium text-navy-300">復帰にしますか（{ctx.episodes[playerId].label}）</p>
                <div className="flex flex-wrap gap-2">
                  <Choice selected={a.close_episode === true} onClick={() => onChange({ close_episode: true })}>
                    復帰にする
                  </Choice>
                  <Choice selected={a.close_episode === false} onClick={() => onChange({ close_episode: false })}>
                    まだ続ける
                  </Choice>
                </div>
              </div>
            )}
            {it.kind === 'menu_row' && playerId && <RowChoice playerId={playerId} a={a} ctx={ctx} onChange={onChange} />}
            {it.kind === 'injury' && <InjuryChoice it={it} a={a} ctx={ctx} onChange={onChange} />}
            {it.kind === 'schedule' && it.seg.kickoff_at && (
              <div className="space-y-2">
                <p className="text-sm text-navy-200">
                  新しい日時 <Num className="font-bold text-white">{formatKickoff(it.seg.kickoff_at, ctx.timeZone)}</Num>
                  {it.seg.schedule_note ? `・${it.seg.schedule_note}` : ''}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Choice selected={!!a.accept_schedule} onClick={() => onChange({ accept_schedule: true })}>
                    この日時にする
                  </Choice>
                  <Choice selected={false} onClick={() => onChange({ action: 'reject' })}>
                    変えない
                  </Choice>
                </div>
              </div>
            )}
          </div>
        )}

        {showTools && !editing && (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {it.audioUrl && <AudioButton url={it.audioUrl} start={it.seg.start_sec ?? 0} />}
            {!rejected && it.kind === 'karte' && (
              <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
                編集
              </Button>
            )}
            {rejected ? (
              <Button variant="ghost" size="sm" onClick={() => onChange({ action: 'confirm' })}>
                記録に戻す
              </Button>
            ) : it.kind === 'schedule' ? null : (
              <Button variant="ghost" size="sm" onClick={() => onChange({ action: 'reject' })}>
                記録しない
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function formatKickoff(iso: string, timeZone: string) {
  const d = new Date(iso)
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone,
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

function Choice({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-8 items-center gap-1.5 rounded-pill border px-3 py-1 text-left text-2xs font-bold transition-colors duration-fast',
        selected
          ? 'border-layer-10 bg-layer-20 text-white'
          : 'border-layer-10 bg-layer-5 text-navy-300 hover:bg-layer-10 hover:text-white',
      )}
    >
      {selected && <Check size={14} aria-hidden="true" />}
      {children}
    </button>
  )
}

function PlayerChoice({
  it,
  a,
  ctx,
  onChange,
}: {
  it: DigestItem
  a: DraftAnswer
  ctx: DigestContext
  onChange: (p: Partial<DraftAnswer>) => void
}) {
  const candidates = it.seg.candidates.length ? it.seg.candidates : []
  const others = ctx.players.filter((p) => !candidates.includes(p.id))
  return (
    <div className="space-y-2">
      <p className="text-2xs font-medium text-navy-300">{it.seg.player_basis || '名簿から選択'}</p>
      <div className="flex flex-wrap gap-2">
        {candidates.map((id) => (
          <Choice key={id} selected={a.player_id === id} onClick={() => onChange({ player_id: id })}>
            {ctx.players.find((p) => p.id === id)?.name ?? '—'}
          </Choice>
        ))}
        {others.length > 0 && (
          <select
            aria-label="ほかの選手"
            value={a.player_id && !candidates.includes(a.player_id) ? a.player_id : ''}
            onChange={(e) => onChange({ player_id: e.target.value || undefined })}
            className="h-8 rounded-pill border border-layer-10 bg-layer-5 px-3 text-2xs font-bold text-navy-300"
          >
            <option value="">ほかの選手を探す</option>
            {others.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  )
}

function RowList({
  protocolId,
  a,
  ctx,
  currentRowId,
  onChange,
}: {
  protocolId: string
  a: DraftAnswer
  ctx: DigestContext
  currentRowId: string | null
  onChange: (p: Partial<DraftAnswer>) => void
}) {
  const rows = ctx.rows[protocolId] ?? []
  return (
    <div className="flex flex-wrap gap-2">
      {rows.map((r) => (
        <Choice key={r.id} selected={a.menu_row_id === r.id} onClick={() => onChange({ menu_row_id: r.id })}>
          <span>{r.period_raw}</span>
          {r.id === currentRowId && <span className="font-normal text-navy-400">いま</span>}
        </Choice>
      ))}
    </div>
  )
}

function rowName(ctx: DigestContext, protocolId: string, rowId: string | null) {
  return rowId ? (ctx.rows[protocolId]?.find((r) => r.id === rowId)?.period_raw ?? null) : null
}

function RowChoice({
  playerId,
  a,
  ctx,
  onChange,
}: {
  playerId: string
  a: DraftAnswer
  ctx: DigestContext
  onChange: (p: Partial<DraftAnswer>) => void
}) {
  const ep = ctx.episodes[playerId]
  if (!ep?.protocolId)
    return <p className="text-sm text-navy-400">この選手には進行中の怪我がありません。記録しないを選んでください。</p>
  return (
    <div className="space-y-2">
      <p className="text-2xs font-medium text-navy-300">
        {ep.label}・受傷から <Num>{ep.week}</Num> 週目
      </p>
      <p className="text-sm text-navy-200">
        いま <span className="text-white">{rowName(ctx, ep.protocolId, ep.currentRowId) ?? '未指定'}</span>
        {' → '}明日から{' '}
        <span className="font-bold text-white">{rowName(ctx, ep.protocolId, a.menu_row_id ?? null) ?? '（選んでください）'}</span>
      </p>
      <RowList protocolId={ep.protocolId} a={a} ctx={ctx} currentRowId={ep.currentRowId} onChange={onChange} />
    </div>
  )
}

function InjuryChoice({
  it,
  a,
  ctx,
  onChange,
}: {
  it: DigestItem
  a: DraftAnswer
  ctx: DigestContext
  onChange: (p: Partial<DraftAnswer>) => void
}) {
  const cands = it.seg.protocol_candidates
  const list = cands.length ? ctx.protocols.filter((p) => cands.includes(p.id)) : []
  const others = ctx.protocols.filter((p) => !cands.includes(p.id))
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <p className="text-2xs font-medium text-navy-300">プロトコル</p>
        <div className="flex flex-wrap gap-2">
          {list.map((p) => (
            <Choice
              key={p.id}
              selected={a.protocol_id === p.id}
              onClick={() => onChange({ protocol_id: p.id, menu_row_id: undefined })}
            >
              {p.title}
            </Choice>
          ))}
          <select
            aria-label="ほかのプロトコル"
            value={a.protocol_id && !cands.includes(a.protocol_id) ? a.protocol_id : ''}
            onChange={(e) => onChange({ protocol_id: e.target.value || undefined, menu_row_id: undefined })}
            className="h-8 max-w-full rounded-pill border border-layer-10 bg-layer-5 px-3 text-2xs font-bold text-navy-300"
          >
            <option value="">ほかのプロトコル</option>
            {others.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className="flex flex-col items-start gap-2">
        <span className="text-2xs font-medium text-navy-300">受傷日</span>
        <input
          type="date"
          value={a.injured_on ?? ''}
          max={ctx.today}
          onChange={(e) => onChange({ injured_on: e.target.value })}
          className="h-8 rounded-field border border-layer-10 bg-layer-5 px-3 text-2xs text-white nums"
        />
      </label>
      {a.protocol_id && (
        <div className="space-y-2">
          <p className="text-2xs font-medium text-navy-300">明日からの時期</p>
          <RowList protocolId={a.protocol_id} a={a} ctx={ctx} currentRowId={null} onChange={onChange} />
        </div>
      )}
    </div>
  )
}

function AudioButton({ url, start }: { url: string; start: number }) {
  const ref = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const label = useMemo(() => `${Math.floor(start / 60)}:${String(Math.floor(start % 60)).padStart(2, '0')}`, [start])
  function toggle() {
    if (!ref.current) {
      ref.current = new Audio(url)
      ref.current.onended = () => setPlaying(false)
    }
    const el = ref.current
    if (playing) {
      el.pause()
      setPlaying(false)
    } else {
      el.currentTime = start
      void el.play()
      setPlaying(true)
    }
  }
  return (
    <Button variant="ghost" size="sm" onClick={toggle}>
      {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
      元音声 <Num>{label}</Num>
    </Button>
  )
}

function RetryButton({ memoId }: { memoId: string }) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        onClick={() =>
          start(async () => {
            const r = await reprocessAction(memoId)
            setMsg(r.ok ? null : r.message)
            router.refresh()
          })
        }
      >
        {busy ? 'やり直し中' : 'やり直す'}
      </Button>
      {msg && <p className="text-2xs text-navy-400">{msg}</p>}
    </div>
  )
}
