import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        slateBg: '#0B0F19',
        slateSurface: '#131A29',
        slateBorder: '#1F2937',
        corporateBlue: '#3B82F6',
        statusEmerald: '#10B981',
        statusAmber: '#F59E0B',
        statusRed: '#EF4444',
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
