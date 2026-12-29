const config = {
  plugins: {
    // Inline the @imports first, so src/app/globals.css is processed as one file and the rules keep their order.
    "postcss-import": {},
    tailwindcss: {},
    autoprefixer: {},
  },
};

export default config;
