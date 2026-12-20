import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fieldInput } from './fieldInput.ts'

const report = {
  date: '2026-12-20',
  menu: crypto.randomUUID(),
  itemId: null,
  sets: null,
  pain: 0,
  fatigue: 6,
  consult: false,
  revision: null,
  requestId: crypto.randomUUID(),
  comment: '練習前',
}
test('痛み・疲労の端点を受け付け、範囲外と欠損を断る', () => {
  assert.ok(fieldInput(report, 'condition'))
  for (const pain of [-1, 7, 0.5, undefined, null, '1'])
    assert.equal(fieldInput({ ...report, pain }, 'condition'), null)
})
test('コメントを黙って切り捨てない', () => {
  assert.ok(fieldInput({ ...report, comment: 'あ'.repeat(1000) }, 'condition'))
  assert.equal(fieldInput({ ...report, comment: 'あ'.repeat(1001) }, 'condition'), null)
})
test('対象のないセット記録と負数を断る', () => {
  const itemId = crypto.randomUUID()
  assert.ok(fieldInput({ ...report, itemId, sets: 0 }, 'condition'))
  assert.equal(fieldInput({ ...report, sets: 1 }, 'condition'), null)
  assert.equal(fieldInput({ ...report, itemId, sets: -1 }, 'condition'), null)
})
test('日付・処方なしの実施を断り、休みの体調報告は受け付ける', () => {
  const itemId = crypto.randomUUID()
  assert.equal(fieldInput({ itemId, done: true }, 'done'), null)
  assert.equal(fieldInput({ ...report, menu: null, itemId, done: true }, 'done'), null)
  assert.ok(fieldInput({ ...report, menu: null }, 'condition'))
})
test('体調報告と実施の入力を分離する', () => {
  const input = fieldInput({ ...report, done: true }, 'condition')
  assert.ok(input && !('done' in input.body))
  assert.deepEqual(fieldInput({ ...report, itemId: report.menu, done: false }, 'done')?.body, {
    itemId: report.menu,
    done: false,
  })
})
