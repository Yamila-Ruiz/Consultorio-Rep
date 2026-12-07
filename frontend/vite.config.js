import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173
    },
    // Pruebas de componentes y utilidades (Vitest + Testing Library en un DOM simulado con jsdom)
    test: {
        environment: 'jsdom',
        include: ['src/**/*.test.{js,jsx}'],
        setupFiles: ['src/test/setup.js'],
        testTimeout: 15000
    }
});
