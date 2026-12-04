/**
 * @file seguridad.ts
 * @description Utilidades criptográficas para el manejo de contraseñas.
 *
 * Política del sistema:
 *  - Las contraseñas se almacenan como hash **SHA-256** en hexadecimal (64 caracteres).
 *  - La comparación es sensible a mayúsculas/minúsculas porque se hashea el texto exacto.
 *  - Compatibilidad con datos semilla: si un registro antiguo quedó guardado en texto plano,
 *    se acepta la comparación directa y el controlador lo migra a SHA-256 tras un login exitoso.
 */
import { createHash, timingSafeEqual } from 'crypto';

/** Expresión que identifica un hash SHA-256 en hexadecimal (mayúsculas o minúsculas). */
const PATRON_SHA256 = /^[a-f0-9]{64}$/i;

/**
 * Genera el hash SHA-256 (hex en minúsculas) de una contraseña en texto plano.
 * @param contrasenaPlano Texto exacto capturado por el usuario (no se recorta ni se cambia de caja).
 * @returns Hash hexadecimal de 64 caracteres.
 */
export const hashSha256 = (contrasenaPlano: string): string =>
    createHash('sha256').update(String(contrasenaPlano ?? ''), 'utf8').digest('hex');

/**
 * Indica si el valor almacenado ya tiene formato de hash SHA-256.
 * @param valor Contenido de la columna `usuario.contrasena`.
 */
export const esHashSha256 = (valor: string): boolean => PATRON_SHA256.test(String(valor ?? ''));

/**
 * Comparación en tiempo constante para evitar ataques de temporización.
 * @returns `true` solo si ambas cadenas son idénticas byte a byte.
 */
const compararSeguro = (a: string, b: string): boolean => {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
};

/**
 * Verifica una contraseña capturada contra el valor almacenado en BD.
 *
 * Reglas:
 *  1. Si lo almacenado es un hash SHA-256 → se hashea la captura y se compara (hex sin distinción de caja,
 *     ya que algunos scripts semilla de MySQL `SHA2(...,256)` devuelven minúsculas y otros mayúsculas).
 *  2. Si lo almacenado NO es hash (semilla heredada en texto plano) → comparación directa y estricta.
 *
 * @param contrasenaPlano Contraseña capturada en el formulario.
 * @param almacenada Valor de `usuario.contrasena`.
 * @returns `{ valida, requiereMigracion }` — `requiereMigracion` es `true` cuando la contraseña era válida
 *          pero estaba guardada en texto plano y debe re-guardarse como SHA-256.
 */
export const verificarContrasena = (
    contrasenaPlano: string,
    almacenada: string
): { valida: boolean; requiereMigracion: boolean } => {
    const guardada = String(almacenada ?? '');
    if (esHashSha256(guardada)) {
        return { valida: compararSeguro(hashSha256(contrasenaPlano), guardada.toLowerCase()), requiereMigracion: false };
    }
    const valida = compararSeguro(String(contrasenaPlano ?? ''), guardada);
    return { valida, requiereMigracion: valida };
};
