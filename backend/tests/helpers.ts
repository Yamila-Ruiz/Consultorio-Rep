/**
 * Utilidades compartidas por las pruebas de integración: limpieza de la base de datos de pruebas,
 * fechas relativas a hoy y creación rápida de registros base (terapeuta, paciente, servicio, horario).
 */
import request from 'supertest';
import app from '../src/app';
import prisma from '../src/config/prisma';
import { hashSha256 } from '../src/utils/seguridad';

export { app, prisma, request };

/** Borra todas las tablas respetando las llaves foráneas (solo se ejecuta contra `<nombre>_test`). */
export async function limpiarBD() {
    if (!String(process.env.DATABASE_URL).match(/_test(\?|$)/)) {
        throw new Error('Abortado: las pruebas solo pueden limpiar una base de datos que termine en "_test".');
    }
    await prisma.facturacion.deleteMany();
    await prisma.multa.deleteMany();
    await prisma.pago.deleteMany();
    await prisma.cita.updateMany({ data: { idCitaOrigen: null } });
    await prisma.cita.deleteMany();
    await prisma.slotdisponibilidad.deleteMany();
    await prisma.paciente.deleteMany();
    await prisma.servicio.deleteMany();
    await prisma.terapeuta.deleteMany();
    await prisma.recepcionista.deleteMany();
    await prisma.usuario.deleteMany();
}

/** Fecha `YYYY-MM-DD` (zona local) desplazada `dias` respecto a hoy. */
export function fechaRelativa(dias: number): string {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** `YYYY-MM-DD` → `Date` a medianoche UTC (formato de las columnas DATE). */
export const fechaUTC = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/** Fecha de nacimiento para alguien con `anios` años cumplidos (con margen de un mes). */
export function nacimientoConEdad(anios: number): string {
    const d = new Date();
    d.setFullYear(d.getFullYear() - anios);
    d.setMonth(d.getMonth() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

let consecutivo = 0;

/** Crea un terapeuta activo (con su usuario) directamente en la base de datos. */
export async function crearTerapeuta(nombre = 'ANA') {
    consecutivo += 1;
    const usuario = await prisma.usuario.create({
        data: { nombreUsuario: `ter.prueba${consecutivo}`, contrasena: hashSha256('Clave12'), rol: 'TERAPEUTA' }
    });
    return prisma.terapeuta.create({
        data: {
            nombre,
            aPaterno: 'LOPEZ',
            aMaterno: 'DIAZ',
            contactoTelefonico: '3121234567',
            especialidad: 'LENGUAJE',
            idUsuario: usuario.idUsuario
        }
    });
}

/** Crea un paciente activo asignado al terapeuta indicado. */
export function crearPaciente(idTerapeuta: number, nombre = 'LUIS') {
    return prisma.paciente.create({
        data: {
            nombre,
            aPaterno: 'PEREZ',
            aMaterno: 'GOMEZ',
            fechaNacimiento: fechaUTC(nacimientoConEdad(8)),
            contactoTelefonico: '3127654321',
            fechaRegistro: fechaUTC(fechaRelativa(0)),
            idTerapeuta
        }
    });
}

/** Crea un servicio activo con el costo indicado. */
export function crearServicio(costo = 500) {
    return prisma.servicio.create({ data: { nombre: 'TERAPIA DE LENGUAJE', descripcion: 'SESION INDIVIDUAL', costo } });
}

/** Crea un horario libre (1 hora) del terapeuta, a `dias` días de hoy. */
export function crearSlot(idTerapeuta: number, dias = 1, hora = 16) {
    return prisma.slotdisponibilidad.create({
        data: {
            idTerapeuta,
            fecha: fechaUTC(fechaRelativa(dias)),
            inicio: new Date(Date.UTC(1970, 0, 1, hora)),
            fin: new Date(Date.UTC(1970, 0, 1, hora + 1)),
            estado: true
        }
    });
}
