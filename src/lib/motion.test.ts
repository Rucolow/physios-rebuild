import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { motionUrl } from './motion.ts'

test('only mirrored exercise videos on the configured origin use the local CDN', () => {
  const origin = 'https://media.example.org'
  const name = 'a'.repeat(32) + '.mp4'
  const path = '/storage/v1/object/public/exercise-video/' + name
  const files = new Set([createHash('sha256').update(name).digest('hex')])
  assert.equal(motionUrl(origin + path, origin, files), '/motion/' + name)
  assert.equal(motionUrl(origin + path, origin, new Set()), origin + path)
  for (const value of [null, '', origin + path + '?v=2', origin + '.example.com' + path,
    origin + path.replace('public', 'sign'), 'https://youtu.be/x', '/motion/' + name]) {
    assert.equal(motionUrl(value, origin, files), value)
  }
})
