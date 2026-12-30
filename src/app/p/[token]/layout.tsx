import '@/styles/trainer-font.css'

export default async function PlayerLayout({ children }: { children: React.ReactNode }) {
  return <div lang="ja" className="min-h-screen shell-bg font-sans text-navy-100">
    <main className="mx-auto max-w-form px-5 pb-16 pt-safe">{children}</main>
  </div>
}
