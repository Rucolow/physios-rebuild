import { test } from 'node:test'
import assert from 'node:assert/strict'
import { memoRequest, receipt } from './memoDelivery.ts'

test('再送では同じメモ番号を使い、ログイン先の変更時は送信を拒む', () => {
  const f = new FormData()
  const id = crypto.randomUUID()
  assert.deepEqual(memoRequest(f, 'A'), {})
  f.set('owner', 'A')
  assert.equal(memoRequest(f, 'A'), null)
  f.set('requestId', id)
  assert.deepEqual(memoRequest(f, 'A'), { id })
  assert.equal(memoRequest(f, 'B'), null)
  f.set('requestId', 'bad')
  assert.equal(memoRequest(f, 'A'), null)
})

test('受信済み・処理中・処理失敗を区別する', () => {
  assert.match(receipt('interpreted'), /記録済み/)
  assert.match(receipt('transcribed'), /処理が終わったら/)
  assert.match(receipt('failed'), /処理できなかったメモ/)
})
