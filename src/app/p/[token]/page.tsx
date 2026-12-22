import { notFound } from 'next/navigation'
import { loadPlayerHome } from '@/lib/playerApp'
import { PlayerHome } from '@/components/player/PlayerHome'

export const dynamic = 'force-dynamic'

/** 選手の画面は一枚だけ。今の状態・今日のメニュー・今日の報告 */
export default async function PlayerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const player = await loadPlayerHome(token)
  if (!player) notFound()
  const { day, stage } = player
  return <PlayerHome token={token} name={player.name} day={day} stage={stage} />
}
