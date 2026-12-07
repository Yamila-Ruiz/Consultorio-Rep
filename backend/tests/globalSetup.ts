import { execSync } from 'child_process';
import path from 'path';
import { urlBaseDePruebas } from './urlPruebas';

/**
 * Antes de toda la corrida: crea (o reinicia) la base de datos de pruebas con el esquema actual de Prisma.
 * `--force-reset` borra y recrea las tablas de `<nombre>_test`; la base real no se toca.
 */
export default function setup() {
    const url = urlBaseDePruebas();
    execSync('npx prisma db push --force-reset --skip-generate --accept-data-loss', {
        cwd: path.resolve(__dirname, '..'),
        env: { ...process.env, DATABASE_URL: url },
        stdio: 'pipe'
    });
}
