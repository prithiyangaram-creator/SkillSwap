/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#FAF7F2",
        foreground: "#171412",
        primary: {
          DEFAULT: "#FF5A36",
          foreground: "#FAF7F2",
        },
        secondary: {
          DEFAULT: "#7A8B7A",
          foreground: "#FAF7F2",
        },
        card: {
          DEFAULT: "#ffffff",
          foreground: "#171412",
        },
        border: "#e5e0d8",
        muted: {
          DEFAULT: "#f0ece4",
          foreground: "#6b6762",
        }
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        serif: ['Fraunces', 'serif'],
      },
    },
  },
  plugins: [],
}
