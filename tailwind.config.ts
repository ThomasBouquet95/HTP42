import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "var(--font-sans)",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      // Type scale. The app's working text size is 13px (`text-xs`), with 11px
      // (`text-[11px]`) for labels and meta and 14px (`text-sm`) for emphasis.
      // Nothing renders below 11px.
      fontSize: {
        xs: ["0.8125rem", { lineHeight: "1.2rem" }],
      },
      colors: {
        brand: {
          50: "#e9f4ff",
          100: "#d2e9ff",
          200: "#a6d4ff",
          300: "#7abeff",
          400: "#4ca8ff",
          500: "#1E91F9",
          600: "#1E91F9",
          700: "#1474d0",
          800: "#0d5ca6",
          900: "#08447e",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
