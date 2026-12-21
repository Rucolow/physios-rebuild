/** 同じ画面での再送には元のIDを使い、他のトレーナーのセッションには送らない。 */
export function memoRequest(form: FormData, trainerId: string) {
  const owner = form.get('owner')
  const id = form.get('requestId')
  if (owner === null && id === null) return {} // 更新前のタブ
  if (owner !== trainerId || typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return null
  return { id }
}

export function receipt(status: string) {
  if (status === 'interpreted') return '受信済みです。下書きと記録済みの内容を確認してください。'
  if (status === 'failed') return '受信済みです。下書きの「処理できなかったメモ」を確認してください。'
  return '受信済みです。処理が終わったら下書きを開き直してください。'
}
