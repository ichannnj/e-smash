/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        court: {
          bg: "#080C16",
          surface: "#0F1623",
          "surface-pressed": "#131D2E",
          "surface-green": "#0B221B",
          "surface-accent": "#243B1B",
          "surface-info": "#0E2439",
          violet: "#8B5CF6",
          gold: "#EAB308",
          border: "#1E293B",
          "border-green": "#164438",
          primary: "#10B981",
          "primary-pressed": "#059669",
          accent: "#A3E635",
          info: "#38BDF8",
          muted: "#8E9BB0",
          subtle: "#64748B",
          warning: "#F59E0B",
          "warning-surface": "#291F0E",
          "warning-border": "#6B4E16",
          danger: "#F87171",
          "danger-surface": "#2A1219",
          "danger-border": "#6B2133",
          "on-primary": "#04120D",
        },
      },
    },
  },
  plugins: [],
};
