// Local preparation only. This script never publishes or sends images.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, unlinkSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = process.argv[2]
if (!src || !process.argv.includes('--stage')) throw Error('Specify the Studio selection folder and --stage')
const root = fileURLToPath(new URL('../', import.meta.url))
const dest = join(root, 'public/daily')
const manifest = join(root, 'src/lib/dailyPhotos.json')
const read = path => JSON.parse(readFileSync(path,'utf8'))
const lock = resolve(src, 'votes/.lock')
const selected = new Map()
const hashOf = b => createHash('sha256').update(b).digest('hex')
mkdirSync(resolve(src, 'votes'), {recursive:true})
mkdirSync(lock)
try {
  const rows = read(resolve(src, 'photos.json'))
  if (!rows.length) throw Error('Missing candidates')
  for (const {id, hash} of rows) {
    if (!/^\d{2}$/.test(id) || !/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid candidate')
    const vote = resolve(src, 'votes', hash+'.json')
    if (!existsSync(vote)) continue
    const data = read(vote)
    if (data.id !== id || data.hash !== hash) throw Error('Candidate changed: '+id)
    if (data.decision !== 'yes') continue
    const image = readFileSync(resolve(src, 'review', id+'.webp'))
    if (hashOf(image) !== hash || image.toString('ascii',8,12) !== 'WEBP') throw Error('Photo changed: '+id)
    selected.set(hash+'.webp',image)
  }
  mkdirSync(dest,{recursive:true})
  const previous = new Set(read(manifest))
  for (const name of readdirSync(dest)) {
    if (!/^[a-f0-9]{64}\.webp$/.test(name) || !previous.has(name) ||
      hashOf(readFileSync(join(dest,name)))+'.webp' !== name) throw Error('Unmanaged file: '+name)
  }
  for (const [name,bytes] of selected) {
    if (!existsSync(join(dest,name))) writeFileSync(join(dest,name),bytes,{flag:'wx'})
  }
  const tmp = manifest+'.tmp'
  writeFileSync(tmp, JSON.stringify([...selected.keys()],null,2)+'\n',{flag:'wx'})
  renameSync(tmp,manifest)
  for(const name of previous) {
    if (!selected.has(name) && /^[a-f0-9]{64}\.webp$/.test(name) && existsSync(join(dest,name))) {
      unlinkSync(join(dest,name))
    }
  }
  console.log('Staged '+selected.size+' photos. No deployment.')
} finally {
  const {rmdirSync} = await import('node:fs')
  rmdirSync(lock)
}
