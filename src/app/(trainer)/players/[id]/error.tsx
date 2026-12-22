'use client'

import { Button } from '@/components/ui/Button'

export default function TrainerError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-form space-y-4 px-5 py-12" role="alert">
      <h1 className="text-xl font-bold">選手の情報を取得できませんでした</h1>
      <p>通信を確認して再試行してください。保存結果が不明な場合は、記録を確認してから操作してください。</p>
      <Button variant="primary" onClick={reset}>再試行</Button>
    </main>
  )
}
