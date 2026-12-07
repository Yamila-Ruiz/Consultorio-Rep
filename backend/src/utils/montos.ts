// --- src/utils/montos.ts ---

/**
 * Las columnas de dinero (`servicio.costo`, `pago.monto`, `multa.monto`) son `DECIMAL(10,2)`:
 * hasta 8 dígitos enteros y 2 decimales, es decir, como máximo 99,999,999.99.
 */
export const MONTO_MAXIMO = 99999999.99;

/**
 * Valida un monto de dinero recibido en el body (número o texto).
 * @returns Mensaje de error, o `null` si el monto es válido (mayor a 0, ≤ 8 enteros y ≤ 2 decimales).
 */
export function errorMonto(valor: unknown): string | null {
    const texto = String(valor ?? '').trim();
    if (!texto) return 'El monto es obligatorio.';
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(texto)) return 'Monto inválido: máximo 8 dígitos enteros y 2 decimales.';
    const n = Number(texto);
    if (!(n > 0)) return 'El monto debe ser mayor a $0.00.';
    if (n > MONTO_MAXIMO) return 'El monto no puede superar $99,999,999.99.';
    return null;
}
