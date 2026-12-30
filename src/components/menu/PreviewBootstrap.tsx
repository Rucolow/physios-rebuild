// Runs while the server HTML is being parsed, before React can handle taps.
// No user text is interpolated. Only remember a read-only preview, never replay
// a click on a checkbox or a form. A later click or Escape cancels the intent.
const bootstrap = `
(() => {
  const capture = event => {
    const button = event.target.closest?.('button.move-preview')
    window.__physiosPreview = button ? { button, time: performance.now() } : undefined
  }
  const cancel = event => {
    if (event.key === 'Escape') window.__physiosPreview = undefined
  }
  document.addEventListener('click', capture, true)
  document.addEventListener('keydown', cancel, true)
  window.__physiosPreviewReady = () => {
    document.removeEventListener('click', capture, true)
    document.removeEventListener('keydown', cancel, true)
    delete window.__physiosPreviewReady
  }
  window.addEventListener('pagehide', () => {
    window.__physiosPreviewReady?.()
    delete window.__physiosPreview
  }, { once: true })
})()
`

export function PreviewBootstrap() {
  return <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
}
