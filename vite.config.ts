import { defineConfig, type Plugin } from 'vite';

/**
 * Lib builds keep whitespace, so the indented css`` blocks cost kilobytes. Comments go and
 * whitespace runs become one space. Safe here: no css`` block interpolates or quotes spaces.
 */
const squashCss: Plugin = {
  name: 'squash-css-literals',
  transform(code, id) {
    if (!id.includes('/src/') || !code.includes('css`')) return null;
    return code.replace(
      /\bcss`([^`]*)`/g,
      (_, body: string) =>
        `css\`${body
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\s+/g, ' ')
          .trim()}\``,
    );
  },
};

export default defineConfig({
  plugins: [squashCss],
  build: {
    lib: {
      entry: 'src/leapmotor-mate-card.ts',
      formats: ['es'],
      fileName: () => 'leapmotor-mate-card.js',
    },
  },
});
