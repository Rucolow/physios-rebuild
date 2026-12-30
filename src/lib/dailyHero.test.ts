import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dailyHero } from './dailyHero.ts'

const files = Array.from({length: 50}, (_, i) => i.toString(16).padStart(64, '0') + '.webp')
test('未選定・不正な日付・不正な画像名は従来の背景に戻す', () => {
  assert.equal(dailyHero('2026-12-29', []), null)
  assert.equal(dailyHero('2026-02-30', files), null)
  assert.equal(dailyHero('2026-12-29', ['../image.webp']), null)
})
const dateAt = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10)

test('同じ日は同じ画像。年越し・夏時間・うるう日をまたいでも翌日は別画像', () => {
  for (const date of ['2026-12-29', '2027-03-26', '2027-10-28', '2028-02-28']) {
    const start = Date.parse(date) / 86400000
    for (let i = start; i < start + 10; i++) {
      const photo = dailyHero(dateAt(i), files)
      assert.equal(photo, dailyHero(dateAt(i), [...files]))
      assert.notEqual(photo, dailyHero(dateAt(i + 1), files))
    }
  }
})

test('一巡ごとに全画像を一度ずつ使い、境目にも連続しない', () => {
  for (const n of [1, 2, 3, 7, 35, 50]) {
    const chosen = Object.freeze(files.slice(0, n))
    const expected = new Set(chosen.map(f => '/daily/' + f))
    const orders = new Set<string>()
    let last
    for (let round = 500; round < 600; round++) {
      const cycle = Array.from({ length: n }, (_, i) => dailyHero(dateAt(round * n + i), chosen))
      assert.deepEqual(new Set(cycle), expected)
      if (n > 1) assert.notEqual(last, cycle[0])
      orders.add(cycle.join())
      last = cycle[n - 1]
    }
    if (n > 2) assert.ok(orders.size > 1)
  }
})
