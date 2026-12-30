import { useEffect, useLayoutEffect, useRef } from 'react'

declare global {
  interface Window {
    __physiosPreview?: { button: HTMLButtonElement; time: number }
    __physiosPreviewReady?: () => void
  }
}

export function useEarlyPreview(open: (id: string) => void) {
  const menu = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    window.__physiosPreviewReady?.()
    const intent = window.__physiosPreview
    if (!intent || !menu.current?.contains(intent.button)) return
    delete window.__physiosPreview
    if (performance.now() - intent.time < 5000 && intent.button.value) open(intent.button.value)
  }, [open])
  return menu
}

// Warm only the next exercise, using the HTTP cache rather than a second
// video player or a blob. Never speculate on external or private URLs.
export function useNextMotion(url: string | null | undefined) {
  useEffect(() => {
    if (!url || !/^\/motion\/[a-f0-9]{32}\.mp4$/.test(url)) return
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string }
    }).connection
    if (document.hidden || connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? '')) return
    const controller = new AbortController()
    void fetch(url, {
      signal: controller.signal,
      priority: 'low',
      referrerPolicy: 'no-referrer',
    }).then(response => response.body?.pipeTo(new WritableStream())).catch(() => {
      // Speculation is optional. Normal playback handles errors and retries.
    })
    return () => controller.abort()
  }, [url])
}
