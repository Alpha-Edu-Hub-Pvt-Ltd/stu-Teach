/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./features/**/*.{js,jsx,ts,tsx}"
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#EFF6FF",
          100: "#DBEAFE",
          500: "#0066FF",
          600: "#0055D4",
          700: "#0044AA",
        },
        sky: {
          top: "#2997FF",
          mid: "#64B8FF",
          bottom: "#A6DCFF",
        },
      },
    },
  },
  plugins: [],
};
