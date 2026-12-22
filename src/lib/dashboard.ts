import 'server-only'
import { playerStates } from '@/lib/team'
import { adminDb } from '@/lib/supabase/server'
import { addDays, daysBetween, eventTime, jaDate, localDate, weekSince } from '@/lib/date'
import { personName } from '@/lib/format/name'
import { activeEpisodes } from '@/lib/roster'
import { ensureDays } from '@/lib/prescribe'
import type { Trainer } from '@/lib/auth'
import type { Signal } from '@/lib/design/signal'

export interface DashboardAlert {
  playerId: string
  playerName: string
  note: string | null
  tone: Signal
  label: string
}

export interface DashboardSlot {
  id: string
  time: string
  title: string
  detail: string | null
  state: 'past' | 'next' | 'later'
}

export interface DashboardData {
  today: string
  team: string
  draftCount: number
  full: number
  date: string
  weekday: string
  metrics: { id: string; label: string; value: number; unit: string; tone: Signal | null }[]
  nextMatch: null | { days: number; note: string }
  /** 前の日までに確定しなかった下書き */
  carried: { total: number; review: number; oldest: string | null }
  /** 今日の下書きで答えが要るもの */
  todayReview: number
  alerts: DashboardAlert[]
  watching: { playerId: string; playerName: string; week: number }[]
  slots: DashboardSlot[]
  menuDelivered: number
  menuGaps: { playerId: string; playerName: string; kind: 'menu_row_not_set' | 'no_protocol' }[]
}

const KIND_LABEL = { match: '試合', training: 'チーム練習', off: 'オフ' } as const

/** ダッシュボードの材料。数字と状態は全てデータからその場で出す */
export async function loadDashboard(trainer: Trainer): Promise<DashboardData> {
  const db = adminDb()
  const tz = trainer.time_zone
  const today = localDate(tz)
  const yesterday = addDays(today, -1)
  const eps = await activeEpisodes(trainer.id)
  // 今日のメニューがまだ無ければ組む（確定した時期から決まるので、いつ組んでも同じ）
  const selected = await ensureDays(trainer.id, [...new Set(eps.map(e => e.player_id))], [today])

  const { data: players } = await db
    .from('player')
    .select('id, family_name, given_name, team_id')
    .eq('trainer_id', trainer.id)
    .eq('is_active', true)
    .order('family_name')
  const ids = (players ?? []).map((p) => p.id).concat(['00000000-0000-0000-0000-000000000000'])
  const nameOf = new Map((players ?? []).map((p) => [p.id, personName(p.family_name, p.given_name)]))

  const { data: teams } = await db.from('team').select('id, name').eq('trainer_id', trainer.id)
  const teamIds = (teams ?? []).map((t) => t.id).concat(['00000000-0000-0000-0000-000000000000'])
  const teamName = new Map((teams ?? []).map((t) => [t.id, t.name]))

  const [st, { data: watch }, { data: drafts }, { data: events }, { data: rx }, { data: reports }] = await Promise.all([
    playerStates(
      (players ?? []).map((p) => p.id),
      today,
    ),
    db.from('watch_period').select('player_id, added_at').in('player_id', ids).is('released_at', null),
    db
      .from('draft')
      .select('local_date, confirm_reason, answer')
      .eq('trainer_id', trainer.id)
      .eq('status', 'pending')
      .lte('local_date', today),
    db
      .from('team_event')
      .select('id, team_id, kind, starts_at, opponent, home_away, venue, note')
      .in('team_id', teamIds)
      .is('replaced_by', null)
      .gte('starts_at', `${addDays(today, -1)}T00:00:00Z`)
      .order('starts_at'),
    db
      .from('prescription')
      .select('id, player_id, target_on, is_rest_day, items:prescription_item(done_at)')
      .in('player_id', ids)
      .in('target_on', [today, yesterday]),
    db
      .from('condition_report')
      .select('player_id, reported_on, pain_score, comment')
      .in('player_id', ids)
      .gte('reported_on', addDays(today, -2)),
  ])

  const count = (s: string) => [...st.status.values()].filter((x) => x.status === s).length
  const needsAnswer = (d: { confirm_reason: string | null; answer: unknown }) => d.confirm_reason !== null && d.answer === null
  const carriedRows = (drafts ?? []).filter((d) => d.local_date < today)
  const todayRows = (drafts ?? []).filter((d) => d.local_date === today)
  const reviewTotal = (drafts ?? []).filter(needsAnswer).length

  // 次の試合（全チーム）
  const nowIso = new Date().toISOString()
  const match = (events ?? []).find((e) => {
    if (e.kind !== 'match') return false
    // 時刻未定の試合は当日中も表示する。
    return e.starts_at >= nowIso || (localDate(tz, new Date(e.starts_at)) === today && !eventTime(e.starts_at, tz))
  })
  const nextMatch = match
    ? {
        days: daysBetween(today, localDate(tz, new Date(match.starts_at))),
        note: [
          (() => {
            const d = jaDate(localDate(tz, new Date(match.starts_at)))
            return `${d.md}（${d.wd.charAt(0)}）`
          })(),
          match.opponent ? `vs ${match.opponent}` : null,
          (teams ?? []).length > 1 ? teamName.get(match.team_id) : null,
        ]
          .filter(Boolean)
          .join(' '),
      }
    : null

  // 本日の予定（全チーム）
  const todays = (events ?? []).filter((e) => localDate(tz, new Date(e.starts_at)) === today)
  const nextIdx = todays.findIndex((e) => e.starts_at >= nowIso)
  const slots: DashboardSlot[] = todays.map((e, i) => ({
    id: e.id,
    time: e.kind === 'off' ? '—' : (eventTime(e.starts_at, tz) ?? '時刻未定'),
    title: e.kind === 'match' ? `vs ${e.opponent ?? '相手未定'}` : KIND_LABEL[e.kind as keyof typeof KIND_LABEL],
    detail:
      [
        (teams ?? []).length > 1 ? teamName.get(e.team_id) : null,
        e.venue,
        e.home_away === 'home' ? 'Home' : e.home_away === 'away' ? 'Away' : null,
        e.note,
      ]
        .filter(Boolean)
        .join(' ・ ') || null,
    state: e.starts_at < nowIso && e.kind !== 'off' && eventTime(e.starts_at, tz) ? 'past' : i === nextIdx ? 'next' : 'later',
  }))

  // 近況報告: 昨日のメニューが全部は済んでいない、痛みが上がった
  const alerts: DashboardAlert[] = []
  const { data: inbox,error:inboxError }=await db.from('player_report_event')
    .select('player_id,consult,exercise_name,pain_score,comment')
    .in('player_id',ids).eq('legacy',false).is('reviewed_at',null)
    .order('consult',{ascending:false}).order('recorded_at',{ascending:false})
  if(inboxError)throw new Error('未確認の報告を取得できませんでした')
  for (const p of players ?? []) {
    const y = (rx ?? []).find((r) => r.player_id === p.id && r.target_on === yesterday && !r.is_rest_day)
    const items = (y?.items ?? []) as { done_at: string | null }[]
    const reps = (reports ?? [])
      .filter((r) => r.player_id === p.id && r.pain_score !== null)
      .sort((a, b) => a.reported_on.localeCompare(b.reported_on))
    const last = reps.at(-1)
    const prev = reps.at(-2)
    const unread=inbox.filter(e=>e.player_id===p.id)
    if(unread.length){
      const urgent=unread.find(e=>e.exercise_name)||unread[0]
      const reason=urgent.exercise_name?'途中終了・':urgent.consult?'相談・':''
      alerts.push({playerId:p.id,playerName:nameOf.get(p.id)!,note:['痛み '+urgent.pain_score+'／6',urgent.exercise_name,urgent.comment].filter(Boolean).join('　'),tone:'act',label:reason+'未確認 '+unread.length+'件'})
    }
    if(unread.length) continue
    if (last && prev && (last.pain_score ?? 0) > (prev.pain_score ?? 0)) {
      alerts.push({
        playerId: p.id,
        playerName: nameOf.get(p.id)!,
        note: last.comment,
        tone: 'act',
        label: `痛み ${prev.pain_score}→${last.pain_score}`,
      })
    } else if (items.length > 0) {
      const done = items.filter((i) => i.done_at).length
      if (done === 0)
        alerts.push({
          playerId: p.id,
          playerName: nameOf.get(p.id)!,
          note: `昨日 0/${items.length}`,
          tone: 'watch',
          label: '未実施',
        })
      else if (done < items.length)
        alerts.push({
          playerId: p.id,
          playerName: nameOf.get(p.id)!,
          note: `昨日 ${done}/${items.length}`,
          tone: 'watch',
          label: '一部実施',
        })
    }
  }

  const reported = new Set(alerts.map((a) => a.playerId))
  const watching = (watch ?? [])
    .filter((w) => !reported.has(w.player_id) && nameOf.has(w.player_id))
    .map((w) => ({
      playerId: w.player_id,
      playerName: nameOf.get(w.player_id)!,
      week: weekSince(w.added_at.slice(0, 10), today),
    }))

  const delivered = (rx ?? []).filter((r) => r.target_on === today && !r.is_rest_day && r.items.length > 0 && selected.some(s => s.menu === r.id)).length
  const menuGaps = eps
    .filter((e) => selected.some(s => s.episode === e.id && (!s.menu || rx?.some(r => r.id === s.menu && !r.is_rest_day && !r.items.length))))
    .map((e) => ({
      playerId: e.player_id,
      playerName: nameOf.get(e.player_id) ?? '',
      kind: (e.protocol_id ? 'menu_row_not_set' : 'no_protocol') as 'menu_row_not_set' | 'no_protocol',
    }))

  const d = jaDate(today)
  return {
    today,
    team: teams?.length === 1 ? teams[0].name : '全チーム',
    draftCount: (drafts ?? []).length,
    full: count('full'),
    date: d.full,
    weekday: d.wd,
    metrics: [
      { id: 'out', label: '離脱中', value: count('out'), unit: '名', tone: 'act' },
      { id: 'limited', label: '制限付き', value: count('limited'), unit: '名', tone: 'watch' },
      { id: 'review', label: '要確認', value: reviewTotal, unit: '件', tone: reviewTotal > 0 ? 'watch' : null },
    ],
    nextMatch,
    carried: {
      total: carriedRows.length,
      review: carriedRows.filter(needsAnswer).length,
      oldest: carriedRows.length
        ? (() => {
            const o = jaDate(carriedRows.map((r) => r.local_date).sort()[0])
            return o.md
          })()
        : null,
    },
    todayReview: todayRows.filter(needsAnswer).length,
    alerts,
    watching,
    slots,
    menuDelivered: delivered,
    menuGaps,
  }
}
