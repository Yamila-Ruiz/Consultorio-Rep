import { describe, expect, it } from 'vitest';
import { errorMonto, MONTO_MAXIMO } from '../../src/utils/montos';
import { aISO, fechaISOaUTC } from '../../src/utils/fechas';
import { esHashSha256, hashSha256, verificarContrasena } from '../../src/utils/seguridad';
import {
    candidatosNombreUsuario,
    esTextoSoloLetras,
    limpiarTelefono,
    normalizarTexto,
    validarContrasenaSegura
} from '../../src/utils/nombreUsuario';

describe('errorMonto (DECIMAL 10,2)', () => {
    it('acepta montos válidos', () => {
        expect(errorMonto('500')).toBeNull();
        expect(errorMonto(450.5)).toBeNull();
        expect(errorMonto('99999999.99')).toBeNull();
    });
    it('rechaza montos vacíos, cero, negativos o con formato inválido', () => {
        expect(errorMonto('')).toMatch(/obligatorio/);
        expect(errorMonto('0')).toMatch(/mayor a \$0\.00/);
        expect(errorMonto('-5')).toMatch(/inválido/);
        expect(errorMonto('12.345')).toMatch(/inválido/);
        expect(errorMonto('abc')).toMatch(/inválido/);
    });
    it('rechaza más de 8 dígitos enteros', () => {
        expect(errorMonto('123456789')).toMatch(/inválido/);
        expect(MONTO_MAXIMO).toBe(99999999.99);
    });
});

describe('fechas', () => {
    it('convierte YYYY-MM-DD a medianoche UTC', () => {
        expect(fechaISOaUTC('2026-03-15')?.toISOString()).toBe('2026-03-15T00:00:00.000Z');
        expect(aISO(new Date('2026-03-15T00:00:00Z'))).toBe('2026-03-15');
    });
    it('rechaza fechas imposibles o mal escritas', () => {
        expect(fechaISOaUTC('2026-02-31')).toBeNull();
        expect(fechaISOaUTC('15/03/2026')).toBeNull();
        expect(fechaISOaUTC(undefined)).toBeNull();
    });
});

describe('seguridad de contraseñas', () => {
    it('genera hashes SHA-256 y los verifica distinguiendo mayúsculas', () => {
        const hash = hashSha256('Clave12');
        expect(esHashSha256(hash)).toBe(true);
        expect(verificarContrasena('Clave12', hash)).toEqual({ valida: true, requiereMigracion: false });
        expect(verificarContrasena('clave12', hash).valida).toBe(false);
    });
    it('marca para migración las contraseñas semilla en texto plano', () => {
        expect(verificarContrasena('Clave12', 'Clave12')).toEqual({ valida: true, requiereMigracion: true });
    });
    it('exige 4-30 caracteres, una mayúscula y dos números', () => {
        expect(validarContrasenaSegura('Ab1')).toMatch(/entre 4 y 30/);
        expect(validarContrasenaSegura('clave12')).toMatch(/MAYÚSCULA/);
        expect(validarContrasenaSegura('Clave1')).toMatch(/2 números/);
        expect(validarContrasenaSegura('Clave12')).toBeNull();
    });
});

describe('textos y teléfonos', () => {
    it('solo admite letras, acentos y espacios', () => {
        expect(esTextoSoloLetras('maría josé')).toBe(true);
        expect(esTextoSoloLetras('Ñandú')).toBe(true);
        expect(esTextoSoloLetras('Juan2')).toBe(false);
        expect(esTextoSoloLetras('Ana-Sofía')).toBe(false);
        expect(esTextoSoloLetras('')).toBe(false);
    });
    it('normaliza espacios y mayúsculas', () => {
        expect(normalizarTexto('  ana   maria ')).toBe('ANA MARIA');
    });
    it('limpia teléfonos a 10 dígitos', () => {
        expect(limpiarTelefono('(312)123-4567')).toBe('3121234567');
        expect(limpiarTelefono('12345')).toBeNull();
    });
    it('genera nombres de usuario sin acentos', () => {
        const gen = candidatosNombreUsuario('TERAPEUTA', 'JOSÉ LUIS', 'NÚÑEZ');
        expect(gen.next().value).toBe('ter.jose');
        expect(gen.next().value).toBe('ter.jose.nunez');
        expect(gen.next().value).toBe('ter.jose.nunez2');
    });
});
