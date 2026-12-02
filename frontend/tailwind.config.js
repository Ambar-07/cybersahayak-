/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: { '2xl': '1400px' },
    },
    extend: {
      colors: {
        /* ── shadcn/ui semantic tokens ── */
        border:      'hsl(var(--border))',
        input:       'hsl(var(--input))',
        ring:        'hsl(var(--ring))',
        background:  'hsl(var(--background))',
        foreground:  'hsl(var(--foreground))',
        primary: {
          DEFAULT:    'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT:    'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT:    'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT:    'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT:    'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT:    'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT:    'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        /* ── CyberSahayak brand tokens ── */
        cs: {
          bg:         'var(--cs-bg)',
          surface:    'var(--cs-surface)',
          mid:        'var(--cs-surface-mid)',
          on:         'var(--cs-on-surface)',
          onVar:      'var(--cs-on-surface-var)',
          outline:    'var(--cs-outline)',
          outlineVar: 'var(--cs-outline-var)',
          primary:    'var(--cs-primary)',
          cont:       'var(--cs-primary-cont)',
          secondary:  'var(--cs-secondary)',
          success:    'var(--cs-success)',
          danger:     'var(--cs-danger)',
        },
        /* ── New Organic/Semantic Palette ── */
        warmInk: '#0D0F0B',
        warmCream: '#EFE9DD',
        semanticSafe: '#7CE07A',
        semanticDanger: '#E0685A',
        semanticCaution: '#D9A441',
      },
      borderRadius: {
        lg:  'var(--radius)',
        md:  'calc(var(--radius) - 2px)',
        sm:  'calc(var(--radius) - 4px)',
        xs:  '4px',
        xl:  '16px',
        pill:'9999px',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        serif: ['Fraunces', 'Georgia', 'serif'],
        display: ['Fraunces', 'Georgia', 'serif'],
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to:   { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to:   { height: '0' },
        },
        fadeUp: {
          from: { opacity: '0', transform: 'translateY(16px) scale(0.98)' },
          to:   { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up':   'accordion-up 0.2s ease-out',
        'fade-up':        'fadeUp 0.5s cubic-bezier(0.16,1,0.3,1) forwards',
        'shimmer':        'shimmer 2s linear infinite',
        'bounce-slow':    'bounce 3s infinite',
        'pulse-slow':     'pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      boxShadow: {
        'stripe-1':  'rgba(0,55,112,0.08) 0 1px 3px',
        'stripe-2':  'rgba(0,55,112,0.08) 0 8px 24px, rgba(0,55,112,0.04) 0 2px 6px',
        'glow-primary': '0 0 24px rgba(16,185,129,0.35)',
        'glow-green':   '0 4px 14px rgba(16,185,129,0.3)',
        'bloom': '0 0 60px -15px rgba(124,224,122,0.4), 0 0 30px -5px rgba(124,224,122,0.3)',
      },
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
};
