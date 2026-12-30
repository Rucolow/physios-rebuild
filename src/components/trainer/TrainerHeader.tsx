'use client'
import { ThemePicker } from '@/components/ui/Theme'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Brand } from '@/components/ui/Brand'
import { PencilLine, ArrowLeft, CalendarDays } from 'lucide-react'
import { cn } from '@/lib/utils'
import { trainerScreenTitle } from './nav'
import { useRecorder } from './RecorderProvider'

/** 画面名・文字のメモ・設定への入口（アバター） */
export function TrainerHeader({ trainerName, initials }: { trainerName: string; initials: string }) {
  const pathname = usePathname()
  const { openText } = useRecorder()
  const settings = pathname.startsWith('/settings')
  if (pathname === '/digest')
    return (
      <header className="split review-head">
        <Link href="/dashboard" aria-label="ホームへ">
          <ArrowLeft size={21} />
        </Link>
        ダイジェスト
        <button onClick={openText}>文字入力</button>
      </header>
    )
  if (/^\/players\/[^/]+$/.test(pathname)) return null
  return (
    <header className="trainer-head sticky top-0 z-header flex h-header items-center gap-2 border-b border-layer-5 px-4 shadow-e1 md:px-6">
      <Brand />
      <p className="sr-only">{trainerScreenTitle(pathname)}</p>
      <ThemePicker />
      <button
        type="button"
        aria-label="文字でメモする"
        onClick={openText}
        className="inline-flex h-11 w-11 items-center justify-center rounded-pill text-navy-300 transition-colors duration-fast hover:text-white"
      >
        <PencilLine size={18} aria-hidden="true" />
      </button>
      <Link href="/team?view=calendar" className="flex min-h-11 items-center" aria-label="カレンダー">
        <CalendarDays size={20} />
      </Link>
      <Link href="/settings" aria-current={settings ? 'page' : undefined} className="flex min-h-11 items-center">
        <span className="sr-only">{trainerName}</span>
        <span
          aria-hidden="true"
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-pill text-2xs font-bold',
            settings ? 'bg-gold-500/10 text-gold-400' : 'bg-layer-10 text-navy-100',
          )}
        >
          {initials}
        </span>
      </Link>
    </header>
  )
}
