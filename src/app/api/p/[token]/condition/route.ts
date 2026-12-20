import { saveField } from '@/lib/fieldSave'

import { playerByToken } from '@/lib/auth'
import { loadPlayerDay } from '@/lib/playerDay'
import { loadPlayerStage } from '@/lib/playerApp'

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return saveField(req, (await params).token, 'condition')
}

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const player = await playerByToken((await params).token)
  if (!player) return Response.json({ error: 'link' }, { status: 404 })
  const [day, stage] = await Promise.all([loadPlayerDay(player, null), loadPlayerStage(player)])
  return Response.json(
    {
      date: day.date,
      menu: day.menu,
      revision: stage.condition.revision,
      reviewed: stage.condition.reviewed,
      items: day.items?.map((i) => [i.id, i.done]) ?? [],
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
