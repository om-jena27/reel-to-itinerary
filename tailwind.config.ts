import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        pine: "#0d1326",
        abyss: "#070a14",
        mist: "#eef2ff",
        sage: "#94a3b8",
        marigold: "#38bdf8", // primary sky accent
        amberGlow: "#818cf8", // indigo highlight
        coral: "#fb7185", // refined rose for errors/delete
        emeraldGlass: "#2dd4bf", // crisp aqua/mint status
        cyanGlass: "#7dd3fc", // ice sky
      },
      fontFamily: {
        display: ["'Libre Caslon Text'", "Georgia", "serif"],
        sans: ["'Plus Jakarta Sans'", "system-ui", "-apple-system", "sans-serif"],
      },
      boxShadow: {
        glass: "0 20px 52px -14px rgba(2, 6, 23, 0.65), inset 0 1px 0 0 rgba(255, 255, 255, 0.18)",
        "glass-sm": "0 8px 24px -8px rgba(2, 6, 23, 0.45), inset 0 1px 0 0 rgba(255, 255, 255, 0.14)",
        "glass-glow": "0 0 0 1px rgba(56, 189, 248, 0.35), 0 12px 32px -8px rgba(99, 102, 241, 0.42)",
      },
      animation: {
        "float-slow": "floatSlow 18s ease-in-out infinite",
        "float-slower": "floatSlower 24s ease-in-out infinite",
        "pulse-soft": "pulseSoft 4s ease-in-out infinite",
        "fade-up": "fadeUp 0.45s cubic-bezier(0.16, 1, 0.3, 1) forwards",
      },
      keyframes: {
        floatSlow: {
          "0%, 100%": { transform: "translate3d(0px, 0px, 0px) scale(1)" },
          "33%": { transform: "translate3d(40px, -30px, 0px) scale(1.06)" },
          "66%": { transform: "translate3d(-25px, 25px, 0px) scale(0.96)" },
        },
        floatSlower: {
          "0%, 100%": { transform: "translate3d(0px, 0px, 0px) scale(1)" },
          "50%": { transform: "translate3d(-45px, -25px, 0px) scale(1.08)" },
        },
        pulseSoft: {
          "0%, 100%": { opacity: "0.7" },
          "50%": { opacity: "1" },
        },
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
