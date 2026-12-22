import { saveField } from '@/lib/fieldSave'

import { loadPlayerHome } from '@/lib/playerApp'

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return saveField(req, (await params).token, 'condition')
}

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const player = await loadPlayerHome((await params).token)
  if (!player) return Response.json({ error: 'link' }, { status: 404 })
  const { day, stage } = player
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
