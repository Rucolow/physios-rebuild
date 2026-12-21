import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eventTime, localTime } from './date.ts'

test('時刻未指定の予定は現地の日付境界で判定し、カルテ等の時刻は変えない', () => {
  const at = '2026-12-28T23:00:00Z'
  assert.equal(eventTime(at, 'Europe/Berlin'), null)
  assert.equal(localTime('Europe/Berlin', at), '00:00')
  assert.equal(eventTime(at, 'Asia/Tokyo'), '08:00')
  assert.equal(eventTime('2026-07-01T22:00:00Z', 'Europe/Berlin'), null)
  assert.equal(eventTime('2026-12-29T00:00:00Z', 'Europe/Berlin'), '01:00')
})

test('ベルリンの利用初日は日本時間12月29日8時に切り替わる', async () => {
  const { localDate, addDays } = await import('./date.ts')
  const tz = 'Europe/Berlin'
  assert.equal(localDate(tz, new Date('2026-12-29T07:59:59+09:00')), '2026-12-28')
  assert.equal(localDate(tz, new Date('2026-12-29T08:00:00+09:00')), '2026-12-29')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
})
