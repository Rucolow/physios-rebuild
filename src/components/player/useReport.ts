'use client'
import { useEffect, useRef, useState } from 'react'
import type { PlayerDay } from '@/lib/playerDay'
import type { PlayerStage } from '@/lib/playerApp'

type Draft = {
  pain: number | null
  fatigue: number | null
  comment: string
  itemId: string | null
  sets: string
  consult: boolean
}
type Saved = PlayerStage['condition']
type Pending = { draft: Draft; requestId: string; revision: string | null; menu: string | null; until: number }
export function useReport(token: string, day: PlayerDay, initial: Saved) {
  const [saved, setSaved] = useState(initial)
  const [draft, setDraft] = useState<Draft>({
    pain: initial.pain,
    fatigue: initial.fatigue,
    comment: initial.comment ?? '',
    itemId: null,
    sets: '',
    consult: false,
  })
  const [state, setState] = useState<'idle' | 'editing' | 'sending' | 'error'>('idle')
  const [stale, setStale] = useState('')
  const request = useRef('')
  const key = 'physios:field:' + token.slice(-12) + ':' + day.date
  const busy = state === 'sending'
  const dirty = state !== 'idle'
  useEffect(() => {
    try {
      for (const k of Object.keys(sessionStorage)) {
        if (k.startsWith('physios:field:') && JSON.parse(sessionStorage.getItem(k) ?? 'null')?.until < Date.now())
          sessionStorage.removeItem(k)
      }
      const pending: Pending | null = JSON.parse(sessionStorage.getItem(key) ?? 'null')
      if (!pending || pending.until < Date.now()) return
      setDraft(pending.draft)
      request.current = pending.requestId
      setState('editing')
      if (pending.revision !== initial.revision || pending.menu !== day.menu)
        setStale('保存内容が変わっています。前の入力を確認し、最新の記録を開いてください。')
    } catch {}
  }, [key, day.menu, initial.revision])
  function edit(patch: Partial<Draft>) {
    if (busy || stale) return
    const next = { ...draft, ...patch }
    setDraft(next)
    setState('editing')
    request.current = crypto.randomUUID()
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({
          draft: next,
          revision: saved.revision,
          menu: day.menu,
          requestId: request.current,
          until: Date.now() + 3600000,
        }),
      )
    } catch {}
  }
  function discard() {
    try {
      sessionStorage.removeItem(key)
    } catch {}
    setState('idle')
    setDraft({
      pain: saved.pain,
      fatigue: saved.fatigue,
      comment: saved.comment ?? '',
      itemId: null,
      sets: '',
      consult: false,
    })
  }
  async function send() {
    if (!dirty || busy || stale || draft.pain === null || draft.fatigue === null) return
    setState('sending')
    try {
      const res = await fetch('/api/p/' + token + '/condition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...draft,
          sets: draft.sets === '' ? null : Number(draft.sets),
          date: day.date,
          menu: day.menu,
          revision: saved.revision,
          requestId: request.current,
        }),
      })
      if (res.status === 409 || res.status === 404)
        setStale('日付・メニュー・保存内容またはリンクが変わりました。入力を確認してから最新の画面を開いてください。')
      if (!res.ok) throw new Error()
      const data = await res.json()
      if (!data.ok || !data.revision) throw new Error()
      setSaved({
        pain: draft.pain,
        fatigue: draft.fatigue,
        comment: draft.comment,
        revision: data.revision,
        reviewed: false,
      })
      setDraft({ ...draft, consult: false, itemId: null, sets: '' })
      setState('idle')
      try {
        sessionStorage.removeItem(key)
      } catch {}
      return true
    } catch {
      setState('error')
      return false
    }
  }
  return { state, busy, draft, saved, dirty, edit, send, stale, setStale, setSaved, discard }
}
