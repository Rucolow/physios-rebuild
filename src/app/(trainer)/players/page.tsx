import Link from 'next/link'
import { requireTrainer } from '@/lib/auth'
import { adminDb } from '@/lib/supabase/server'
import { personName } from '@/lib/format/name'
import { daysBetween, localDate, weekSince } from '@/lib/date'
import { playerStates } from '@/lib/team'
import { cn } from '@/lib/cn'
import { AddPlayer } from '@/components/trainer/AddPlayer'
import { PlayerList, type PlayerRow } from '@/components/trainer/PlayerList'

export const dynamic = 'force-dynamic'

type Row = PlayerRow

export default async function PlayersPage({ searchParams }: { searchParams: Promise<{ q?: string; team?: string }> }) {
  const trainer = await requireTrainer()
  const { q = '', team = '' } = await searchParams
  const db = adminDb()
  const today = localDate(trainer.time_zone)
  const [{ data: players }, { data: teams }, { data: eps }] = await Promise.all([
    db
      .from('player')
      .select('id, family_name, given_name, aliases, team, team_id, is_fictional')
      .eq('trainer_id', trainer.id)
      .eq('is_active', true)
      .order('family_name'),
    db.from('team').select('id, name').eq('trainer_id', trainer.id).order('sort_order').order('created_at'),
    db
      .from('injury_episode')
      .select('player_id, label, injured_on, player!inner(trainer_id)')
      .eq('status', 'active')
      .eq('player.trainer_id', trainer.id),
  ])
  const st = await playerStates((players ?? []).map((p) => p.id), today)
  const rows: (Row & { teamId: string | null })[] = (players ?? []).map((p) => {
    const s = st.status.get(p.id)
    const mine = (eps ?? []).filter((e) => e.player_id === p.id)
    const ret = s?.expected_return ? daysBetween(today, s.expected_return) : null
    return {
      id: p.id,
      teamId: p.team_id,
      name: personName(p.family_name, p.given_name),
      meta:
        [
          p.team,
          ...mine.map((e) => `${e.label} ・ ${weekSince(e.injured_on, today)}週目`),
          s?.restriction,
          p.is_fictional ? '架空' : null,
        ]
          .filter(Boolean)
          .join(' ・ ') || '進行中の怪我なし',
      status: (s?.status as Row['status']) ?? null,
      watching: st.watching.has(p.id),
      right: ret === null ? null : ret > 0 ? `あと ${ret} 日` : ret === 0 ? '本日' : `${-ret} 日超過`,
      urgent: ret !== null && ret <= 7,
      text: [
        p.family_name,
        p.given_name,
        `${p.family_name}${p.given_name}`,
        ...(p.aliases ?? []),
        p.team ?? '',
        ...mine.map((e) => e.label),
      ].join(' '),
    }
  })
  const href = (t: string) => {
    const p = new URLSearchParams()
    if (t) p.set('team', t)
    if (q) p.set('q', q)
    return `/players${p.size ? `?${p}` : ''}`
  }

  return (
    <main className="roster mx-auto max-w-read px-5 py-4">
      <div className="split">
        <h1>
          選手 <small>{rows.filter((r) => !team || r.teamId === team).length} 人</small>
        </h1>
        <AddPlayer defaultTeam={(players ?? []).find((p) => !p.is_fictional && p.team)?.team ?? ''} />
      </div>
      {(teams ?? []).length > 1 && (
        <div className="flex flex-wrap gap-2">
          {[{ id: '', name: '全チーム' }, ...(teams ?? [])].map((t) => (
            <Link
              key={t.id}
              href={href(t.id)}
              aria-current={team === t.id ? 'page' : undefined}
              className={cn(
                'rounded-pill border px-3 py-1.5 text-2xs font-bold',
                team === t.id ? 'border-gold-500 bg-gold-500/15 text-gold-300' : 'border-layer-10 text-navy-300 hover:text-white',
              )}
            >
              {t.name}
            </Link>
          ))}
        </div>
      )}
      <PlayerList
        key={team}
        rows={rows.filter((r) => !team || r.teamId === team)}
        initialQuery={q}
        empty="まだ選手がいません。「選手を追加」から足してください。"
      />
    </main>
  )
}
