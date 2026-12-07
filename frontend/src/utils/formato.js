/**
 * @file formato.js
 * @description Formateadores compartidos (teléfono, nombres, fechas y edad).
 */

/**
 * Formatea un teléfono progresivamente a `(XXX)XXX-XXXX` mientras se escribe.
 * En BD siempre se guardan 10 dígitos limpios.
 * @param {string} valor
 */
export const formatearTelefono = (valor) => {
    const digitos = String(valor || '').replace(/\D/g, '').slice(0, 10);
    if (digitos.length < 3) return digitos;
    if (digitos.length === 3) return String(valor || '').endsWith(')') ? `(${digitos})` : digitos;
    if (digitos.length <= 6) return `(${digitos.slice(0, 3)})${digitos.slice(3)}`;
    return `(${digitos.slice(0, 3)})${digitos.slice(3, 6)}-${digitos.slice(6, 10)}`;
};

/** "NOMBRE APATERNO AMATERNO" en mayúsculas. */
export const nombreCompleto = (p) => `${p?.nombre || ''} ${p?.aPaterno || ''} ${p?.aMaterno || ''}`.replace(/\s+/g, ' ').trim().toUpperCase();

/** Fecha local de hoy (u otra) en formato `YYYY-MM-DD`. */
export const fechaLocalISO = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Hora `HH:MM` a partir de un valor TIME serializado por Prisma (`1970-01-01THH:MM:00.000Z`). */
export const horaDeSlot = (valor) => {
    if (!valor) return '--:--';
    const m = String(valor).match(/T(\d{2}:\d{2})/) || String(valor).match(/^(\d{2}:\d{2})/);
    return m ? m[1] : String(valor).slice(0, 5);
};

/** "miércoles 02 de diciembre" (texto del panel del Administrador). */
export const diaSemanaDDdeMes = (fecha = new Date()) =>
    `${fecha.toLocaleDateString('es-MX', { weekday: 'long' })} ${String(fecha.getDate()).padStart(2, '0')} de ${fecha.toLocaleDateString('es-MX', { month: 'long' })}`;

/** Edad cumplida a hoy: fechaActual − fechaNacimiento. */
export const calcularEdad = (fechaNacimiento) => {
    if (!fechaNacimiento) return null;
    const nac = new Date(`${String(fechaNacimiento).slice(0, 10)}T12:00:00`);
    if (Number.isNaN(nac.getTime())) return null;
    const hoy = new Date();
    let edad = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad -= 1;
    return Math.max(0, edad);
};

/** Método de pago legible en MAYÚSCULAS y sin guiones bajos ("TARJETA_DE_DEBITO" → "TARJETA DE DEBITO"). */
export const metodoLegible = (m) => String(m || '').replace(/_/g, ' ').toUpperCase();

/** Métodos de pago aceptados (mismo texto que se muestra y se envía al backend). */
export const METODOS_PAGO = ['EFECTIVO', 'TARJETA DE DEBITO', 'TARJETA DE CREDITO', 'TRANSFERENCIA'];

/**
 * Nombre de facturación: SOLO el nombre (letras, espacios y . , ' &), sin RFC ni números.
 * @returns {boolean}
 */
export const esNombreFacturacionValido = (n) => /^[A-ZÁÉÍÓÚÜÑ.,'&\s]+$/.test(String(n || '').trim().toUpperCase()) && String(n).trim().length > 0;

/**
 * Último nombre de facturación capturado (para precargarlo al volver a facturar).
 * @param {string} apiUrl
 * @returns {Promise<string>}
 */
export const obtenerUltimoNombreFacturacion = async (apiUrl) => {
    try {
        const res = await fetch(`${apiUrl}/pagos/ultimo-nombre-facturacion`);
        const data = await res.json();
        return res.ok ? data.nombreFacturacion || '' : '';
    } catch {
        return '';
    }
};

/**
 * Vista previa del usuario de acceso que generará el backend: `<prefijo>.<primer nombre>` en minúsculas
 * y sin acentos (ej. `recep.laura`, `ter.sofia`). Si ya existe, el backend lo desempata con el apellido.
 * @param {'ter'|'recep'} prefijo
 * @param {string} nombre
 */
export const previewUsuario = (prefijo, nombre) => {
    const primero = String(nombre || '').trim().split(/\s+/)[0]
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
    return primero ? `${prefijo}.${primero}` : '';
};

/**
 * Usuario a mostrar en un formulario de edición: el actual si sigue correspondiendo al nombre,
 * o la vista previa del nuevo si se cambió el nombre.
 */
export const usuarioEnEdicion = (prefijo, nombre, actual) => {
    const base = previewUsuario(prefijo, nombre);
    return actual && base && String(actual).startsWith(base) ? actual : base;
};

/** Política de contraseñas: ≥1 MAYÚSCULA y ≥2 números (sensible a mayúsculas). */
export const cumplePoliticaPassword = (pass) => /[A-ZÁÉÍÓÚÑ]/.test(pass) && (String(pass).match(/\d/g) || []).length >= 2;

/** Limpia dígitos de nombres y apellidos mientras se captura, manteniendo mayúsculas. */
export const limpiarSoloNombre = (valor) => String(valor || '').replace(/\p{N}/gu, '').toUpperCase();

/** Valida que un nombre o apellido no esté vacío, no contenga números ni caracteres inválidos. */
export const esNombrePersonaValido = (valor) => {
    const texto = String(valor || '').trim().toUpperCase();
    return texto.length > 0 && !/\d/.test(texto) && /^[A-ZÁÉÍÓÚÜÑ\s.'-]+$/.test(texto);
};

/**
 * Fecha de baja (`fechaBaja`, columna DATE) en `YYYY-MM-DD`.
 * Los registros dados de baja antes de que existiera la columna no la tienen: se muestra "SIN REGISTRO".
 */
export const fechaBajaTexto = (fechaBaja) => (fechaBaja ? String(fechaBaja).slice(0, 10) : 'SIN REGISTRO');

/**
 * Cita relacionada con un pago: la propia cita pagada o, si es el cobro de una MULTA,
 * la cita que originó la multa (el pago de multa no tiene cita propia).
 */
export const citaDePago = (pago) => pago?.cita || pago?.multa?.cita || null;
