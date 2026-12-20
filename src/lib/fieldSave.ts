import 'server-only'
import { playerByToken } from '@/lib/auth'
import { adminDb } from '@/lib/supabase/server'
import { fieldInput } from './fieldInput'

export async function saveField(req: Request, token: string, kind: 'done' | 'condition') {
  const player = await playerByToken(token)
  if (!player) return Response.json({ error: 'link' }, { status: 404 })
  const raw = await req.json().catch(() => null)
  const input = fieldInput(raw, kind)
  if (!input) return Response.json({ error: 'invalid' }, { status: raw?.date ? 400 : 409 })
  const { data, error } = await adminDb().rpc('record_player_field', {
    p_player: player.id,
    p_token: token,
    p_day: input.date,
    p_menu: input.menu,
    p_body: input.body,
  })
  if (error) return Response.json({ error: 'failed' }, { status: 500 })
  return Response.json(data, { status: data?.ok ? 200 : data?.error === 'link' ? 404 : 409 })
}
