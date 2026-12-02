import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: "#0F2A44", light: "#1B3A5C", dark: "#0A1E33" },
        teal: { DEFAULT: "#0E7C7B", dark: "#0A5E5D", light: "#E6F2F2" },
        amber: { DEFAULT: "#F2A900" },
      },
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
export default config;
