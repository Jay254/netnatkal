import animate from "tailwindcss-animate";

/**
 * Netnat & Kal Limited theme (see src/styles/design.css for the CSS tokens and component classes).
 *
 * Pages are written with Tailwind's stock palette (gray-*, blue-*, emerald-*, ...). Rather than rewrite
 * every class, those palettes are re-pointed at the design system's colours here, so the whole app
 * picks up the same neutrals, navy brand, and status colours.
 */

// Neutrals: --surface-2 … --ink from the design system.
const neutral = {
  50: "#F8FAF9",
  100: "#F1F5F3",
  200: "#E3E8E5",
  300: "#D3DAD6",
  400: "#94A099",
  500: "#6B7670",
  600: "#525E58",
  700: "#3D4A44",
  800: "#26332D",
  900: "#15211B",
  950: "#0B1410",
};

// Brand: pasture green, the --green tokens in design.css.
const brand = {
  50: "#E6F0EA", 100: "#CFE2D7", 200: "#A5C9B4", 300: "#74AB8B", 400: "#4A9169",
  500: "#2F8557", 600: "#1F5A3A", 700: "#174730", 800: "#103524", 900: "#12291D", 950: "#0A1911",
};

// --color-status-success
const success = {
  50: "#E9F7F0",
  100: "#CDEEDD",
  200: "#9EDCBD",
  300: "#66C597",
  400: "#34AF75",
  500: "#169A5B",
  600: "#128350",
  700: "#0F6B42",
  800: "#0C5535",
  900: "#0A452C",
  950: "#052619",
};

// --red
const danger = {
  50: "#FBEAEA",
  100: "#F7D4D4",
  200: "#EFA9A9",
  300: "#E57B7B",
  400: "#DD4F4F",
  500: "#D62828",
  600: "#BC1F1F",
  700: "#9B1A1A",
  800: "#7B1616",
  900: "#621313",
  950: "#380909",
};

// --amber / --gold
const amber = {
  50: "#FBF1DD",
  100: "#F7E4BC",
  200: "#EFCB85",
  300: "#E5B159",
  400: "#D4A017",
  500: "#B7791F",
  600: "#9C6419",
  700: "#7D4F15",
  800: "#613D12",
  900: "#4D310F",
  950: "#2B1A06",
};

/** @type {import('tailwindcss').Config} */
const config = {
  content: ["./src/{app,components,context,lib,services,views}/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        gray: neutral,
        slate: neutral,
        stone: neutral,
        zinc: neutral,
        neutral,
        blue: brand,
        indigo: brand,
        green: success,
        emerald: success,
        red: danger,
        rose: danger,
        amber,
        yellow: amber,

        brand: { DEFAULT: "#1F5A3A", dark: "#174730", deep: "#103524", light: "#E6F0EA", bright: "#2F8557", yolk: "#F5B82E", comb: "#D2402B" },
        page: "#F4F7F5",
        // Customer side (DESIGN.md): the cream page, its warm text and lines
        cream: "#FFF6DF",
        shop: { ink: "#2A1F0A", brown: "#6B4300", line: "#EBD9A6", field: "#9A8557" },
        // The first page: near-black bands, the off-white behind the top photo, and a pale red
        coal: { DEFAULT: "#1A1A1A", soft: "#242424", panel: "#1C1C1C", deep: "#161618" },
        snow: "#FAFAFA",
        // The sign-in page
        navy: "#0A1F44",
        sky: "#E8F4FD",
        blush: "#FDF1F1",
        ink: { DEFAULT: "#15211B", 2: "#3D4A44" },

        // shadcn/ui tokens (components/ui/*), as fixed colours from the design system
        border: "#E3E8E5",
        input: "#D3DAD6",
        ring: "#1F5A3A",
        background: "#F4F7F5",
        foreground: "#15211B",
        primary: { DEFAULT: "#1F5A3A", foreground: "#FFFFFF" },
        secondary: { DEFAULT: "#F1F5F3", foreground: "#15211B" },
        destructive: { DEFAULT: "#D62828", foreground: "#FFFFFF" },
        muted: { DEFAULT: "#F1F5F3", foreground: "#6B7670" },
        accent: { DEFAULT: "#F1F5F3", foreground: "#15211B" },
        popover: { DEFAULT: "#FFFFFF", foreground: "#15211B" },
        card: { DEFAULT: "#FFFFFF", foreground: "#15211B" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "sans-serif"],
        display: ["var(--font-display)", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
      },
      boxShadow: {
        // Customer side: barely there, as if the card lay on the page
        card: "0 0 .5px rgba(0,0,0,.14), 0 1px 1px rgba(0,0,0,.24)",
        nav: "0 1px 3px rgba(0,0,0,.1), 0 2px 2px rgba(0,0,0,.06), 0 0 2px rgba(0,0,0,.07)",
      },
      borderRadius: {
        lg: "10px",
        md: "8px",
        sm: "6px",
      },
    },
  },
  plugins: [animate],
};

export default config;
