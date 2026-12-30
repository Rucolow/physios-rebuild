import { createHash } from 'node:crypto'

const staged = new Set(process.env.MOTION_DIGESTS?.split(','))
export function motionUrl(url: string | null, origin = process.env.NEXT_PUBLIC_SUPABASE_URL, files = staged) {
  if (!origin || !url) return url
  const prefix = origin + '/storage/v1/object/public/exercise-video/'
  if (!url.startsWith(prefix)) return url
  const name = url.slice(prefix.length)
  if (!/^[a-f0-9]{32}\.mp4$/.test(name) || !files.has(createHash('sha256').update(name).digest('hex'))) return url
  return '/motion/' + name
}
