import { notFound } from 'next/navigation'
import { teamByCoachToken } from '@/lib/coach'
import { addDays, localDate } from '@/lib/date'
import { loadTeamBoard, mdw } from '@/lib/teamBoard'
import { Brand, DateStamp } from '@/components/ui/Brand'
import { Participation } from '@/components/ui/Participation'
import { Num } from '@/components/ui/Num'
import { TeamBoardView, type BoardView } from '@/components/team/TeamBoardView'

export const dynamic = 'force-dynamic'

/** 指導者の画面。トレーナーのチーム画面の「予定と合流」と同じものを、ログインなしで見せる */
export default async function Board({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ view?: string; ym?: string; day?: string }>
}) {
  const [{ token }, q] = await Promise.all([params, searchParams])
  const team = await teamByCoachToken(token)
  if (!team) notFound()
  const today = localDate(team.tz)
  const view: BoardView = q.view === 'calendar' ? 'calendar' : 'timeline'
  const ym = /^\d{4}-\d{2}$/.test(q.ym ?? '') ? q.ym! : today.slice(0, 7)
  const day = /^\d{4}-\d{2}-\d{2}$/.test(q.day ?? '') ? q.day! : null
  const range =
    view === 'calendar' ? { from: addDays(`${ym}-01`, -7), to: addDays(`${ym}-01`, 42) } : { from: today, to: addDays(today, 56) }
  const board = await loadTeamBoard(team.id, team.tz, range)
  if (!board) notFound()
  const href = (p: { view?: BoardView; ym?: string; day?: string }) => {
    const s = new URLSearchParams()
    if (p.view === 'calendar') s.set('view', 'calendar')
    if (p.ym) s.set('ym', p.ym)
    if (p.day) s.set('day', p.day)
    const qs = s.toString()
    return qs ? `/c/${token}?${qs}` : `/c/${token}`
  }
  const sessions = board.events.filter((e) => e.date === today)
  const pending = board.players.filter((p) => p.status !== 'full')
  return (
    <div lang="ja" className="min-h-screen shell-bg text-navy-100">
      <main className="mx-auto max-w-detail coach space-y-6 px-5 pb-16 pt-safe md:px-6">
        <header className="mast split">
          <Brand />
          {board.team.name}
        </header>
        {view === 'timeline' && (
          <section>
            <DateStamp date={today} />
            {!sessions.length && <h1>今日の予定はありません</h1>}
            {sessions.map((s) => (
              <div key={s.id}>
                <div className="split">
                  <h1>{s.kind === 'training' ? '今日の練習' : s.title}</h1>
                  <span className="speed text-gold-500">{s.time ?? '時刻未定'}</span>
                </div>
                <p>{s.detail}</p>
              </div>
            ))}
            <Participation counts={['full', 'limited', 'out'].map((k) => board.players.filter((p) => p.status === k).length)} />
            <h2 className="slash">今日の参加制限</h2>
            {!pending.length && <p>参加制限なし</p>}
            {pending.map((p) => (
              <section key={p.id}>
                <div className="paper">
                  <div className="split">
                    <span className="initial">{p.name[0]}</span>
                    <strong className="flex-1">{p.name}</strong>
                    <b>{p.status === 'out' ? '不参加' : p.status === 'limited' ? '一部参加' : '未設定'}</b>
                  </div>
                  <p>
                    {p.status === 'out'
                      ? '全体練習には参加しません。'
                      : p.steps
                          .filter((s) => s.reached)
                          .map((s) => s.name)
                          .join('・') || '合流の目安は未設定です。'}
                  </p>
                </div>
                {p.steps.some((s) => !s.reached) && (
                  <>
                    <div className="split">
                      <h2 className="slash">今後の合流見込み</h2>
                      {p.name}
                    </div>
                    {p.steps
                      .filter((s) => !s.reached)
                      .map((s, i) => (
                        <div className="milestone" key={i}>
                          <time>{s.date ? mdw(s.date).split('（')[0] : '未定'}</time>
                          <strong>{s.name}</strong>
                        </div>
                      ))}
                  </>
                )}
              </section>
            ))}
          </section>
        )}
        <div>
          {board.nextMatch && (
            <p className="mt-2 text-sm text-navy-300">
              次の試合 <Num className="font-bold text-white">{mdw(board.nextMatch.date)}</Num> {board.nextMatch.title} ・ あと{' '}
              <Num className="font-bold text-white">{board.nextMatch.daysUntil}</Num> 日
            </p>
          )}
        </div>
        <TeamBoardView board={board} view={view} ym={ym} day={day} href={href} />
      </main>
    </div>
  )
}
