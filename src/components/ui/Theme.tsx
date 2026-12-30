'use client'

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'
import { Check, Palette } from 'lucide-react'
import { Modal } from './Modal'

const options = [
  ['red', 'レッド'],
  ['orange', 'オレンジ'],
  ['yellow', 'イエロー'],
  ['mint', 'ミント'],
  ['ice', 'アイスブルー'],
  ['lime', 'ライム'],
  ['default', '標準（ネイビー）'],
] as const
type Theme = typeof options[number][0]
const Preference = createContext<{
  theme: Theme
  choose: (value: Theme) => void
  failed: boolean
} | null>(null)

export function ThemeProvider({ owner, children }: { owner: string; children: ReactNode }) {
  const key = 'physios:theme:' + owner
  const [theme, setTheme] = useState<Theme>('default')
  const [failed, setFailed] = useState(false)

  useLayoutEffect(() => {
    function restore() {
      try {
        const value = localStorage.getItem(key)
        setTheme(options.find(([id]) => id === value)?.[0] ?? 'default')
        setFailed(false)
      } catch {
        setTheme('default')
        setFailed(true)
      }
    }
    function sync(event: StorageEvent) {
      if (event.key === key || event.key === null) restore()
    }
    restore()
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  // Radix のダイアログは body 直下。画面を離れたらログイン画面等に色を残さない。
  useLayoutEffect(() => {
    const root = document.documentElement
    if (theme !== 'default') root.dataset.theme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    const original = meta?.getAttribute('content')
    meta?.setAttribute('content', getComputedStyle(document.body).backgroundColor)
    return () => {
      delete root.dataset.theme
      if (original) meta?.setAttribute('content', original)
    }
  }, [theme])

  function choose(value: Theme) {
    setTheme(value)
    try {
      if (value === 'default') localStorage.removeItem(key)
      else localStorage.setItem(key, value)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }
  return <Preference.Provider value={{ theme, choose, failed }}>{children}</Preference.Provider>
}

export function ThemePicker() {
  const pref = useContext(Preference)
  if (!pref) return null
  return (
    <Modal title="画面の色" trigger={
      <button type="button" className="theme-trigger" aria-label="画面の色を変更" title="画面の色を変更">
        <Palette size={20} aria-hidden="true" />
      </button>
    }>
      <div className="grid grid-cols-2 gap-2">
        {options.map(([id, label]) => (
          <button key={id} type="button" className="theme-option" data-swatch={id}
            aria-pressed={pref.theme === id} onClick={() => pref.choose(id)}>
            <span aria-hidden="true">
              {pref.theme === id && <Check size={14} strokeWidth={3} />}
            </span>
            {label}
          </button>
        ))}
      </div>
      <p role="status" className="mt-4 text-sm text-navy-300">
        {pref.failed ? 'このブラウザでは色を保存できません。' : '選んだ色はこのブラウザに保存されます。'}
      </p>
    </Modal>
  )
}
