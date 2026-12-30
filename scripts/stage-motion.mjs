// Keep the public source repository free of storage URLs and video files.
// Mirror only the reviewed, immutable MP4s. Other URLs keep using storage.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'

const origin = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
const hash = data => createHash('sha256').update(data).digest('hex')
async function stage() {
  const approved = JSON.parse(await readFile('scripts/motion-digests.json', 'utf8'))
  const db = createClient(origin, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data } = await db.from('exercise').select('video_url').not('video_url', 'is', null).throwOnError()
  const prefix = new URL('/storage/v1/object/public/exercise-video/', origin).href
  const names = new Set(data.map(row => row.video_url).filter(url => url.startsWith(prefix))
    .map(url => url.slice(prefix.length)).filter(name => /^[a-f0-9]{32}\.mp4$/.test(name) && approved[hash(name)]))
  const queue = [...names]
  await mkdir('public/motion', { recursive: true })
  let count = 0
  async function worker() {
    while (queue.length) {
      const name = queue.pop()
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(prefix + name, { redirect: 'error', signal: AbortSignal.timeout(15000) })
          if (!res.ok) continue
          const bytes = Buffer.from(await res.arrayBuffer())
          if (hash(bytes) !== approved[hash(name)]) continue
          await writeFile('public/motion/' + name, bytes)
          count++
          break
        } catch { /* Retry transient storage errors. */ }
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker))
  console.log('Verified motion assets:', count, '/', names.size)
  if (count !== names.size || !count) throw Error('Incomplete motion assets')
}
if (origin && key && (process.env.VERCEL_ENV === 'production' || process.env.STAGE_MOTION === '1')) await stage()
