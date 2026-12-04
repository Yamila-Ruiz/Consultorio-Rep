import { Request, Response } from 'express';
import prisma from '../config/prisma';

const crearHoraUTC = (horaStr: string): Date => {
    const [h, m] = horaStr.split(':').map(Number);
    return new Date(Date.UTC(1970, 0, 1, h || 0, m || 0, 0));
};

const crearFechaUTC = (fechaStr: string): Date => {
    const [y, m, d] = fechaStr.split('-').map(Number);
    return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 0, 0, 0));
};

export const getSlots = async (req: Request, res: Response) => {
    try {
        const { idTerapeuta, fecha, soloDisponibles } = req.query;
        const where: any = {};

        if (idTerapeuta) where.idTerapeuta = Number(idTerapeuta);
        if (fecha) where.fecha = crearFechaUTC(String(fecha));
        // Disponible = marcado libre Y sin cita vigente (protege contra datos inconsistentes: slot libre con cita AGENDADA)
        if (soloDisponibles === 'true') {
            where.estado = true;
            where.cita = { none: { estado: { not: 'CANCELADA' } } };
        }

        const slots = await prisma.slotdisponibilidad.findMany({
            where,
            include: {
                terapeuta: true,
                cita: {
                    include: {
                        paciente: true,
                        servicio: true
                    }
                }
            },
            orderBy: [{ fecha: 'asc' }, { inicio: 'asc' }]
        });

        // Exponemos también horaInicio y horaFin como alias para compatibilidad directa con el frontend
        res.json(
            slots.map((s) => ({
                ...s,
                horaInicio: s.inicio,
                horaFin: s.fin
            }))
        );
    } catch (error) {
        console.error('Error al obtener slots:', error);
        res.status(500).json({ error: 'Error al obtener horarios de disponibilidad' });
    }
};

export const createSlot = async (req: Request, res: Response) => {
    const { idTerapeuta, fecha, horaInicio, horaFin, inicio, fin } = req.body;
    const hInicioStr = horaInicio || inicio;
    const hFinStr = horaFin || fin;

    if (!idTerapeuta || !fecha || !hInicioStr || !hFinStr) {
        return void res.status(400).json({ error: 'Todos los campos del horario son obligatorios' });
    }

    try {
        const fechaDate = crearFechaUTC(String(fecha));
        const inicioDate = crearHoraUTC(String(hInicioStr));
        const finDate = crearHoraUTC(String(hFinStr));

        if (finDate <= inicioDate) {
            return void res.status(400).json({ error: 'La hora de fin debe ser mayor a la hora de inicio' });
        }

        const existente = await prisma.slotdisponibilidad.findFirst({
            where: {
                idTerapeuta: Number(idTerapeuta),
                fecha: fechaDate,
                inicio: inicioDate
            }
        });

        if (existente) {
            return void res.status(409).json({ error: 'Ya existe un horario registrado en esa fecha y hora para este terapeuta' });
        }

        const nuevo = await prisma.slotdisponibilidad.create({
            data: {
                idTerapeuta: Number(idTerapeuta),
                fecha: fechaDate,
                inicio: inicioDate,
                fin: finDate,
                estado: true
            }
        });

        res.status(201).json(nuevo);
    } catch (error) {
        console.error('Error al crear slot:', error);
        res.status(500).json({ error: 'Error al crear horario de disponibilidad' });
    }
};

/**
 * POST /api/slots/recurrentes
 * Genera bloques de disponibilidad recurrentes de 1 hora para un terapeuta.
 *
 * Body: `{ idTerapeuta, fechaInicio, fechaFin, diasSemana?: number[] }`
 *  - `diasSemana`: días a repetir (1=Lunes … 5=Viernes, 6=Sábado). Si se omite se usan Lunes a Sábado.
 *  - Lunes a Viernes → bloques de 16:00 a 20:00. Sábado → bloques de 09:00 a 17:00. Domingo nunca.
 *  - `fechaFin` es la fecha límite (inclusive) hasta la que se repiten los horarios.
 *  - Se omiten bloques ya existentes (misma fecha y hora) para no duplicar.
 */
export const createSlotsRecurrentes = async (req: Request, res: Response) => {
    const { idTerapeuta, fechaInicio, fechaFin, duracionMinutos = 60, diasSemana } = req.body;
    // Días permitidos: lista enviada por el frontend (botones por día) o, por defecto, Lunes a Sábado
    const diasPermitidos = new Set<number>(
        Array.isArray(diasSemana) && diasSemana.length
            ? diasSemana.map(Number).filter((d: number) => d >= 1 && d <= 6)
            : [1, 2, 3, 4, 5, 6]
    );
    if (!idTerapeuta || !fechaInicio || !fechaFin) {
        return void res.status(400).json({ error: 'Terapeuta, fecha de inicio y fecha de fin son obligatorios' });
    }

    try {
        const inicio = crearFechaUTC(String(fechaInicio));
        const fin = crearFechaUTC(String(fechaFin));

        if (fin < inicio) {
            return void res.status(400).json({ error: 'La fecha de fin no puede ser menor a la fecha de inicio' });
        }

        const step = Number(duracionMinutos) || 60;
        const slotsACrear: {
            idTerapeuta: number;
            fecha: Date;
            inicio: Date;
            fin: Date;
            estado: boolean;
        }[] = [];

        const cursor = new Date(inicio);
        while (cursor <= fin) {
            const diaSemana = cursor.getUTCDay(); // 0 = domingo, 1..5 = lunes..viernes, 6 = sábado

            let horaApertura = -1;
            let horaCierre = -1;

            if (!diasPermitidos.has(diaSemana)) {
                // Día no seleccionado: no genera bloques
            } else if (diaSemana >= 1 && diaSemana <= 5) {
                // lunes a viernes: 16:00 a 20:00
                horaApertura = 16 * 60;
                horaCierre = 20 * 60;
            } else if (diaSemana === 6) {
                // sábado: 09:00 a 17:00
                horaApertura = 9 * 60;
                horaCierre = 17 * 60;
            }

            if (horaApertura !== -1) {
                for (let min = horaApertura; min + step <= horaCierre; min += step) {
                    const hIni = Math.floor(min / 60);
                    const mIni = min % 60;
                    const hFin = Math.floor((min + step) / 60);
                    const mFin = (min + step) % 60;

                    slotsACrear.push({
                        idTerapeuta: Number(idTerapeuta),
                        fecha: new Date(cursor),
                        inicio: new Date(Date.UTC(1970, 0, 1, hIni, mIni, 0)),
                        fin: new Date(Date.UTC(1970, 0, 1, hFin, mFin, 0)),
                        estado: true
                    });
                }
            }

            cursor.setUTCDate(cursor.getUTCDate() + 1);
        }

        if (slotsACrear.length === 0) {
            return void res.status(400).json({ error: 'No hay días seleccionados (lunes a sábado) dentro del rango elegido' });
        }

        const existentes = await prisma.slotdisponibilidad.findMany({
            where: {
                idTerapeuta: Number(idTerapeuta),
                fecha: { gte: inicio, lte: fin }
            },
            select: { fecha: true, inicio: true }
        });

        const clavesExistentes = new Set(
            existentes.map((e) => `${e.fecha.toISOString().slice(0, 10)}_${e.inicio.toISOString().slice(11, 16)}`)
        );

        const filtrados = slotsACrear.filter((s) => {
            const clave = `${s.fecha.toISOString().slice(0, 10)}_${s.inicio.toISOString().slice(11, 16)}`;
            return !clavesExistentes.has(clave);
        });

        if (filtrados.length > 0) {
            await prisma.slotdisponibilidad.createMany({ data: filtrados });
        }

        res.status(201).json({
            mensaje: `Se generaron ${filtrados.length} horarios disponibles correctamente`,
            creados: filtrados.length,
            omitidosPorDuplicado: slotsACrear.length - filtrados.length
        });
    } catch (error) {
        console.error('Error al generar slots recurrentes:', error);
        res.status(500).json({ error: 'Error al generar horarios recurrentes' });
    }
};

export const deleteSlot = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    try {
        const slot = await prisma.slotdisponibilidad.findUnique({
            where: { idSlot: id },
            include: { cita: true }
        });

        if (!slot) {
            return void res.status(404).json({ error: 'Horario no encontrado' });
        }

        const tieneCitaActiva = slot.cita.some((c) => c.estado !== 'CANCELADA');
        if (tieneCitaActiva) {
            return void res.status(409).json({ error: 'No se puede eliminar un horario que tiene una cita activa' });
        }

        await prisma.slotdisponibilidad.delete({ where: { idSlot: id } });
        res.json({ mensaje: 'Horario eliminado correctamente' });
    } catch (error) {
        console.error('Error al eliminar slot:', error);
        res.status(500).json({ error: 'Error al eliminar horario' });
    }
};