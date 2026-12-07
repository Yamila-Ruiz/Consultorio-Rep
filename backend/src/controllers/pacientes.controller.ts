/**
 * @file pacientes.controller.ts
 * @description Gestión de pacientes con permisos diferenciados por rol:
 *  - ADMINISTRADOR: puede modificar TODOS los campos, incluida `fechaRegistro`; da de baja y reactiva.
 *  - RECEPCIONISTA: registra y edita, pero NO captura ni modifica `idPaciente` ni `fechaRegistro`.
 *  - TERAPEUTA: solo lectura.
 */
import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { esNombrePersonaValido, limpiarTelefono, normalizarTexto } from '../utils/nombreUsuario';
import { aISO, fechaISOaUTC, hoyUTC } from '../utils/fechas';
import { obtenerRolSolicitante } from '../utils/rolSolicitante';

/** Rango de edad atendido por el consultorio (terapia infantil y adolescente). */
export const EDAD_MINIMA = 3;
export const EDAD_MAXIMA = 17;

/**
 * Calcula la edad cumplida a la fecha actual (fechaActual − fechaNacimiento).
 * @param fechaNacimiento Fecha `DATE` (medianoche UTC).
 */
const calcularEdad = (fechaNacimiento: Date): number => {
    const hoy = hoyUTC();
    let edad = hoy.getUTCFullYear() - fechaNacimiento.getUTCFullYear();
    const mes = hoy.getUTCMonth() - fechaNacimiento.getUTCMonth();
    if (mes < 0 || (mes === 0 && hoy.getUTCDate() < fechaNacimiento.getUTCDate())) edad -= 1;
    return Math.max(0, edad);
};

/**
 * GET /api/pacientes
 * Lista pacientes con su terapeuta, citas, `edad` calculada y `ultimaCitaAgendada`
 * = fecha de la ÚLTIMA cita que se AGENDÓ (la creada más recientemente, mayor `idCita`, sin contar canceladas).
 *   Puede ser anterior o posterior al día de la consulta. La usan las vistas de Recepcionista y Terapeuta.
 */
export const getPacientes = async (_req: Request, res: Response) => {
    try {
        const lista = await prisma.paciente.findMany({
            include: {
                terapeuta: true,
                cita: { include: { slotdisponibilidad: true, servicio: true }, orderBy: { idCita: 'desc' } }
            },
            orderBy: [{ aPaterno: 'asc' }, { aMaterno: 'asc' }, { nombre: 'asc' }]
        });

        res.json(
            lista.map((p) => {
                // `p.cita` viene ordenado por idCita desc → el primero no cancelado es el último agendado
                const ultimaAgendada = p.cita.find((c) => c.estado !== 'CANCELADA');
                return {
                    ...p,
                    activo: p.estado, // alias de compatibilidad con vistas existentes
                    edad: calcularEdad(p.fechaNacimiento),
                    ultimaCitaAgendada: ultimaAgendada ? aISO(ultimaAgendada.slotdisponibilidad.fecha) : null
                };
            })
        );
    } catch (error) {
        console.error('Error al obtener pacientes:', error);
        res.status(500).json({ error: 'Error al obtener pacientes' });
    }
};

/**
 * Valida los campos comunes de alta/edición.
 * @returns Mensaje de error o `null`.
 */
const validarDatosPaciente = (datos: {
    nombre: string;
    aPaterno: string;
    aMaterno: string;
    fechaNacimiento: Date | null;
    telefono: string | null;
}): string | null => {
    if (!datos.nombre || !datos.aPaterno || !datos.aMaterno) return 'Ningún campo puede quedar vacío.';
    if (!esNombrePersonaValido(datos.nombre) || !esNombrePersonaValido(datos.aPaterno) || !esNombrePersonaValido(datos.aMaterno)) {
        return 'Nombre y apellidos solo admiten letras, acentos y espacios (sin números ni caracteres especiales).';
    }
    if (datos.nombre.length > 50 || datos.aPaterno.length > 50 || datos.aMaterno.length > 50) {
        return 'Nombre y apellidos admiten máximo 50 caracteres.';
    }
    if (!datos.fechaNacimiento) return 'La fecha de nacimiento no es válida.';
    if (datos.fechaNacimiento > hoyUTC()) return 'La fecha de nacimiento no puede ser futura.';
    // Regla de negocio: el consultorio solo atiende pacientes de 3 a 17 años cumplidos
    const edad = calcularEdad(datos.fechaNacimiento);
    if (edad < EDAD_MINIMA || edad > EDAD_MAXIMA) {
        return `El paciente debe tener entre ${EDAD_MINIMA} y ${EDAD_MAXIMA} años (edad calculada: ${edad}).`;
    }
    if (!datos.telefono) return 'El teléfono debe tener exactamente 10 dígitos.';
    return null;
};

/**
 * POST /api/pacientes
 * Registra un paciente. `idPaciente` lo asigna MySQL (auto-incremental).
 * `fechaRegistro` solo la puede fijar el Administrador; para Recepcionista siempre es HOY.
 */
export const createPaciente = async (req: Request, res: Response) => {
    const rol = obtenerRolSolicitante(req);
    if (rol === 'TERAPEUTA') return void res.status(403).json({ error: 'No tienes permiso para registrar pacientes.' });

    const { nombre, aPaterno, aMaterno, fechaNacimiento, contactoTelefonico, idTerapeuta, fechaRegistro } = req.body ?? {};
    const datos = {
        nombre: normalizarTexto(nombre),
        aPaterno: normalizarTexto(aPaterno),
        aMaterno: normalizarTexto(aMaterno),
        fechaNacimiento: fechaISOaUTC(fechaNacimiento),
        telefono: limpiarTelefono(contactoTelefonico)
    };
    const errorValidacion = validarDatosPaciente(datos);
    if (errorValidacion) return void res.status(400).json({ error: errorValidacion });
    if (!idTerapeuta) return void res.status(400).json({ error: 'Debes asignar un terapeuta.' });

    const registro = rol === 'ADMINISTRADOR' && fechaRegistro ? fechaISOaUTC(fechaRegistro) : hoyUTC();
    if (!registro) return void res.status(400).json({ error: 'La fecha de registro no es válida.' });

    try {
        const terapeuta = await prisma.terapeuta.findUnique({ where: { idTerapeuta: Number(idTerapeuta) } });
        if (!terapeuta || !terapeuta.activo) return void res.status(400).json({ error: 'El terapeuta asignado no está activo.' });

        const nuevo = await prisma.paciente.create({
            data: {
                nombre: datos.nombre,
                aPaterno: datos.aPaterno,
                aMaterno: datos.aMaterno,
                fechaNacimiento: datos.fechaNacimiento!,
                contactoTelefonico: datos.telefono!,
                estado: true,
                fechaRegistro: registro,
                idTerapeuta: terapeuta.idTerapeuta
            }
        });
        res.status(201).json({ ...nuevo, activo: nuevo.estado });
    } catch (error) {
        console.error('Error al crear paciente:', error);
        res.status(500).json({ error: 'Error al registrar paciente' });
    }
};

/**
 * PUT /api/pacientes/:id
 * Actualiza un paciente (también se usa para reactivar con `{ estado: true }`).
 *
 * Validaciones críticas:
 *  - `idPaciente` nunca se modifica (es la PK de la URL; se ignora en el body).
 *  - `fechaRegistro` solo se acepta si el solicitante es ADMINISTRADOR.
 *  - Los campos no enviados conservan su valor; los enviados no pueden quedar vacíos.
 */
export const updatePaciente = async (req: Request, res: Response) => {
    const rol = obtenerRolSolicitante(req);
    if (rol === 'TERAPEUTA') return void res.status(403).json({ error: 'No tienes permiso para modificar pacientes.' });

    const id = Number(req.params.id);
    const { nombre, aPaterno, aMaterno, fechaNacimiento, contactoTelefonico, idTerapeuta, estado, activo, fechaRegistro } = req.body ?? {};

    try {
        const actual = await prisma.paciente.findUnique({ where: { idPaciente: id } });
        if (!actual) return void res.status(404).json({ error: 'Paciente no encontrado' });

        const datos = {
            nombre: nombre !== undefined ? normalizarTexto(nombre) : actual.nombre,
            aPaterno: aPaterno !== undefined ? normalizarTexto(aPaterno) : actual.aPaterno,
            aMaterno: aMaterno !== undefined ? normalizarTexto(aMaterno) : actual.aMaterno,
            fechaNacimiento: fechaNacimiento !== undefined ? fechaISOaUTC(fechaNacimiento) : actual.fechaNacimiento,
            telefono: contactoTelefonico !== undefined ? limpiarTelefono(contactoTelefonico) : actual.contactoTelefonico
        };
        const errorValidacion = validarDatosPaciente(datos);
        if (errorValidacion) return void res.status(400).json({ error: errorValidacion });

        let nuevaFechaRegistro = actual.fechaRegistro;
        if (rol === 'ADMINISTRADOR' && fechaRegistro !== undefined) {
            const f = fechaISOaUTC(fechaRegistro);
            if (!f) return void res.status(400).json({ error: 'La fecha de registro no es válida.' });
            nuevaFechaRegistro = f;
        }

        const estadoFinal = estado !== undefined ? Boolean(estado) : activo !== undefined ? Boolean(activo) : actual.estado;
        // Fecha de baja: se registra al pasar de activo a baja y se limpia al reactivar
        const fechaBaja = estadoFinal ? null : actual.estado ? hoyUTC() : actual.fechaBaja;

        const actualizado = await prisma.paciente.update({
            where: { idPaciente: id },
            data: {
                nombre: datos.nombre,
                aPaterno: datos.aPaterno,
                aMaterno: datos.aMaterno,
                fechaNacimiento: datos.fechaNacimiento!,
                contactoTelefonico: datos.telefono!,
                idTerapeuta: idTerapeuta !== undefined && idTerapeuta !== '' ? Number(idTerapeuta) : actual.idTerapeuta,
                estado: estadoFinal,
                fechaBaja,
                fechaRegistro: nuevaFechaRegistro
            }
        });
        res.json({ ...actualizado, activo: actualizado.estado });
    } catch (error) {
        console.error('Error al actualizar paciente:', error);
        res.status(500).json({ error: 'Error al actualizar paciente' });
    }
};

/**
 * DELETE /api/pacientes/:id
 * Baja lógica (`estado = false`) registrando la fecha de baja; se conserva el historial de citas y pagos.
 */
export const deletePaciente = async (req: Request, res: Response) => {
    if (obtenerRolSolicitante(req) === 'TERAPEUTA') {
        return void res.status(403).json({ error: 'No tienes permiso para dar de baja pacientes.' });
    }
    const id = Number(req.params.id);
    try {
        await prisma.paciente.update({ where: { idPaciente: id }, data: { estado: false, fechaBaja: hoyUTC() } });
        res.json({ mensaje: 'Paciente dado de baja correctamente' });
    } catch (error) {
        console.error('Error al dar de baja paciente:', error);
        res.status(500).json({ error: 'Error al dar de baja paciente' });
    }
};
