import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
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
        const gatewayCss = resolve(target, 'assets/gateway.css');
        if (existsSync(gatewayCss)) {
          const hash = createHash('sha256').update(readFileSync(gatewayCss)).digest('hex').slice(0, 8);
          for (const layoutPath of ['gateway_fragments/layout.html', 'gateway_fragments/auth_layout.html']) {
            const layoutFile = resolve(target, layoutPath);
            if (!existsSync(layoutFile)) continue;
            const layout = readFileSync(layoutFile, 'utf8');
            writeFileSync(
              layoutFile,
              layout.replace('${theme.spec.version}', `\${theme.spec.version + '-${hash}'}`)
            );
          }
        }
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
