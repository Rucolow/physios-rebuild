import { redirect } from 'next/navigation'
import { authClient } from '@/lib/supabase/server'
import { currentTrainer } from '@/lib/auth'
import { Brand } from '@/components/ui/Brand'
import { Mail, ArrowRight } from 'lucide-react'
import { Password } from './Password'
import { Button } from '@/components/ui/Button'

async function signIn(formData: FormData) {
  'use server'
  const sb = await authClient()
  const { error } = await sb.auth.signInWithPassword({
    email: String(formData.get('email') ?? ''),
    password: String(formData.get('password') ?? ''),
  })
  if (error) redirect('/login?e=1')
  redirect('/digest')
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (await currentTrainer()) redirect('/digest')
  const { e } = await searchParams
  return (
    <div className="login pt-safe">
      <div className="entry">
        <Brand />
      </div>
      <form action={signIn}>
        <h1>トレーナーログイン</h1>
        <label>
          メールアドレス
          <span className="credential">
            <Mail size={19} aria-hidden />
            <input name="email" type="email" required autoComplete="email" />
          </span>
        </label>
        <Password />
        {e && <p className="text-2xs font-medium text-red-400">メールアドレスかパスワードが違います。</p>}
        <Button variant="primary" size="lg" block className="race-action" type="submit">
          ログイン
          <ArrowRight size={20} />
        </Button>
      </form>
    </div>
  )
}
