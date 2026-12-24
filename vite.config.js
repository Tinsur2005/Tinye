import { haloThemePlugin } from '@halo-dev/vite-plugin-halo-theme';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [haloThemePlugin()],
  build: {
    target: 'es2020',
    cssMinify: true,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/tinye-[hash].js',
        assetFileNames: 'assets/tinye-[hash][extname]',
      },
    },
  },
});
