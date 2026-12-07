import { defineConfig } from 'vitest/config';
import { urlBaseDePruebas } from './tests/urlPruebas';

/**
 * Pruebas del backend:
 *  - `tests/unit`: utilidades puras (sin base de datos).
 *  - `tests/integracion`: API completa (Express + Prisma) contra una base de datos SEPARADA
 *    `<nombre>_test`, derivada de DATABASE_URL. Nunca se usa la base de datos real del consultorio.
 *
 * Los archivos se ejecutan uno tras otro porque comparten la misma base de datos de pruebas.
 */
export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/**/*.test.ts'],
        globalSetup: ['tests/globalSetup.ts'],
        fileParallelism: false,
        testTimeout: 20000,
        hookTimeout: 120000,
        env: { DATABASE_URL: urlBaseDePruebas() }
    }
});
