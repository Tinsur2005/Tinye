import { cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { haloThemePlugin } from '@halo-dev/vite-plugin-halo-theme';
import { defineConfig } from 'vite';

function copyGatewayTemplates() {
  return {
    name: 'copy-gateway-templates',
    closeBundle() {
      const source = resolve(process.cwd(), 'gateway');
      const target = resolve(process.cwd(), 'templates');
      if (existsSync(source)) {
        cpSync(source, target, { recursive: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [haloThemePlugin(), copyGatewayTemplates()],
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
