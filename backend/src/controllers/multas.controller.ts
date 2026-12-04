// --- src/controllers/multas.controller.ts ---
import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { hoyUTC } from '../utils/fechas';

const COSTO_MULTA_FIJO = 200.00;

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
    // Monto opcional capturado desde Pagos → "Agregar multa"; si no es válido se aplica la tarifa fija
    const montoFinal = Number(monto) > 0 ? Number(monto) : COSTO_MULTA_FIJO;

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

export const pagarMulta = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const metodoPago = String(req.body.metodoPago || 'EFECTIVO').trim().toUpperCase().slice(0, 30);
    try {
        const actualizada = await prisma.multa.update({
            where: { idMulta: id },
            data: { estado: 'PAGADA', fechaPago: hoyUTC(), metodoPago }
        });
        res.json(actualizada);
    } catch (error) {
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