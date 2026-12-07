import { describe, expect, it } from 'vitest';
import {
    calcularEdad,
    citaDePago,
    cumplePoliticaPassword,
    errorMonto,
    errorPeriodo,
    esTextoSoloLetras,
    fechaBajaTexto,
    fechaLocalISO,
    formatearMonto,
    formatearTelefono,
    formatoMoneda,
    horaDeSlot,
    limpiarMonto,
    limpiarSoloNombre,
    metodoLegible,
    nombreCompleto,
    sumarDiasISO
} from './formato.js';

describe('captura de textos', () => {
    it('limpiarSoloNombre quita números y caracteres especiales y pasa a MAYÚSCULAS', () => {
        expect(limpiarSoloNombre('maría3 josé!')).toBe('MARÍA JOSÉ');
        expect(limpiarSoloNombre('  ana   ')).toBe('ANA ');
        expect(limpiarSoloNombre("o'brien-ñandú")).toBe('OBRIENÑANDÚ');
    });

    it('esTextoSoloLetras solo acepta letras, acentos y espacios entre palabras', () => {
        expect(esTextoSoloLetras('Terapia de lenguaje')).toBe(true);
        expect(esTextoSoloLetras('Sesión 60 min')).toBe(false);
        expect(esTextoSoloLetras('A.B.')).toBe(false);
        expect(esTextoSoloLetras('')).toBe(false);
    });

    it('nombreCompleto une nombre y apellidos en mayúsculas', () => {
        expect(nombreCompleto({ nombre: 'ana', aPaterno: 'lópez', aMaterno: '' })).toBe('ANA LÓPEZ');
    });

    it('formatearTelefono aplica (XXX)XXX-XXXX mientras se escribe', () => {
        expect(formatearTelefono('3121234567')).toBe('(312)123-4567');
        expect(formatearTelefono('31212')).toBe('(312)12');
        expect(formatearTelefono('31212345678999')).toBe('(312)123-4567');
    });

    it('cumplePoliticaPassword exige una mayúscula y dos números', () => {
        expect(cumplePoliticaPassword('Clave12')).toBe(true);
        expect(cumplePoliticaPassword('clave12')).toBe(false);
        expect(cumplePoliticaPassword('Clave1')).toBe(false);
    });
});

describe('fechas y periodos', () => {
    it('errorPeriodo exige que "Hasta" sea posterior a "Desde"', () => {
        expect(errorPeriodo('2026-12-01', '2026-12-31')).toBe('');
        expect(errorPeriodo('2026-12-01', '2026-12-01')).toMatch(/posterior/);
        expect(errorPeriodo('2026-12-10', '2026-12-01')).toMatch(/posterior/);
        expect(errorPeriodo('2026-12-10', '')).toBe('');
    });

    it('sumarDiasISO cruza meses y años', () => {
        expect(sumarDiasISO('2026-12-31', 1)).toBe('2027-01-01');
        expect(sumarDiasISO('2026-03-01', -1)).toBe('2026-02-28');
        expect(sumarDiasISO('', 1)).toBe('');
    });

    it('fechaLocalISO y horaDeSlot dan formato YYYY-MM-DD y HH:MM', () => {
        expect(fechaLocalISO(new Date(2026, 0, 5))).toBe('2026-01-05');
        expect(horaDeSlot('1970-01-01T16:00:00.000Z')).toBe('16:00');
        expect(horaDeSlot(null)).toBe('--:--');
    });

    it('calcularEdad cuenta solo años cumplidos', () => {
        const hoy = new Date();
        const cumpleManana = new Date(hoy.getFullYear() - 10, hoy.getMonth(), hoy.getDate() + 1);
        expect(calcularEdad(fechaLocalISO(cumpleManana))).toBe(9);
        expect(calcularEdad(fechaLocalISO(new Date(hoy.getFullYear() - 10, hoy.getMonth(), hoy.getDate())))).toBe(10);
        expect(calcularEdad('')).toBeNull();
    });

    it('fechaBajaTexto muestra SIN REGISTRO cuando no hay fecha', () => {
        expect(fechaBajaTexto('2026-12-06T00:00:00.000Z')).toBe('2026-12-06');
        expect(fechaBajaTexto(null)).toBe('SIN REGISTRO');
    });
});

describe('dinero (DECIMAL 10,2)', () => {
    it('limpiarMonto deja solo 8 enteros y 2 decimales', () => {
        expect(limpiarMonto('$1,250.759')).toBe('1250.75');
        expect(limpiarMonto('1234567890')).toBe('12345678');
        expect(limpiarMonto('007')).toBe('7');
        expect(limpiarMonto('.5')).toBe('0.5');
        expect(limpiarMonto('1.2.3')).toBe('1.23');
        expect(limpiarMonto('abc')).toBe('');
    });

    it('formatearMonto da 2 decimales', () => {
        expect(formatearMonto('350')).toBe('350.00');
        expect(formatearMonto('')).toBe('');
    });

    it('errorMonto valida obligatorio, mayor a cero y formato', () => {
        expect(errorMonto('')).toMatch(/Captura/);
        expect(errorMonto('', { requerido: false })).toBe('');
        expect(errorMonto('0.00')).toMatch(/mayor a/);
        expect(errorMonto('12.345')).toMatch(/inválido/);
        expect(errorMonto('99999999.99')).toBe('');
    });

    it('formatoMoneda muestra $ con separador de miles', () => {
        expect(formatoMoneda(1234.5)).toBe('$1,234.50');
        expect(formatoMoneda(null)).toBe('$0.00');
    });
});

describe('pagos', () => {
    it('metodoLegible quita guiones bajos', () => {
        expect(metodoLegible('tarjeta_de_debito')).toBe('TARJETA DE DEBITO');
    });

    it('citaDePago usa la cita de la multa cuando el pago es un cobro de multa', () => {
        const cita = { idCita: 7 };
        expect(citaDePago({ cita })).toBe(cita);
        expect(citaDePago({ cita: null, multa: { cita } })).toBe(cita);
        expect(citaDePago({})).toBeNull();
    });
});
