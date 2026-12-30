// 動画の配信元だけをクライアントに渡す。鍵や URL のパス・クエリは含めない。
const storage = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const storageOrigin = storage ? new URL(storage).origin : ''

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_SUPABASE_URL: storageOrigin },
  // 日替わり画像の名前はファイル内容のハッシュ。写真の差し替えで URL も変わる。
  async headers() {
    return [{
      source: '/daily/:photo([a-f0-9]{64}\\.(?:webp|avif))',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    }]
  },
  experimental: { serverActions: { bodySizeLimit: '8mb' } },
}
export default nextConfig
