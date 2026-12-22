'use client'

import { Button } from '@/components/ui/Button'

export default function PlayerError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-form space-y-4 px-5 py-12" role="alert">
      <h1 className="text-xl font-bold">今日の内容を取得できませんでした</h1>
      <p>通信を確認して再試行してください。表示されない場合は担当者に確認してください。</p>
      <Button variant="primary" onClick={reset}>再試行</Button>
    </main>
  )
}
