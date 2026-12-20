'use client'
import { Brand, DateStamp } from '@/components/ui/Brand'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Loader2, Mic } from 'lucide-react'
import { MobileNav, mobileNavItem, navRailItem } from '@/components/ui'

import { cn } from '@/lib/utils'
import { NAV_LEFT, NAV_RIGHT, type TrainerNavEntry } from './nav'
import { useRecorder } from './RecorderProvider'

function Item({ entry, active }: { entry: TrainerNavEntry; active: boolean }) {
  const Icon = entry.icon
  return (
    <Link href={entry.href} aria-current={active ? 'page' : undefined} className={cn(mobileNavItem({ active }))}>
      <Icon size={20} strokeWidth={2} aria-hidden="true" />
      <span className="text-2xs font-medium">{entry.label}</span>
    </Link>
  )
}

function RailItem({ entry, active }: { entry: TrainerNavEntry; active: boolean }) {
  const Icon = entry.icon
  return (
    <Link href={entry.href} aria-current={active ? 'page' : undefined} className={cn(navRailItem({ active }))}>
      <Icon size={20} strokeWidth={2} aria-hidden="true" />
      <span>{entry.label}</span>
    </Link>
  )
}

/** 長押ししている間だけ録音する中央のボタン */
function HoldButton({ rail = false, date }: { rail?: boolean; date: string }) {
  const { state, sec, levels, silent, press, release } = useRecorder()
  const active = state === 'recording' || state === 'starting'
  return (
    <div className={cn('relative flex flex-col items-center justify-center', rail ? 'py-3' : 'flex-1')}>
      {state === 'recording' && (
        <div className="recording">
          <header>
            <Brand />
            <DateStamp date={date} />
          </header>
          <div className="split">
            <h1>音声メモ</h1>
            <strong>録音中</strong>
          </div>
          <p className="speed">
            {String(Math.floor(sec / 60)).padStart(2, '0')}:{String(sec % 60).padStart(2, '0')}
          </p>
          <div className="wave" aria-hidden>
            {Array.from({ length: 55 }, (_, i) => (
              <i key={i} style={{ height: 6 + 80 * (levels[i] ?? 0) }} />
            ))}
          </div>
          {silent && (
            <p role="alert" className="text-red-400">
              音が入っていません
            </p>
          )}
          <b>指を離すと下書きを作成します</b>
          <p>確認するまでカルテには保存されません</p>
          <div className="paper">
            話し方の例<p>「選手名。今日は階段で痛みあり。明日もう一度確認する」</p>
          </div>
        </div>
      )}
      <button
        type="button"
        aria-label={state === 'processing' ? '文字起こし中' : '押している間だけ録音'}
        aria-busy={state === 'processing'}
        disabled={state === 'processing'}
        onPointerDown={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
          press()
        }}
        onKeyDown={(e) => {
          if (['Enter', ' '].includes(e.key)) {
            e.preventDefault()
            if (!e.repeat) press()
          }
        }}
        onKeyUp={(e) => {
          if (['Enter', ' '].includes(e.key)) release()
        }}
        onBlur={release}
        onLostPointerCapture={release}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        className={cn(
          'no-callout',
          active && 'record-active',
          !rail && '-mt-4',
          'inline-flex h-14 w-14 touch-none select-none items-center justify-center rounded-pill transition-colors duration-base ease-out',
          active ? 'bg-red-500 text-navy-900 animate-glow-pulse-danger' : 'bg-gold-500 text-navy-900 ',
          state === 'processing' && 'cursor-not-allowed bg-layer-10 text-navy-300 shadow-none',
        )}
      >
        {state === 'processing' ? (
          <Loader2 size={24} className="animate-spin" aria-hidden="true" />
        ) : (
          <Mic size={26} aria-hidden="true" />
        )}
      </button>
      {!rail && !active && <span className="mt-1 text-2xs font-bold text-gold-500">長押しで録音</span>}
    </div>
  )
}

/** スマホは下、タブレット以上は左に置く。録音のボタンはどちらも真ん中 */
export function TrainerNav({ date }: { date: string }) {
  const path = usePathname()
  return (
    <>
      <MobileNav className="dock fixed inset-x-0 bottom-0 z-nav md:hidden">
        {NAV_LEFT.map((e) => (
          <Item key={e.href} entry={e} active={path.startsWith(e.href)} />
        ))}
        <HoldButton date={date} />
        {NAV_RIGHT.map((e) => (
          <Item key={e.href} entry={e} active={path.startsWith(e.href)} />
        ))}
      </MobileNav>
      <nav className="fixed inset-y-0 left-0 z-nav hidden w-rail flex-col justify-center gap-1 border-r border-layer-10 bg-navy-900 px-1.5 md:flex">
        {NAV_LEFT.map((e) => (
          <RailItem key={e.href} entry={e} active={path.startsWith(e.href)} />
        ))}
        <HoldButton date={date} rail />
        {NAV_RIGHT.map((e) => (
          <RailItem key={e.href} entry={e} active={path.startsWith(e.href)} />
        ))}
      </nav>
    </>
  )
}
