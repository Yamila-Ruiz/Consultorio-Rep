import { config } from 'dotenv';
import path from 'path';

/**
 * Devuelve la URL de la base de datos de PRUEBAS: la misma conexión de `.env` pero con el nombre de la base
 * terminado en `_test` (p. ej. `consultorio_db` → `consultorio_db_test`).
 * Si existe `TEST_DATABASE_URL` se usa tal cual. En cualquier caso se exige que el nombre termine en `_test`,
 * para que las pruebas (que borran tablas) nunca puedan apuntar a la base de datos real.
 */
export function urlBaseDePruebas(): string {
    config({ path: path.resolve(__dirname, '../.env'), quiet: true });
    const explicita = process.env.TEST_DATABASE_URL;
    const base = explicita || process.env.DATABASE_URL;
    if (!base) throw new Error('Define DATABASE_URL (o TEST_DATABASE_URL) en backend/.env para ejecutar las pruebas.');

    const url = new URL(base);
    let nombre = url.pathname.replace(/^\//, '');
    if (!explicita && !nombre.endsWith('_test')) nombre = `${nombre}_test`;
    if (!nombre.endsWith('_test')) throw new Error('La base de datos de pruebas debe terminar en "_test".');
    url.pathname = `/${nombre}`;
    return url.toString();
}
