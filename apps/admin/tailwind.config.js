/** Своя гама реклами: єдиний акцент FINEKO (зелений) на нейтральному тлі. */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { slate: { 50: 'rgb(var(--s-50) / <alpha-value>)', 100: 'rgb(var(--s-100) / <alpha-value>)', 200: 'rgb(var(--s-200) / <alpha-value>)', 300: 'rgb(var(--s-300) / <alpha-value>)', 400: 'rgb(var(--s-400) / <alpha-value>)', 500: 'rgb(var(--s-500) / <alpha-value>)', 600: 'rgb(var(--s-600) / <alpha-value>)', 700: 'rgb(var(--s-700) / <alpha-value>)', 800: 'rgb(var(--s-800) / <alpha-value>)', 900: 'rgb(var(--s-900) / <alpha-value>)', 950: 'rgb(var(--s-950) / <alpha-value>)' }, brand: { DEFAULT: 'rgb(var(--brand) / <alpha-value>)', dark: 'rgb(var(--brand-dark) / <alpha-value>)', light: 'rgb(var(--brand-light) / <alpha-value>)' },
        // «violet-*» у коді тепер означає єдиний акцент FINEKO (див. index.css); змінити акцент = змінити змінні --a-*.
        violet: Object.fromEntries([200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => [n, `rgb(var(--a-${n}) / <alpha-value>)`])) },
      fontSize: { xs: ['12px', '16px'], sm: ['14px', '20px'], base: ['16px', '24px'], lg: ['20px', '28px'], xl: ['20px', '28px'], '2xl': ['28px', '36px'], '3xl': ['28px', '36px'] },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
