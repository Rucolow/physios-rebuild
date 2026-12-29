import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dailyHero } from './dailyHero.ts'

const files = Array.from({length: 50}, (_, i) => i.toString(16).padStart(64, '0') + '.webp')
test('未選定・不正な日付・不正な画像名は従来の背景に戻す', () => {
  assert.equal(dailyHero('2026-12-29', []), null)
  assert.equal(dailyHero('2026-02-30', files), null)
  assert.equal(dailyHero('2026-12-29', ['../image.webp']), null)
})
test('同日なら同じ1枚。年越し、夏時間、うるう日でも採用分を一巡してから繰り返す', () => {
  for (const date of ['2026-12-29', '2027-03-26', '2027-10-28', '2028-02-28']) {
    for (const n of [1, 2, 7, 50]) {
      const chosen = files.slice(0,n)
      const cycle = Array.from({length:n+1}, (_, i) =>
        dailyHero(new Date(Date.parse(date)+i*86400000).toISOString().slice(0,10), chosen))
      assert.deepEqual(new Set(cycle.slice(0,n)), new Set(chosen.map(f=>'/daily/'+f)))
      assert.equal(cycle[0],cycle[n])
      assert.equal(cycle[0],dailyHero(date,chosen))
    }
  }
})
