// --- src/controllers/multas.controller.ts ---
import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { hoyUTC } from '../utils/fechas';
import { errorMonto } from '../utils/montos';

const COSTO_MULTA_FIJO = 200.0;

export const getMultas = async (_req: Request, res: Response) => {
    try {
        const multas = await prisma.multa.findMany({
            include: {
                cita: {
                    include: {
                        paciente: true,
                        servicio: true,
                        slotdisponibilidad: { include: { terapeuta: true } }
                    }
                }
            },
            orderBy: [{ estado: 'asc' }, { fechaGeneracion: 'desc' }, { idMulta: 'desc' }]
        });
        res.json(multas);
    } catch (error) {
        console.error('Error al obtener multas:', error);
        res.status(500).json({ error: 'Error al obtener multas' });
    }
};

export const createMulta = async (req: Request, res: Response) => {
    const { idCita, monto } = req.body ?? {};
    if (!idCita) return void res.status(400).json({ error: 'Debes seleccionar una cita' });
    // Monto opcional capturado desde Pagos → "Agregar multa"; si no se envía se aplica la tarifa fija.
    // Si se envía debe respetar DECIMAL(10,2): > 0, máximo 8 enteros y 2 decimales.
    const enviado = monto !== undefined && monto !== null && String(monto).trim() !== '';
    if (enviado) {
        const problemaMonto = errorMonto(monto);
        if (problemaMonto) return void res.status(400).json({ error: problemaMonto });
    }
    const montoFinal = enviado ? Number(monto) : COSTO_MULTA_FIJO;

    try {
        const existente = await prisma.multa.findFirst({
            where: { idCita: Number(idCita), estado: { in: ['PENDIENTE', 'PAGADA'] } }
        });
        if (existente) return void res.status(409).json({ error: 'Esta cita ya tiene una multa registrada' });

        const nueva = await prisma.$transaction(async (tx) => {
            await tx.cita.update({ where: { idCita: Number(idCita) }, data: { multaGenerada: true } });
            return tx.multa.create({
                data: {
                    idCita: Number(idCita),
                    monto: montoFinal,
                    estado: 'PENDIENTE',
                    fechaGeneracion: hoyUTC()
                }
            });
        });
        res.status(201).json(nueva);
    } catch (error) {
        console.error('Error al generar multa:', error);
        res.status(500).json({ error: 'Error al generar multa' });
    }
};

/** Método de pago en texto → valor del enum `pago_metodo` de Prisma. */
const METODOS_PAGO: Record<string, 'EFECTIVO' | 'TARJETA_DE_DEBITO' | 'TARJETA_DE_CREDITO' | 'TRANSFERENCIA'> = {
    EFECTIVO: 'EFECTIVO',
    'TARJETA DE DEBITO': 'TARJETA_DE_DEBITO',
    'TARJETA DE CREDITO': 'TARJETA_DE_CREDITO',
    TRANSFERENCIA: 'TRANSFERENCIA'
};

/**
 * PUT /api/multas/:id/pagar   Body: `{ metodoPago }`
 *
 * Cobra una multa PENDIENTE y lo registra también en la tabla `pago` (para que aparezca en Pagos y en
 * los reportes de ingresos). El pago de multa no tiene cita propia (`pago.idCita = NULL`); se liga con
 * `multa.idPago`. Todo ocurre en una transacción.
 *
 * @returns 200 con la multa pagada · 400 método inválido · 404 no existe · 409 la multa no está pendiente.
 */
export const pagarMulta = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const metodoTexto = String(req.body?.metodoPago || 'EFECTIVO')
        .trim()
        .toUpperCase()
        .replace(/_/g, ' ')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '');
    const metodo = METODOS_PAGO[metodoTexto];
    if (!metodo) return void res.status(400).json({ error: 'Método de pago inválido' });

    try {
        const actualizada = await prisma.$transaction(async (tx) => {
            const multa = await tx.multa.findUnique({ where: { idMulta: id } });
            if (!multa) throw Object.assign(new Error('Multa no encontrada'), { status: 404 });
            if (multa.estado !== 'PENDIENTE') throw Object.assign(new Error('Solo se puede cobrar una multa PENDIENTE.'), { status: 409 });

            const hoy = hoyUTC();
            const pago = await tx.pago.create({
                data: { fecha: hoy, metodo, monto: multa.monto, facturacion: false, idCita: null }
            });
            return tx.multa.update({
                where: { idMulta: id },
                data: { estado: 'PAGADA', fechaPago: hoy, metodoPago: metodoTexto, idPago: pago.idPago }
            });
        });
        res.json(actualizada);
    } catch (error: any) {
        if (error?.status) return void res.status(error.status).json({ error: error.message });
        console.error('Error al pagar multa:', error);
        res.status(500).json({ error: 'Error al registrar el pago de la multa' });
    }
};

export const cancelarMulta = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    try {
        const cancelada = await prisma.multa.update({
            where: { idMulta: id },
            data: { estado: 'CANCELADA' }
        });
        res.json(cancelada);
    } catch (error) {
        console.error('Error al cancelar multa:', error);
        res.status(500).json({ error: 'Error al cancelar multa' });
    }
};
