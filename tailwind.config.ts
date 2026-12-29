// tailwind.config.ts
import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],

  theme: {
    // ── 置換（既定を消す）────────────────────────────────
    screens: {
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
    },

    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: 'inherit',
      white: 'rgb(var(--c-fg, 243 245 247) / <alpha-value>)',
      black: '#000000',

      // Navy — 面とテキストのニュートラル軸
      navy: {
        DEFAULT: 'rgb(var(--c-tile, 28 43 63) / <alpha-value>)',
        50:  '#F2F4F9',
        100: 'rgb(var(--c-fg, 243 245 247) / <alpha-value>)',
        200: 'rgb(var(--c-sub, 211 221 233) / <alpha-value>)',
        300: 'rgb(var(--c-sub, 191 202 218) / <alpha-value>)',
        400: 'rgb(var(--c-muted, 149 166 189) / <alpha-value>)',
        500: 'rgb(var(--c-muted, 145 162 187) / <alpha-value>)',
        600: 'rgb(var(--c-rule, 41 52 67) / <alpha-value>)',
        700: 'rgb(var(--c-paper, 21 31 45) / <alpha-value>)',
        800: 'rgb(var(--c-nav, 14 23 36) / <alpha-value>)',
        900: 'rgb(var(--c-ink, 8 14 23) / <alpha-value>)',
      },

      // Gold — 一次アクション・現在地・ブランド
      gold: {
        DEFAULT: 'rgb(var(--c-accent, 255 208 71) / <alpha-value>)',
        200: 'rgb(var(--c-accent, 249 227 163) / <alpha-value>)',
        300: 'rgb(var(--c-accent, 247 214 121) / <alpha-value>)',
        400: 'rgb(var(--c-accent, 255 208 71) / <alpha-value>)',
        500: 'rgb(var(--c-accent, 255 208 71) / <alpha-value>)',
        600: 'rgb(var(--c-accent, 217 169 60) / <alpha-value>)',
      },

      // 白 α レイヤー（許可される 5 値のみ。これ以外は存在しない）
      layer: {
        3:  'rgb(var(--c-fg, 255 255 255) / 0.03)',
        5:  'rgb(var(--c-fg, 255 255 255) / 0.05)',
        6:  'rgb(var(--c-fg, 255 255 255) / 0.06)',
        10: 'rgb(var(--c-fg, 255 255 255) / 0.10)',
        20: 'rgb(var(--c-fg, 255 255 255) / 0.20)',
      },

      // 暗幕
      scrim: {
        50: 'rgb(0 0 0 / 0.50)',
        70: 'rgb(0 0 0 / 0.70)',
      },

      // 状態色（Tailwind v3 既定値を転記。採用は 4 色相のみ）
      emerald: { 300: '#6EE7B7', 400: 'rgb(var(--c-ok, 101 224 187) / <alpha-value>)', 500: '#10B981', 600: '#059669' },
      amber:   { 300: '#FCD34D', 400: '#FBBF24', 500: '#F59E0B', 600: '#D97706' },
      red:     { 300: '#FCA5A5', 400: 'rgb(var(--c-alert, 255 141 126) / <alpha-value>)', 500: '#EF4444', 600: '#DC2626' },
      blue:    { 300: '#93C5FD', 400: '#94C4FF', 500: '#3B82F6', 600: '#2563EB' },
    },

    fontSize: {
      '2xs':    ['0.6875rem', { lineHeight: '1.45' }], // 11px
      sm:       ['0.8125rem', { lineHeight: '1.6'  }], // 13px 本文の既定
      base:     ['0.9375rem', { lineHeight: '1.55' }], // 15px 節見出し・読み物本文
      xl:       ['1.25rem',   { lineHeight: '1.45' }], // 20px 副指標
      '3xl':    ['1.875rem',  { lineHeight: '1.2'  }], // 30px ページ h1
      '4xl':    ['2.75rem',   { lineHeight: '1'    }], // 44px ヒーロー数値専用
      display:  ['3rem',      { lineHeight: '1', letterSpacing: '-0.02em' }], // 48px ブランド専用
    },

    fontWeight: {
      normal: '400',
      medium: '500',
      bold:   '700',
      black:  '900', // ブランド専用
    },

    lineHeight: {
      none:  '1',
      snug:  '1.4',
      loose: '1.9',
    },

    letterSpacing: {
      tight:  '-0.02em', // 欧文・ブランドのみ
      normal: '0em',
      wide:   '0.02em',
      wider:  '0.08em',  // オーバーライン・uppercase
    },

    borderRadius: {
      none:  '0px',
      badge: '8px',
      field: '12px',
      card:  '16px',
      sheet: '24px',
      pill:  '9999px',
    },

    boxShadow: {
      none: 'none',
      e1: '0 1px 2px rgb(0 0 0 / 0.30)',
      e2: '0 4px 12px rgb(0 0 0 / 0.35)',
      e3: '0 12px 32px rgb(0 0 0 / 0.45)',
      e4: '0 24px 64px rgb(0 0 0 / 0.55)',
      glass: 'inset 0 1px 0 rgb(var(--c-fg, 255 255 255) / 0.06)',
      glow: '0 0 20px rgb(242 193 78 / 0.25)',
      'glow-strong': '0 0 32px rgb(242 193 78 / 0.45)',
      'glow-danger': '0 0 24px rgb(248 113 113 / 0.40)',
    },

    // ── 追加 ────────────────────────────────────────────
    extend: {
      fontFamily: {
        sans: [
          'var(--font-inter)',
          'var(--font-noto-sans-jp)',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          '"Hiragino Sans"',
          '"Noto Sans CJK JP"',
          '"Yu Gothic UI"',
          'Meiryo',
          'sans-serif',
        ],
        mono: [
          'var(--font-jetbrains-mono)',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Consolas',
          'monospace',
        ],
      },

      spacing: {
        header: '3.5rem',
        'header-lg': '4rem',
        nav: '4rem', actionbar: '4.5rem',
        rail: '5.75rem',        // 92px ナビレール（§4-6）
        section: '3.25rem',     // 52px 節間（§3-1 縦の律動）
        'col-state': '5.25rem', // 84px 状態語の列幅（§4-7）
      },

      backgroundImage: {
        // 記事カードのサムネ未設定時グラデーション（§4-18）。6 種のみ。
        // 2026-08-30 改訂（J19-12）: 一点物 hex を廃棄し、パレット既存値
        // （navy 各値 + gold α/10）のみで構成する
        'thumb-g1': 'linear-gradient(135deg, #1C2B3F, #0E1724 60%, #151F2D)',
        'thumb-g2': 'linear-gradient(135deg, #293443, #151F2D 55%, #0E1724)',
        'thumb-g3': 'linear-gradient(150deg, #293443, #1C2B3F 50%, #080E17)',
        'thumb-g4': 'linear-gradient(135deg, rgb(242 193 78 / 0.10), transparent 55%), linear-gradient(135deg, #1C2B3F, #0E1724)',
        'thumb-g5': 'linear-gradient(160deg, #151F2D, #0E1724 65%, #1C2B3F)',
        'thumb-g6': 'linear-gradient(160deg, rgb(242 193 78 / 0.10), transparent 60%), linear-gradient(135deg, #151F2D, #080E17)',
      },

      maxWidth: {
        form:   '26rem',
        read:   '45rem',
        detail: '72rem',
        list:   '80rem',
        shell:  '88rem',
      },

      maxHeight: {
        sheet: '85vh',
      },

      minHeight: {
        // 版面（ヘッダーを除いた可視面）の高さ。区切り罫と一覧ペインをここまで引く
        // （§3-12・裁定 J175）。任意値 `min-h-[calc(...)]` で書くことを禁止する
        pane: 'calc(100vh - var(--header-h))',
      },

      width: {
        modal: 'calc(100% - 2rem)',
        pane: '25rem', // 400px split の一覧ペイン固定幅（§3-12）
        'pane-sm': '19.5rem', // 312px 検索・分類・フィルタのみの狭い一覧ペイン（§3-12・J24-1）
      },

      aspectRatio: {
        thumb: '16 / 10', // 記事カードのサムネ（§4-18）
        exercise: '4 / 5', // 種目動画（清水の縦撮りを切り抜いた 1080x1350、2026-11-23 Rucolow）
      },

      gridTemplateColumns: {
        w2: 'minmax(0, 1.6fr) minmax(0, 1fr)', // cols w2 = 1.6:1（§3-12・裁定 J24）
      },

      zIndex: {
        nav: '40',
        header: '50',
        overlay: '60',
        modal: '70',
        toast: '80',
      },

      transitionDuration: {
        fast: '150ms',
        base: '250ms',
        slow: '400ms',
      },

      transitionTimingFunction: {
        out: 'cubic-bezier(0.4, 0, 0.2, 1)',
        emphasized: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },

      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to:   { opacity: '1' },
        },
        'fade-in-up': {
          from: { opacity: '0', translate: '0 8px' },
          to:   { opacity: '1', translate: '0 0' },
        },
        'slide-up': {
          from: { translate: '0 100%' },
          to:   { translate: '0 0' },
        },
        'scale-in': {
          from: { opacity: '0', scale: '0.96' },
          to:   { opacity: '1', scale: '1' },
        },
        'glow-pulse': {
          '0%, 100%': { boxShadow: '0 0 18px rgb(242 193 78 / 0.30)' },
          '50%':      { boxShadow: '0 0 32px rgb(242 193 78 / 0.55)' },
        },
        'glow-pulse-danger': {
          '0%, 100%': { boxShadow: '0 0 18px rgb(248 113 113 / 0.35)' },
          '50%':      { boxShadow: '0 0 32px rgb(248 113 113 / 0.60)' },
        },
        'bar-pulse': {
          '0%, 100%': { opacity: '1' },
          '50%':      { opacity: '0.55' },
        },
        shimmer: {
          from: { translate: '-100% 0' },
          to:   { translate: '100% 0' },
        },
        spin: {
          to: { rotate: '360deg' },
        },
      },

      animation: {
        'fade-in':    'fade-in 250ms cubic-bezier(0.4, 0, 0.2, 1) both',
        'fade-in-up': 'fade-in-up 400ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'slide-up':   'slide-up 400ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'scale-in':   'scale-in 250ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'glow-pulse': 'glow-pulse 2.2s ease-in-out infinite',
        'glow-pulse-danger': 'glow-pulse-danger 1.4s ease-in-out infinite',
        'bar-pulse':  'bar-pulse 1.8s ease-in-out infinite',
        shimmer:      'shimmer 1.6s linear infinite',
        spin:         'spin 1s linear infinite',
      },
    },
  },

  plugins: [],
}

export default config
