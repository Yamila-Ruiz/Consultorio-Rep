/**
 * @file fechas.ts
 * @description Helpers de fecha para columnas MySQL `DATE` / `TIME` manejadas por Prisma.
 *
 * Prisma serializa los `DATE` como medianoche UTC. Si se guarda `new Date()` directamente, en México (UTC-6)
 * cualquier registro hecho después de las 18:00 quedaría con la fecha del día siguiente. Por eso todas las
 * fechas "de hoy" se construyen con los componentes LOCALES del servidor y se fijan a medianoche UTC.
 */

/**
 * Convierte un texto `YYYY-MM-DD` a `Date` en medianoche UTC (formato que Prisma espera para `@db.Date`).
 * @param fechaStr Fecha ISO (solo se usan los primeros 10 caracteres).
 * @returns `Date` válido o `null` si el texto no es una fecha real.
 */
export const fechaISOaUTC = (fechaStr: unknown): Date | null => {
    const texto = String(fechaStr ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
    const [y, m, d] = texto.split('-').map(Number);
    const fecha = new Date(Date.UTC(y, m - 1, d));
    // Rechaza fechas imposibles como 2026-02-31 (que JS "desbordaría" a marzo)
    if (fecha.getUTCFullYear() !== y || fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) return null;
    return fecha;
};

/** Fecha de HOY (zona horaria local del servidor) expresada como medianoche UTC. */
export const hoyUTC = (): Date => {
    const ahora = new Date();
    return new Date(Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()));
};

/** Primer día del mes en curso (zona local) expresado como medianoche UTC. */
export const inicioMesUTC = (): Date => {
    const ahora = new Date();
    return new Date(Date.UTC(ahora.getFullYear(), ahora.getMonth(), 1));
};

/** Serializa un `Date` de columna `DATE` a `YYYY-MM-DD`. */
export const aISO = (fecha: Date): string => fecha.toISOString().slice(0, 10);
