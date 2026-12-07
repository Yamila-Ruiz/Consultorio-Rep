/**
 * @file pagos.controller.ts
 * @description Registro y consulta de pagos de citas. La facturación se guarda en la tabla `facturacion`
 * (solo el NOMBRE a facturar, sin RFC ni otros datos).
 */
import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { hoyUTC } from '../utils/fechas';
import { esTextoSoloLetras } from '../utils/nombreUsuario';

type MetodoEnum = 'EFECTIVO' | 'TARJETA_DE_DEBITO' | 'TARJETA_DE_CREDITO' | 'TRANSFERENCIA';

/** Texto en mayúsculas → valor del enum de Prisma. */
const MAPA_METODOS: Record<string, MetodoEnum> = {
    EFECTIVO: 'EFECTIVO',
    'TARJETA DE DEBITO': 'TARJETA_DE_DEBITO',
    'TARJETA DE CREDITO': 'TARJETA_DE_CREDITO',
    TRANSFERENCIA: 'TRANSFERENCIA'
};

/** Normaliza el método recibido: mayúsculas, sin acentos y con espacios en lugar de "_". */
const normalizarMetodo = (m: unknown) =>
    String(m || '')
        .trim()
        .toUpperCase()
        .replace(/_/g, ' ')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '');

/** Valor del enum → texto para mostrar ("TARJETA DE DEBITO"), nunca con guiones bajos. */
export const metodoLegible = (m: string) => String(m).replace(/_/g, ' ');

/**
 * Valida el nombre de facturación: SOLO letras, letras acentuadas y espacios (sin números ni caracteres especiales).
 * Rechaza dígitos para impedir que se concatene un RFC u otros datos.
 * @returns Nombre limpio o `null` si no es válido.
 */
const limpiarNombreFacturacion = (valor: unknown): string | null => {
    const nombre = String(valor ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (!nombre || nombre.length > 300) return null;
    if (!esTextoSoloLetras(nombre)) return null;
    return nombre;
};

/**
 * GET /api/pagos
 * Lista pagos con su cita, paciente, terapeuta y nombre de facturación. `metodo` se devuelve legible.
 * Los cobros de MULTA llegan con `esMulta: true` y la multa (con la cita que la originó) en `multa`.
 */
export const getPagos = async (_req: Request, res: Response) => {
    try {
        const pagos = await prisma.pago.findMany({
            include: {
                facturacionDetalle: true,
                cita: { include: { paciente: true, servicio: true, slotdisponibilidad: { include: { terapeuta: true } } } },
                multa: { include: { cita: { include: { paciente: true, servicio: true, slotdisponibilidad: { include: { terapeuta: true } } } } } }
            },
            orderBy: [{ fecha: 'desc' }, { idPago: 'desc' }]
        });

        res.json(
            pagos.map((p) => ({
                ...p,
                metodo: metodoLegible(p.metodo),
                requiereFactura: p.facturacion,
                nombreFacturacion: p.facturacionDetalle?.nombreFacturar || null,
                esMulta: p.multa.length > 0,
                multa: p.multa[0] ?? null,
                cita: p.cita ? { ...p.cita, servicio: p.cita.servicio ? { ...p.cita.servicio, precio: p.cita.servicio.costo } : null } : null
            }))
        );
    } catch (error) {
        console.error('Error al obtener pagos:', error);
        res.status(500).json({ error: 'Error al obtener pagos' });
    }
};

/**
 * GET /api/pagos/ultimo-nombre-facturacion
 * Devuelve el último nombre de facturación capturado, para precargarlo cada vez que se vuelva a facturar.
 */
export const getUltimoNombreFacturacion = async (_req: Request, res: Response) => {
    try {
        const ultimo = await prisma.facturacion.findFirst({ orderBy: { idFactura: 'desc' } });
        res.json({ nombreFacturacion: ultimo?.nombreFacturar ?? '' });
    } catch (error) {
        console.error('Error al obtener último nombre de facturación:', error);
        res.status(500).json({ error: 'Error al obtener el nombre de facturación' });
    }
};

/**
 * POST /api/pagos
 * Body: `{ idCita, metodoPago, facturacion, nombreFacturacion }`
 *
 * Reglas de negocio:
 *  - Se puede cobrar cualquier cita que no esté CANCELADA ni en INASISTENCIA (no se exige asistencia previa).
 *  - Registrar el pago NO cambia el estado de la cita: la asistencia solo se registra desde Inicio
 *    (CONFIRMADA → ATENDIDA), así el módulo Asistencias no se contamina con citas pagadas por adelantado.
 *  - El monto es el costo del servicio de la cita. Una cita solo admite un pago.
 */
export const registrarPago = async (req: Request, res: Response) => {
    const { idCita, metodoPago, metodo } = req.body ?? {};
    const reqFactura = Boolean(req.body?.facturacion ?? req.body?.requiereFactura);
    const metodoNorm = normalizarMetodo(metodoPago ?? metodo);

    if (!MAPA_METODOS[metodoNorm]) return void res.status(400).json({ error: 'Método de pago inválido' });

    let nombreFiscal: string | null = null;
    if (reqFactura) {
        nombreFiscal = limpiarNombreFacturacion(req.body?.nombreFacturacion ?? req.body?.nombreFacturar);
        if (!nombreFiscal) {
            return void res.status(400).json({ error: 'Captura solo el nombre de facturación (sin RFC, números ni otros datos).' });
        }
    }

    try {
        const resultado = await prisma.$transaction(async (tx) => {
            const cita = await tx.cita.findUnique({ where: { idCita: Number(idCita) }, include: { servicio: true } });
            if (!cita) throw new Error('CITA_NO_EXISTE');
            if (cita.estado === 'CANCELADA' || cita.estado === 'INASISTENCIA') throw new Error('CITA_NO_COBRABLE');

            const yaPagada = await tx.pago.findUnique({ where: { idCita: cita.idCita } });
            if (yaPagada) throw new Error('PAGO_DUPLICADO');

            const nuevoPago = await tx.pago.create({
                data: {
                    fecha: hoyUTC(),
                    metodo: MAPA_METODOS[metodoNorm],
                    facturacion: reqFactura,
                    monto: cita.servicio.costo,
                    idCita: cita.idCita
                }
            });

            if (nombreFiscal) {
                await tx.facturacion.create({ data: { idPago: nuevoPago.idPago, nombreFacturar: nombreFiscal } });
            }
            return { ...nuevoPago, metodo: metodoLegible(nuevoPago.metodo) };
        });

        res.status(201).json(resultado);
    } catch (error: any) {
        if (error?.message === 'CITA_NO_EXISTE') return void res.status(404).json({ error: 'La cita no existe' });
        if (error?.message === 'CITA_NO_COBRABLE') return void res.status(400).json({ error: 'No se puede cobrar una cita cancelada o con inasistencia' });
        if (error?.message === 'PAGO_DUPLICADO') return void res.status(409).json({ error: 'Esta cita ya tiene un pago registrado' });
        console.error('Error al registrar pago:', error);
        res.status(500).json({ error: 'Error al registrar el pago' });
    }
};
