import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../config/prisma';
import { hoyUTC } from '../utils/fechas';

const COSTO_MULTA_FIJO = 200.0;

export const getCitas = async (_req: Request, res: Response) => {
    try {
        const citas = await prisma.cita.findMany({
            include: {
                paciente: true,
                servicio: true,
                slotdisponibilidad: { include: { terapeuta: true } },
                pago: { include: { facturacionDetalle: true } },
                multa: true,
                reagendamiento: { select: { idCita: true } }
            },
            orderBy: { idCita: 'desc' }
        });
        res.json(
            citas.map((c) => ({
                ...c,
                servicio: c.servicio ? { ...c.servicio, precio: c.servicio.costo } : null,
                pago: c.pago ? { ...c.pago, metodo: c.pago.metodo.replace(/_/g, ' ') } : null
            }))
        );
    } catch (error) {
        console.error('Error al obtener citas:', error);
        res.status(500).json({ error: 'Error al obtener citas' });
    }
};

/** Error de negocio con código HTTP, lanzado dentro de la transacción de `createCita`. */
class ErrorAgenda extends Error {
    constructor(
        public status: number,
        mensaje: string
    ) {
        super(mensaje);
    }
}

async function validarUnaCitaPorDia(tx: Prisma.TransactionClient, idPaciente: number, fecha: Date, idCitaExcluida?: number) {
    const existente = await tx.cita.findFirst({
        where: {
            idPaciente,
            estado: { not: 'CANCELADA' },
            slotdisponibilidad: { fecha },
            ...(idCitaExcluida === undefined ? {} : { idCita: { not: idCitaExcluida } })
        },
        select: { idCita: true }
    });
    if (existente) throw new ErrorAgenda(409, 'El paciente ya tiene una cita para esa fecha.');
}

/**
 * POST /api/citas   Body: `{ idPaciente, idServicio, idSlot, esPrimeraSesion }`
 *
 * Reglas de negocio (validadas en una sola transacción):
 *  - Paciente y servicio deben existir y estar ACTIVOS.
 *  - **El horario debe pertenecer al terapeuta asignado al paciente** (obligatorio).
 *  - El horario se agenda a partir del día siguiente.
 *  - El horario debe estar libre (`estado = true` y sin cita vigente); al agendar se marca ocupado.
 *
 * @returns 201 con la cita creada · 400 datos inválidos · 404 inexistentes · 409 horario ocupado.
 */
export const createCita = async (req: Request, res: Response) => {
    const { idPaciente, idServicio, idSlot, esPrimeraSesion } = req.body;
    if (!idPaciente || !idServicio || !idSlot) {
        return void res.status(400).json({ error: 'Paciente, servicio y horario son obligatorios' });
    }

    try {
        const creada = await prisma.$transaction(
            async (tx) => {
                const paciente = await tx.paciente.findUnique({ where: { idPaciente: Number(idPaciente) } });
                if (!paciente) throw new ErrorAgenda(404, 'El paciente no existe.');
                if (!paciente.estado) throw new ErrorAgenda(400, 'El paciente está dado de baja.');

                const servicio = await tx.servicio.findUnique({ where: { idServicio: Number(idServicio) } });
                if (!servicio) throw new ErrorAgenda(404, 'El servicio no existe.');
                if (!servicio.activo) throw new ErrorAgenda(400, 'El servicio está inactivo.');

                const slot = await tx.slotdisponibilidad.findUnique({
                    where: { idSlot: Number(idSlot) },
                    include: { cita: { where: { estado: { not: 'CANCELADA' } } } }
                });
                if (!slot) throw new ErrorAgenda(404, 'El horario no existe.');
                if (slot.idTerapeuta !== paciente.idTerapeuta) {
                    throw new ErrorAgenda(400, 'El horario no pertenece al terapeuta asignado al paciente.');
                }
                if (slot.fecha.getTime() <= hoyUTC().getTime()) {
                    throw new ErrorAgenda(400, 'Las citas se agendan a partir del día siguiente.');
                }
                if (!slot.estado || slot.cita.length) throw new Error('SLOT_NO_DISPONIBLE');
                await validarUnaCitaPorDia(tx, paciente.idPaciente, slot.fecha);

                const reserva = await tx.slotdisponibilidad.updateMany({
                    where: { idSlot: slot.idSlot, estado: true },
                    data: { estado: false }
                });
                if (!reserva.count) throw new Error('SLOT_NO_DISPONIBLE');

                return tx.cita.create({
                    data: {
                        idPaciente: Number(idPaciente),
                        idServicio: Number(idServicio),
                        idSlot: slot.idSlot,
                        esPrimeraSesion: Boolean(esPrimeraSesion),
                        estado: 'AGENDADA',
                        fechaCambioEstado: new Date(),
                        multaGenerada: false
                    }
                });
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        );

        res.status(201).json(creada);
    } catch (error: any) {
        if (error instanceof ErrorAgenda) {
            return void res.status(error.status).json({ error: error.message });
        }
        if (error?.message === 'SLOT_NO_DISPONIBLE') {
            return void res.status(409).json({ error: 'El horario seleccionado ya no está disponible' });
        }
        if (error?.code === 'P2034') {
            return void res.status(409).json({ error: 'La agenda cambió. Vuelve a consultar los horarios disponibles.' });
        }
        console.error('Error al crear cita:', error);
        res.status(500).json({ error: 'Error al agendar cita' });
    }
};

export const reagendarCita = async (req: Request, res: Response) => {
    const idCita = Number(req.params.id);
    const idSlot = Number(req.body?.idSlot);
    if (!Number.isSafeInteger(idCita) || idCita <= 0 || !Number.isSafeInteger(idSlot) || idSlot <= 0) {
        return void res.status(400).json({ error: 'Selecciona un horario válido.' });
    }

    try {
        const reagendada = await prisma.$transaction(
            async (tx) => {
                const cita = await tx.cita.findUnique({
                    where: { idCita },
                    include: { paciente: true, reagendamiento: true, slotdisponibilidad: { include: { terapeuta: true } } }
                });
                if (!cita) throw new ErrorAgenda(404, 'No se encontró la cita.');
                if (
                    !['AGENDADA', 'CONFIRMADA', 'REAGENDADA', 'INASISTENCIA'].includes(cita.estado) ||
                    (cita.estado === 'INASISTENCIA' && cita.reagendamiento)
                ) {
                    throw new ErrorAgenda(409, 'Esta cita ya no se puede reagendar.');
                }
                if (!cita.paciente.estado) throw new ErrorAgenda(400, 'El paciente está dado de baja.');
                const destino = await tx.slotdisponibilidad.findFirst({
                    where: { idSlot, idTerapeuta: cita.paciente.idTerapeuta, fecha: { gt: hoyUTC() }, estado: true },
                    select: { fecha: true }
                });
                if (!destino) throw new ErrorAgenda(409, 'El horario ya no está disponible para este paciente.');
                await validarUnaCitaPorDia(tx, cita.idPaciente, destino.fecha, cita.estado === 'INASISTENCIA' ? undefined : idCita);

                const reserva = await tx.slotdisponibilidad.updateMany({
                    where: {
                        idSlot,
                        idTerapeuta: cita.paciente.idTerapeuta,
                        fecha: { gt: hoyUTC() },
                        estado: true,
                        terapeuta: { activo: true },
                        cita: { none: { estado: { not: 'CANCELADA' } } }
                    },
                    data: { estado: false }
                });
                if (!reserva.count) throw new ErrorAgenda(409, 'El horario ya no está disponible para este paciente.');

                const fechaCambioEstado = new Date();
                if (cita.estado === 'INASISTENCIA') {
                    return tx.cita.create({
                        data: {
                            idPaciente: cita.idPaciente,
                            idServicio: cita.idServicio,
                            idSlot,
                            idCitaOrigen: idCita,
                            esPrimeraSesion: cita.esPrimeraSesion,
                            estado: 'REAGENDADA',
                            fechaCambioEstado
                        }
                    });
                }

                const actualizada = await tx.cita.update({
                    where: { idCita },
                    data: { idSlot, estado: 'REAGENDADA', fechaCambioEstado }
                });
                if (cita.slotdisponibilidad.terapeuta.activo) {
                    await tx.slotdisponibilidad.update({ where: { idSlot: cita.idSlot }, data: { estado: true } });
                }
                return actualizada;
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        );
        res.json(reagendada);
    } catch (error) {
        if (error instanceof ErrorAgenda) return void res.status(error.status).json({ error: error.message });
        if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) {
            return void res.status(409).json({ error: 'La agenda cambió. Vuelve a seleccionar el horario.' });
        }
        console.error('Error al reagendar cita:', error);
        res.status(500).json({ error: 'Error al reagendar la cita.' });
    }
};

/**
 * Transiciones de estado permitidas (máquina de estados de la cita).
 *  - AGENDADA   → CONFIRMADA | CANCELADA | INASISTENCIA
 *  - CONFIRMADA → ATENDIDA (registro de asistencia) | CANCELADA | INASISTENCIA
 *  - ATENDIDA, CANCELADA, INASISTENCIA son estados finales.
 */
const TRANSICIONES: Record<string, string[]> = {
    AGENDADA: ['CONFIRMADA', 'CANCELADA', 'INASISTENCIA'],
    REAGENDADA: ['CONFIRMADA', 'CANCELADA', 'INASISTENCIA'],
    CONFIRMADA: ['ATENDIDA', 'CANCELADA', 'INASISTENCIA'],
    ATENDIDA: [],
    CANCELADA: [],
    INASISTENCIA: []
};

/**
 * PUT /api/citas/:id/estado   Body: `{ estado }`
 *
 * Reglas de negocio:
 *  - La ASISTENCIA solo se registra sobre una cita CONFIRMADA (CONFIRMADA → ATENDIDA) y guarda
 *    en `fechaAtencion` la fecha/hora exacta del registro (base del módulo Asistencias).
 *  - INASISTENCIA genera SIEMPRE una multa automática PENDIENTE (desde AGENDADA, REAGENDADA o CONFIRMADA),
 *    salvo que la cita ya tenga una multa vigente.
 *  - CANCELADA libera el horario (`slotdisponibilidad.estado = true`).
 */
export const updateCitaEstado = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const estadoNuevo = String(req.body?.estado || '')
        .trim()
        .toUpperCase();

    if (!(estadoNuevo in TRANSICIONES)) {
        return void res.status(400).json({ error: 'Estado de cita inválido' });
    }

    try {
        const actualizada = await prisma.$transaction(
            async (tx) => {
                const cita = await tx.cita.findUnique({ where: { idCita: id } });
                if (!cita) throw new Error('CITA_NO_EXISTE');
                if (!TRANSICIONES[cita.estado].includes(estadoNuevo)) {
                    throw new Error(`TRANSICION:${cita.estado}`);
                }

                if (estadoNuevo === 'CANCELADA') {
                    await tx.slotdisponibilidad.update({ where: { idSlot: cita.idSlot }, data: { estado: true } });
                }

                let multaCreada = cita.multaGenerada;
                if (estadoNuevo === 'INASISTENCIA' && !cita.multaGenerada) {
                    const vigente = await tx.multa.findFirst({ where: { idCita: cita.idCita, estado: { in: ['PENDIENTE', 'PAGADA'] } } });
                    if (!vigente)
                        await tx.multa.create({
                            data: { idCita: cita.idCita, monto: COSTO_MULTA_FIJO, estado: 'PENDIENTE', fechaGeneracion: hoyUTC() }
                        });
                    multaCreada = true;
                }

                const fechaCambioEstado = new Date();
                return tx.cita.update({
                    where: { idCita: id },
                    data: {
                        estado: estadoNuevo as any,
                        fechaCambioEstado,
                        multaGenerada: multaCreada,
                        ...(estadoNuevo === 'ATENDIDA' ? { fechaAtencion: fechaCambioEstado } : {})
                    }
                });
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        );

        res.json(actualizada);
    } catch (error: any) {
        if (error?.message === 'CITA_NO_EXISTE') return void res.status(404).json({ error: 'Cita no encontrada' });
        if (error?.code === 'P2034') return void res.status(409).json({ error: 'La agenda cambió. Vuelve a consultar la cita.' });
        if (String(error?.message).startsWith('TRANSICION:')) {
            const desde = String(error.message).split(':')[1];
            const msg =
                estadoNuevo === 'ATENDIDA'
                    ? 'Solo se puede registrar asistencia de una cita CONFIRMADA.'
                    : `No se puede cambiar una cita ${desde} a ${estadoNuevo}.`;
            return void res.status(409).json({ error: msg });
        }
        console.error('Error al actualizar estado de cita:', error);
        res.status(500).json({ error: 'Error al actualizar estado de cita' });
    }
};
