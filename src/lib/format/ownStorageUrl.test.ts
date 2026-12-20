import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { isOwnStorageUrl } from './ownStorageUrl.ts'

test('ビルド時に SUPABASE_URL だけで動画の配信元が決まり、パスとクエリは含まれない', () => {
  const origin = execFileSync(process.execPath, ['--input-type=module', '-e',
    "import config from './next.config.mjs'; process.stdout.write(config.env.NEXT_PUBLIC_SUPABASE_URL)",
  ], { env: { NODE_ENV: 'test', SUPABASE_URL: 'https://media.example.com/path?private=value' }, encoding: 'utf8' })
  assert.equal(origin, 'https://media.example.com')
  const previous = process.env.NEXT_PUBLIC_SUPABASE_URL
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = origin
    assert.ok(isOwnStorageUrl(origin + '/clip.mp4'))
    assert.ok(isOwnStorageUrl('/clip.mp4'))
    assert.ok(!isOwnStorageUrl('https://other.example.com/clip.mp4'))
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previous
  }
})
