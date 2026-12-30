import { PreviewBootstrap } from '@/components/menu/PreviewBootstrap'
import { createHash } from 'node:crypto'
import { ThemeProvider } from '@/components/ui/Theme'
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
  // 専用リンクそのものはブラウザの設定キーに保存しない。
  const owner = 'player:' + createHash('sha256').update(token).digest('hex')
  return (
    <ThemeProvider key={owner} owner={owner}>
      {day.items?.length ? <PreviewBootstrap /> : null}
      <PlayerHome token={token} name={player.name} day={day} stage={stage} />
    </ThemeProvider>
  )
}
