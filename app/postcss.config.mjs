// Tailwind v4 uses a dedicated PostCSS plugin; no Autoprefixer needed in the
// typical setup (Lightning CSS inside Tailwind handles vendor prefixes).
const config = {
  plugins: {
    '@tailwindcss/postcss': {},
  },
};

export default config;
