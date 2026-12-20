'use client'
import { Eye, EyeOff, Lock } from 'lucide-react'
import { useState } from 'react'

export function Password() {
  const [show, setShow] = useState(false)
  const Icon = show ? EyeOff : Eye
  return (
    <div>
      <label htmlFor="password">パスワード</label>
      <div className="credential">
        <Lock size={19} aria-hidden />
        <input id="password" name="password" type={show ? 'text' : 'password'} required autoComplete="current-password" />
        <button type="button" aria-label={show ? 'パスワードを隠す' : 'パスワードを表示'} onClick={() => setShow(!show)}>
          <Icon size={19} />
        </button>
      </div>
    </div>
  )
}
