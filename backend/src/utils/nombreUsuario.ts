/**
 * @file nombreUsuario.ts
 * @description Reglas de negocio para cuentas de usuario: generación del `nombreUsuario`,
 * política de contraseñas y normalización de teléfonos.
 */

/** Roles que reciben un nombre de usuario autogenerado. */
export type RolPersonal = 'TERAPEUTA' | 'RECEPCIONISTA';

/**
 * Normaliza texto de nombres: recorta, colapsa espacios dobles y convierte a MAYÚSCULAS.
 * @param valor Texto capturado.
 */
export const normalizarTexto = (valor: unknown): string =>
    String(valor ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();

/**
 * Valida nombres y apellidos de personas: no permite dígitos (`0-9`) ni caracteres ajenos a nombres.
 */
export const esNombrePersonaValido = (valor: unknown): boolean => esTextoSoloLetras(valor);

/**
 * Regla para todo texto capturado (nombres, apellidos, especialidad, servicio, descripción, facturación):
 * solo letras, letras acentuadas (Á É Í Ó Ú Ü Ñ) y espacios entre palabras; sin números ni caracteres especiales.
 */
export function esTextoSoloLetras(valor: unknown): boolean {
    return /^[A-ZÁÉÍÓÚÜÑ]+( [A-ZÁÉÍÓÚÜÑ]+)*$/.test(normalizarTexto(valor));
}

/** Prefijo del usuario de acceso por rol (formato de los datos existentes: `recep.laura`, `ter.carlos`). */
const PREFIJO_USUARIO: Record<RolPersonal, string> = { TERAPEUTA: 'ter', RECEPCIONISTA: 'recep' };

/**
 * Convierte texto a "slug" de usuario: minúsculas, sin acentos ni caracteres especiales.
 * Ej.: "Sofía" → "sofia", "De la Cruz" → "delacruz".
 */
const slugUsuario = (valor: unknown): string =>
    String(valor ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

/**
 * Candidatos de usuario de acceso, en orden de preferencia:
 *  1. `<prefijo>.<primer nombre>`               → `ter.carlos`
 *  2. `<prefijo>.<primer nombre>.<apaterno>`    → `ter.carlos.gomez` (si el 1 ya existe)
 *  3. `<prefijo>.<primer nombre>.<apaterno>N`   → `ter.carlos.gomez2`, `...3`, …
 *
 * @param rol Rol del personal.
 * @param nombre Nombre(s); se usa solo el primero.
 * @param aPaterno Apellido paterno (para desempatar).
 */
export function* candidatosNombreUsuario(rol: RolPersonal, nombre: string, aPaterno: string): Generator<string> {
    const base = `${PREFIJO_USUARIO[rol]}.${slugUsuario(String(nombre).trim().split(/\s+/)[0])}`;
    yield base;
    const conApellido = `${base}.${slugUsuario(aPaterno)}`;
    yield conApellido;
    for (let n = 2; n < 1000; n += 1) yield `${conApellido}${n}`;
}

/**
 * Genera un usuario de acceso ÚNICO (`recep.xxx` / `ter.xxx`) consultando la tabla `usuario`.
 * No se edita manualmente: se recalcula cuando el Administrador cambia nombre o apellido paterno.
 *
 * @param buscar Función que indica si un nombre ya está ocupado por OTRO usuario.
 * @returns Primer candidato libre.
 */
export const generarNombreUsuarioUnico = async (
    rol: RolPersonal,
    nombre: string,
    aPaterno: string,
    buscar: (candidato: string) => Promise<boolean>
): Promise<string> => {
    for (const candidato of candidatosNombreUsuario(rol, nombre, aPaterno)) {
        if (!(await buscar(candidato))) return candidato;
    }
    throw new Error('No fue posible generar un nombre de usuario único');
};

/**
 * Etiqueta visible del perfil: ROL + nombre con el que se registró, en MAYÚSCULAS.
 * Ej.: "RECEPCIONISTA LAURA". (El usuario de acceso sigue siendo `recep.laura`.)
 */
export const etiquetaPerfil = (rol: string, nombre?: string | null): string => normalizarTexto(`${rol} ${nombre ?? ''}`);

/**
 * Valida la política de contraseñas del sistema.
 *  - Sensible a mayúsculas/minúsculas (no se transforma el texto).
 *  - Longitud de 4 a 30 caracteres.
 *  - Al menos **1 letra MAYÚSCULA** y **2 dígitos**.
 *
 * @param contrasena Contraseña en texto plano.
 * @returns Mensaje de error o `null` si cumple la política.
 */
export const validarContrasenaSegura = (contrasena: string): string | null => {
    const pass = String(contrasena ?? '');
    if (pass.length < 4 || pass.length > 30) {
        return 'La contraseña debe tener entre 4 y 30 caracteres.';
    }
    if (!/[A-ZÁÉÍÓÚÑ]/.test(pass)) {
        return 'La contraseña debe incluir al menos una letra MAYÚSCULA.';
    }
    if ((pass.match(/\d/g) || []).length < 2) {
        return 'La contraseña debe incluir al menos 2 números.';
    }
    return null;
};

/**
 * Limpia un teléfono a sus dígitos. La BD guarda siempre 10 dígitos "limpios";
 * el formato visual `(XXX)XXX-XXXX` lo aplica el frontend.
 *
 * @param valor Teléfono capturado (con o sin formato).
 * @returns Cadena de 10 dígitos o `null` si no tiene exactamente 10.
 */
export const limpiarTelefono = (valor: unknown): string | null => {
    const digitos = String(valor ?? '').replace(/\D/g, '');
    return digitos.length === 10 ? digitos : null;
};
