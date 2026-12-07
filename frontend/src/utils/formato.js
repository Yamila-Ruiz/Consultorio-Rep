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
    const digitos = String(valor || '')
        .replace(/\D/g, '')
        .slice(0, 10);
    if (digitos.length < 3) return digitos;
    if (digitos.length === 3) return String(valor || '').endsWith(')') ? `(${digitos})` : digitos;
    if (digitos.length <= 6) return `(${digitos.slice(0, 3)})${digitos.slice(3)}`;
    return `(${digitos.slice(0, 3)})${digitos.slice(3, 6)}-${digitos.slice(6, 10)}`;
};

/** "NOMBRE APATERNO AMATERNO" en mayúsculas. */
export const nombreCompleto = (p) =>
    `${p?.nombre || ''} ${p?.aPaterno || ''} ${p?.aMaterno || ''}`.replace(/\s+/g, ' ').trim().toUpperCase();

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
export const metodoLegible = (m) =>
    String(m || '')
        .replace(/_/g, ' ')
        .toUpperCase();

/** Métodos de pago aceptados (mismo texto que se muestra y se envía al backend). */
export const METODOS_PAGO = ['EFECTIVO', 'TARJETA DE DEBITO', 'TARJETA DE CREDITO', 'TRANSFERENCIA'];

/**
 * Nombre de facturación: SOLO el nombre (letras, espacios y . , ' &), sin RFC ni números.
 * @returns {boolean}
 */
export const esNombreFacturacionValido = (n) => esTextoSoloLetras(n);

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
    const primero = String(nombre || '')
        .trim()
        .split(/\s+/)[0]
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

/** Mientras se teclea: quita números y caracteres especiales (deja letras, acentos y espacios) y pasa a MAYÚSCULAS. */
export const limpiarSoloNombre = (valor) =>
    String(valor || '')
        .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s]/g, '')
        .replace(/\s{2,}/g, ' ')
        .replace(/^\s+/, '')
        .toUpperCase();

/**
 * Regla de captura de TODOS los textos tecleados (nombres, apellidos, especialidad, servicio,
 * descripción, nombre de facturación): solo letras, letras acentuadas (Á É Í Ó Ú Ü Ñ) y espacios
 * entre palabras. No se admiten números ni caracteres especiales (. , - ' & / # …).
 */
export const esTextoSoloLetras = (valor) =>
    /^[A-ZÁÉÍÓÚÜÑ]+( [A-ZÁÉÍÓÚÜÑ]+)*$/.test(
        String(valor || '')
            .trim()
            .toUpperCase()
    );

/** Valida un nombre o apellido (misma regla que `esTextoSoloLetras`). */
export const esNombrePersonaValido = (valor) => esTextoSoloLetras(valor);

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

/** Suma (o resta) días a una fecha `YYYY-MM-DD` y la devuelve en el mismo formato. */
export const sumarDiasISO = (iso, dias) => {
    if (!iso) return '';
    const [a, m, d] = iso.split('-').map(Number);
    return fechaLocalISO(new Date(a, m - 1, d + dias));
};

/**
 * Regla de TODOS los filtros por periodo: la fecha "Hasta" debe ser POSTERIOR a la fecha "Desde".
 * Si falta alguna de las dos no hay nada que validar (se filtra solo por la que exista).
 * @returns {string} Mensaje de error, o '' si el periodo es válido.
 */
export const errorPeriodo = (desde, hasta) =>
    desde && hasta && hasta <= desde ? 'La fecha "Hasta" debe ser posterior a la fecha "Desde".' : '';

/**
 * Montos de dinero. En la base de datos `servicio.costo`, `pago.monto` y `multa.monto` son `DECIMAL(10,2)`:
 * hasta 8 dígitos enteros y 2 decimales (máximo $99,999,999.99).
 */
export const MONTO_MAXIMO = 99999999.99;
const DIGITOS_ENTEROS_MONTO = 8;

/**
 * Limpia lo que se teclea en un campo de dinero: solo dígitos y un punto decimal, como máximo 8 enteros y
 * 2 decimales, sin ceros a la izquierda. Devuelve el texto tal cual se debe mostrar en el campo.
 */
export const limpiarMonto = (valor) => {
    const texto = String(valor ?? '')
        .replace(/,/g, '')
        .replace(/[^\d.]/g, '');
    const punto = texto.indexOf('.');
    const enteros = (punto === -1 ? texto : texto.slice(0, punto)).slice(0, DIGITOS_ENTEROS_MONTO).replace(/^0+(?=\d)/, '');
    if (punto === -1) return enteros;
    const decimales = texto
        .slice(punto + 1)
        .replace(/\./g, '')
        .slice(0, 2);
    return `${enteros || '0'}.${decimales}`;
};

/** Da formato de 2 decimales a un monto capturado (p. ej. al salir del campo): "350" → "350.00". */
export const formatearMonto = (valor) => (valor === '' || valor == null || isNaN(Number(valor)) ? '' : Number(valor).toFixed(2));

/**
 * Valida un monto de dinero.
 * @param {string|number} valor
 * @param {{ requerido?: boolean }} [opciones]
 * @returns {string} Mensaje de error, o '' si el monto es válido.
 */
export const errorMonto = (valor, { requerido = true } = {}) => {
    const texto = String(valor ?? '').trim();
    if (!texto) return requerido ? 'Captura el monto.' : '';
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(texto)) return 'Monto inválido: máximo 8 dígitos enteros y 2 decimales.';
    const n = Number(texto);
    if (n <= 0) return 'El monto debe ser mayor a $0.00.';
    if (n > MONTO_MAXIMO) return 'El monto no puede superar $99,999,999.99.';
    return '';
};

/** Muestra un monto como dinero: 1234.5 → "$1,234.50". */
export const formatoMoneda = (valor) =>
    `$${Number(valor || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
