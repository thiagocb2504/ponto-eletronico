/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Pré-otimiza o roteador do DOM: se o Vite descobrir essa dependência com a página aberta, ele recarrega com duas
  // cópias do React e a tela quebra com "Invalid hook call".
  optimizeDeps: { include: ['react-router/dom'] },
  server: {
    port: 4200,
    // Em desenvolvimento, /api vai para o backend: mesma origem, sem CORS (igual ao Caddy em produção).
    proxy: {
      '/api': 'http://localhost:8080',
      '/actuator': 'http://localhost:8080',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/configurar-testes.ts'],
  },
});
