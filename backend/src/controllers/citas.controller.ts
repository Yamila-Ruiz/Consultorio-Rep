import { Request, Response } from 'express';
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
                multa: true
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
    constructor(public status: number, mensaje: string) {
        super(mensaje);
    }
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
        const creada = await prisma.$transaction(async (tx) => {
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

            await tx.slotdisponibilidad.update({
                where: { idSlot: slot.idSlot },
                data: { estado: false }
            });

            return tx.cita.create({
                data: {
                    idPaciente: Number(idPaciente),
                    idServicio: Number(idServicio),
                    idSlot: slot.idSlot,
                    esPrimeraSesion: Boolean(esPrimeraSesion),
                    estado: 'AGENDADA',
                    multaGenerada: false
                }
            });
        });

        res.status(201).json(creada);
    } catch (error: any) {
        if (error instanceof ErrorAgenda) {
            return void res.status(error.status).json({ error: error.message });
        }
        if (error?.message === 'SLOT_NO_DISPONIBLE') {
            return void res.status(409).json({ error: 'El horario seleccionado ya no está disponible' });
        }
        console.error('Error al crear cita:', error);
        res.status(500).json({ error: 'Error al agendar cita' });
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
 *  - INASISTENCIA genera multa automática únicamente si la cita estaba CONFIRMADA.
 *  - CANCELADA libera el horario (`slotdisponibilidad.estado = true`).
 */
export const updateCitaEstado = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const estadoNuevo = String(req.body?.estado || '').trim().toUpperCase();

    if (!(estadoNuevo in TRANSICIONES)) {
        return void res.status(400).json({ error: 'Estado de cita inválido' });
    }

    try {
        const actualizada = await prisma.$transaction(async (tx) => {
            const cita = await tx.cita.findUnique({ where: { idCita: id } });
            if (!cita) throw new Error('CITA_NO_EXISTE');
            if (!TRANSICIONES[cita.estado].includes(estadoNuevo)) {
                throw new Error(`TRANSICION:${cita.estado}`);
            }

            if (estadoNuevo === 'CANCELADA') {
                await tx.slotdisponibilidad.update({ where: { idSlot: cita.idSlot }, data: { estado: true } });
            }

            let multaCreada = cita.multaGenerada;
            if (estadoNuevo === 'INASISTENCIA' && cita.estado === 'CONFIRMADA' && !cita.multaGenerada) {
                await tx.multa.create({
                    data: { idCita: cita.idCita, monto: COSTO_MULTA_FIJO, estado: 'PENDIENTE', fechaGeneracion: hoyUTC() }
                });
                multaCreada = true;
            }

            return tx.cita.update({
                where: { idCita: id },
                data: {
                    estado: estadoNuevo as any,
                    multaGenerada: multaCreada,
                    // Momento exacto del registro de asistencia
                    ...(estadoNuevo === 'ATENDIDA' ? { fechaAtencion: new Date() } : {})
                }
            });
        });

        res.json(actualizada);
    } catch (error: any) {
        if (error?.message === 'CITA_NO_EXISTE') return void res.status(404).json({ error: 'Cita no encontrada' });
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
