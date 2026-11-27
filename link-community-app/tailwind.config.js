/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#142d3b',
        sea: '#5f988f',
        paper: '#f5f7f5',
      },
    },
  },
  plugins: [],
}
