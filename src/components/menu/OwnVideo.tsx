'use client'

import { useState } from 'react'
/** 端末標準の再生・停止、シーク、全画面。手足を切り取らない。 */
export function OwnVideo({ url, title, onFailure }: { url: string; title: string; onFailure?: () => void }) {
  const [failedSource, setFailedSource] = useState<string | null>(null)
  const origin = process.env.NEXT_PUBLIC_SUPABASE_URL
  const backup = origin && /^\/motion\/[a-f0-9]{32}\.mp4$/.test(url)
    ? origin + '/storage/v1/object/public/exercise-video/' + url.slice('/motion/'.length)
    : null
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  if (error)
    return (
      <div role="alert" className="px-5 pb-6 pt-24 text-center">
        動画を読み込めません。動き方と注意点をご確認ください。
        <button
          className="mx-auto block min-h-11 text-gold-400"
          onClick={() => {
            setFailedSource(null)
            setError(false)
            setLoading(true)
          }}
        >
          再試行
        </button>
      </div>
    )
  return (
    <>
      <video
        onError={() => {
          if (backup && failedSource !== url) {
            setFailedSource(url)
            return
          }
          setError(true)
          onFailure?.()
        }}
        onWaiting={() => setLoading(true)}
        onCanPlay={() => setLoading(false)}
        src={backup && failedSource === url ? backup : url}
        aria-label={title}
        controls
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        className="mx-auto block aspect-exercise w-full max-w-form bg-black object-contain"
      />
      {loading && (
        <p role="status" className="py-2 text-center text-sm">
          動画を読み込み中…
        </p>
      )}
    </>
  )
}
