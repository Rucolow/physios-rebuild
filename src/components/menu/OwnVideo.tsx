'use client'

/** 端末標準の再生・停止、シーク、全画面。手足を切り取らない。 */
export function OwnVideo({ url, title }: { url: string; title: string }) {
  return (
    <video
      src={url}
      aria-label={title}
      controls
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      className="mx-auto block aspect-exercise w-full max-w-form bg-black object-contain"
    />
  )
}
