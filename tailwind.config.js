/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        embercrest: '#DC2626',
        tidewarden: '#2563EB',
        stonehaven: '#92400E',
        galewing: '#0891B2',
        voidthorn: '#7C3AED',
      },
    },
  },
  plugins: [],
};
