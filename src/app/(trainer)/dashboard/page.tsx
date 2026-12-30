import Link from 'next/link'
import type { ReactNode } from 'react'
import { List, ListRow, Num } from '@/components/ui'
import { SIGNAL, type Signal } from '@/lib/design/signal'
import { requireTrainer } from '@/lib/auth'
import { loadDashboard, type DashboardSlot } from '@/lib/dashboard'
import { cn } from '@/lib/utils'

import { DateStamp } from '@/components/ui/Brand'
import { Participation } from '@/components/ui/Participation'
import { AudioLines, ChevronRight, ArrowUpRight } from 'lucide-react'

export default async function DashboardPage() {
  const trainer = await requireTrainer()
  const b = await loadDashboard(trainer)

  const review = b.todayReview + b.carried.review
  return (
    <main className="desk">
      <div className="split text-sm text-navy-300">
        <DateStamp date={b.today} />
        {b.team}
      </div>
      <h1>
        今日の確認{' '}
        <span className="text-gold-500">
          <span className="speed">{b.alerts.length + review}</span> 件
        </span>
      </h1>
      <div className="desk-grid">
        <div>
          {b.alerts.map((a) => (
            <Link
              className="paper attention"
              key={a.playerId}
              href={`/players/${a.playerId}${a.tone === 'act' ? '?tab=report' : ''}`}
            >
              <div className="flex items-center gap-4">
                <strong>{a.playerName}</strong>
                <b>{a.label}</b>
              </div>
              {a.note && <p className="break-words line-clamp-3">{a.note}</p>}
              <div className="split text-sm text-navy-400">
                {a.tone === 'act' ? '選手からの報告' : 'メニューの実施状況'}
                <span className="flex items-center gap-2 text-gold-500">
                  {a.tone === 'act' ? '報告を見る' : 'メニューを見る'}
                  <ArrowUpRight size={18} />
                </span>
              </div>
            </Link>
          ))}
          <Link className="paper draft-link" href="/digest">
            <AudioLines size={25} className="text-gold-500" />
            <div className="flex-1">
              <strong>下書き　{b.draftCount} 件</strong>
              <p>{review ? `${review} 件の確認が必要です` : 'ダイジェストを開く'}</p>
              {b.carried.total > 0 && (
                <p>
                  繰り越し {b.carried.total} 件（要確認 {b.carried.review} 件） {b.carried.oldest}〜
                </p>
              )}
            </div>
            <ChevronRight size={18} />
          </Link>
          <div className="split">
            <h2 className="slash">選手の状況</h2>
            <Link href="/players">名簿を見る</Link>
          </div>
          <Participation
            counts={[
              b.full,
              b.metrics.find((m) => m.id === 'limited')?.value ?? 0,
              b.metrics.find((m) => m.id === 'out')?.value ?? 0,
            ]}
          />
          {b.watching.map((w) => (
            <Link className="split py-3 text-sm" key={w.playerId} href={`/players/${w.playerId}`}>
              {w.playerName}
              <span>要観察 ・ 経過 {w.week} 週目</span>
            </Link>
          ))}
        </div>
        <div className="space-y-8">
          <section className="space-y-3">
            <div className="split">
              <h2 className="slash">今日の予定</h2>
              <Link href="/team">チーム</Link>
            </div>
            {b.slots.length === 0 ? (
              <p className="text-sm text-navy-400">本日の予定はありません</p>
            ) : (
              <List className="schedule">
                {b.slots.map((s) => (
                  <SlotRow key={s.id} slot={s} />
                ))}
              </List>
            )}
          </section>

          {b.nextMatch && (
            <p>
              次節まで {b.nextMatch.days} 日　{b.nextMatch.note}
            </p>
          )}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-white">本日のメニュー配信</h2>
            <List>
              <ListRow variant="completed" className="opacity-100">
                <span className="min-w-0 flex-1 text-sm text-navy-300">
                  <Num>{b.menuDelivered}</Num> 名に配信済み ・ 実施状況は各選手の「メニュー」で確認
                </span>
                <StateWord tone="none">済</StateWord>
              </ListRow>
              {b.menuGaps.map((g) => (
                <Link key={g.playerId} href={`/players/${g.playerId}`} className="block focus-visible:bg-layer-10">
                  <ListRow variant="interactive">
                    <span className="min-w-0 flex-1 text-sm text-white">{g.playerName}</span>
                    {g.kind === 'menu_row_not_set' ? (
                      <StateWord gold>未指定</StateWord>
                    ) : (
                      <StateWord tone="watch">プロトコル未設定</StateWord>
                    )}
                  </ListRow>
                </Link>
              ))}
            </List>
          </section>
        </div>
      </div>
    </main>
  )
}

function StateWord({ tone, gold, children }: { tone?: Signal; gold?: boolean; children: ReactNode }) {
  return (
    <span
      className={cn('w-col-state shrink-0 text-right text-2xs font-bold', gold ? 'text-gold-400' : SIGNAL[tone ?? 'none'].text)}
    >
      {children}
    </span>
  )
}

function SlotRow({ slot }: { slot: DashboardSlot }) {
  if (slot.state === 'past') {
    return (
      <ListRow variant="completed" className="opacity-100">
        <Num mono className="w-16 shrink-0 text-sm text-navy-400">
          {slot.time}
        </Num>
        <span className="min-w-0 flex-1 text-sm text-navy-400">{slot.title}</span>
        <StateWord tone="none">済</StateWord>
      </ListRow>
    )
  }
  if (slot.state === 'next') {
    return (
      <ListRow variant="current">
        <Num mono className={slot.time.includes(':') ? 'speed shrink-0 text-white' : 'text-sm shrink-0 text-white'}>
          {slot.time}
        </Num>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-white">{slot.title}</span>
          {slot.detail && <span className="block text-2xs text-navy-400">{slot.detail}</span>}
        </span>
        <StateWord gold>次</StateWord>
      </ListRow>
    )
  }
  return (
    <ListRow variant="standard">
      <Num mono className="w-16 shrink-0 text-sm text-navy-200">
        {slot.time}
      </Num>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-navy-100">{slot.title}</span>
        {slot.detail && <span className="block text-2xs text-navy-400">{slot.detail}</span>}
      </span>
      <span className="w-col-state shrink-0" aria-hidden="true" />
    </ListRow>
  )
}
