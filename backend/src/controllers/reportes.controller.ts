/**
 * @file reportes.controller.ts
 * @description Indicadores del panel del Administrador, reporte de ingresos y reporte de citas por terapeuta.
 */
import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { aISO, fechaISOaUTC, hoyUTC, inicioMesUTC } from '../utils/fechas';

/**
 * GET /api/reportes/resumen
 * Indicadores de la vista Inicio del Administrador.
 *
 * - `citasAtendidasMes`: citas con estado ATENDIDA cuyo slot cae entre el día 01 del mes en curso y HOY (inclusive).
 * - `pacientesActivos`: total global de pacientes con `estado = true` registrados hasta HOY, de cualquier terapeuta.
 */
export const getResumen = async (_req: Request, res: Response) => {
    try {
        const hoy = hoyUTC();
        const inicioMes = inicioMesUTC();

        const [citasAtendidasMes, pacientesActivos] = await Promise.all([
            prisma.cita.count({
                where: { estado: 'ATENDIDA', slotdisponibilidad: { fecha: { gte: inicioMes, lte: hoy } } }
            }),
            prisma.paciente.count({ where: { estado: true, fechaRegistro: { lte: hoy } } })
        ]);

        res.json({ fechaCorte: aISO(hoy), inicioMes: aISO(inicioMes), citasAtendidasMes, pacientesActivos });
    } catch (error) {
        console.error('Error al obtener resumen:', error);
        res.status(500).json({ error: 'Error al obtener el resumen del consultorio' });
    }
};

/**
 * GET /api/reportes/ingresos?fecha=YYYY-MM-DD
 * GET /api/reportes/ingresos?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
 *
 * Suma el `monto` de la tabla `pago` para un día específico o un periodo, con desglose tabular.
 * Validación: en un periodo la fecha `hasta` debe ser POSTERIOR a `desde` (un solo día se pide con `?fecha=`).
 */
export const getIngresos = async (req: Request, res: Response) => {
    const fecha = req.query.fecha ? fechaISOaUTC(req.query.fecha) : null;
    const desde = fecha ?? fechaISOaUTC(req.query.desde);
    const hasta = fecha ?? fechaISOaUTC(req.query.hasta);

    if (!desde || !hasta) {
        return void res.status(400).json({ error: 'Indica una fecha válida o un periodo (desde / hasta).' });
    }
    if (!fecha && hasta <= desde) {
        return void res.status(400).json({ error: 'La fecha "Hasta" debe ser posterior a la fecha "Desde".' });
    }

    try {
        const where = { fecha: { gte: desde, lte: hasta } };
        const [pagos, agregado] = await Promise.all([
            prisma.pago.findMany({
                where,
                include: {
                    facturacionDetalle: true,
                    cita: { include: { paciente: true, servicio: true, slotdisponibilidad: { include: { terapeuta: true } } } },
                    multa: {
                        include: {
                            cita: { include: { paciente: true, servicio: true, slotdisponibilidad: { include: { terapeuta: true } } } }
                        }
                    }
                },
                orderBy: [{ fecha: 'desc' }, { idPago: 'desc' }]
            }),
            prisma.pago.aggregate({ where, _sum: { monto: true }, _count: { _all: true } })
        ]);

        res.json({
            desde: aISO(desde),
            hasta: aISO(hasta),
            total: Number(agregado._sum.monto ?? 0),
            cantidad: agregado._count._all,
            // método legible, sin "_"; los cobros de multa se marcan con `esMulta`
            pagos: pagos.map((p) => ({ ...p, metodo: p.metodo.replace(/_/g, ' '), esMulta: p.multa.length > 0, multa: p.multa[0] ?? null }))
        });
    } catch (error) {
        console.error('Error al generar reporte de ingresos:', error);
        res.status(500).json({ error: 'Error al generar el reporte de ingresos' });
    }
};

/** Estados de cita en el orden fijo en que se reportan (y se colorean en las gráficas). */
const ESTADOS_CITA = ['AGENDADA', 'CONFIRMADA', 'ATENDIDA', 'INASISTENCIA', 'CANCELADA', 'REAGENDADA'] as const;
type ConteoEstados = Record<(typeof ESTADOS_CITA)[number], number>;

/** Conteo inicial en cero para cada estado. */
const conteoVacio = (): ConteoEstados => Object.fromEntries(ESTADOS_CITA.map((e) => [e, 0])) as ConteoEstados;

/**
 * GET /api/reportes/citas?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
 *
 * Conteo de citas por terapeuta en un periodo, con desglose por estado.
 *  - La cita pertenece al periodo según la FECHA DE SU HORARIO (`slotdisponibilidad.fecha`).
 *  - El terapeuta es el dueño del horario de la cita.
 *  - Se incluyen todos los terapeutas activos (aunque tengan 0 citas) y los inactivos que sí tengan citas.
 *  - `total` cuenta todas las citas del periodo, incluidas las CANCELADAS (que se reportan aparte en `porEstado`).
 *  - `pacientes`: pacientes ACTIVOS con su terapeuta asignado (`paciente.idTerapeuta`) y, dentro del periodo,
 *    cuántas citas ATENDIDAS y cuántas INASISTENCIAS tuvieron. El frontend los filtra por el terapeuta elegido en la gráfica.
 *
 * @returns `{ desde, hasta, total, porEstado, terapeutas: [{ idTerapeuta, nombre, aPaterno, aMaterno, activo, total, porEstado }],
 *            pacientes: [{ idPaciente, nombre, aPaterno, aMaterno, idTerapeuta, atendidas, inasistencias }] }`
 */
export const getReporteCitas = async (req: Request, res: Response) => {
    const desde = fechaISOaUTC(req.query.desde);
    const hasta = fechaISOaUTC(req.query.hasta);
    if (!desde || !hasta) {
        return void res.status(400).json({ error: 'Indica un periodo válido (desde / hasta).' });
    }
    if (hasta <= desde) {
        return void res.status(400).json({ error: 'La fecha "Hasta" debe ser posterior a la fecha "Desde".' });
    }

    try {
        const [citas, terapeutas, pacientesActivos] = await Promise.all([
            prisma.cita.findMany({
                where: { slotdisponibilidad: { fecha: { gte: desde, lte: hasta } } },
                select: { estado: true, idPaciente: true, slotdisponibilidad: { select: { idTerapeuta: true } } }
            }),
            prisma.terapeuta.findMany({ orderBy: [{ nombre: 'asc' }, { aPaterno: 'asc' }] }),
            prisma.paciente.findMany({
                where: { estado: true },
                select: { idPaciente: true, nombre: true, aPaterno: true, aMaterno: true, idTerapeuta: true },
                orderBy: [{ nombre: 'asc' }, { aPaterno: 'asc' }]
            })
        ]);

        // Asistencias (ATENDIDA) e inasistencias por paciente dentro del periodo
        const porPaciente = new Map<number, { atendidas: number; inasistencias: number }>();
        citas.forEach((c) => {
            if (c.estado !== 'ATENDIDA' && c.estado !== 'INASISTENCIA') return;
            if (!porPaciente.has(c.idPaciente)) porPaciente.set(c.idPaciente, { atendidas: 0, inasistencias: 0 });
            const fila = porPaciente.get(c.idPaciente)!;
            if (c.estado === 'ATENDIDA') fila.atendidas += 1;
            else fila.inasistencias += 1;
        });

        const porTerapeuta = new Map<number, { total: number; porEstado: ConteoEstados }>();
        const porEstado = conteoVacio();
        citas.forEach((c) => {
            const id = c.slotdisponibilidad.idTerapeuta;
            if (!porTerapeuta.has(id)) porTerapeuta.set(id, { total: 0, porEstado: conteoVacio() });
            const fila = porTerapeuta.get(id)!;
            const estado = c.estado as keyof ConteoEstados;
            fila.total += 1;
            if (estado in fila.porEstado) {
                fila.porEstado[estado] += 1;
                porEstado[estado] += 1;
            }
        });

        res.json({
            desde: aISO(desde),
            hasta: aISO(hasta),
            total: citas.length,
            porEstado,
            terapeutas: terapeutas
                .filter((t) => t.activo || porTerapeuta.has(t.idTerapeuta))
                .map((t) => ({
                    idTerapeuta: t.idTerapeuta,
                    nombre: t.nombre,
                    aPaterno: t.aPaterno,
                    aMaterno: t.aMaterno,
                    activo: t.activo,
                    ...(porTerapeuta.get(t.idTerapeuta) ?? { total: 0, porEstado: conteoVacio() })
                }))
                .sort((a, b) => b.total - a.total),
            pacientes: pacientesActivos.map((p) => ({ ...p, ...(porPaciente.get(p.idPaciente) ?? { atendidas: 0, inasistencias: 0 }) }))
        });
    } catch (error) {
        console.error('Error al generar reporte de citas:', error);
        res.status(500).json({ error: 'Error al generar el reporte de citas' });
    }
};
