// --- src/controllers/servicios.controller.ts ---
import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { hoyUTC } from '../utils/fechas';

export const getServicios = async (_req: Request, res: Response) => {
    try {
        const lista = await prisma.servicio.findMany({ orderBy: { nombre: 'asc' } });
        // Alias precio: s.costo para compatibilidad total con vistas existentes
        res.json(lista.map((s) => ({ ...s, precio: s.costo })));
    } catch (error) {
        console.error('Error al obtener servicios:', error);
        res.status(500).json({ error: 'Error al obtener servicios' });
    }
};

export const createServicio = async (req: Request, res: Response) => {
    const { nombre, descripcion, costo, precio } = req.body;
    const monto = Number(costo ?? precio);
    if (!nombre?.trim() || !(monto > 0)) {
        return void res.status(400).json({ error: 'Nombre y costo válido son obligatorios' });
    }
    try {
        const nuevo = await prisma.servicio.create({
            data: {
                nombre: String(nombre).trim().toUpperCase(),
                descripcion: String(descripcion || '').trim().toUpperCase(),
                costo: monto,
                activo: true
            }
        });
        res.status(201).json({ ...nuevo, precio: nuevo.costo });
    } catch (error) {
        console.error('Error al crear servicio:', error);
        res.status(500).json({ error: 'Error al registrar servicio' });
    }
};

export const updateServicio = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const { nombre, descripcion, costo, precio, activo } = req.body;
    try {
        const data: any = {};
        if (nombre !== undefined) data.nombre = String(nombre).trim().toUpperCase();
        if (descripcion !== undefined) data.descripcion = String(descripcion).trim().toUpperCase();
        if (costo !== undefined || precio !== undefined) data.costo = Number(costo ?? precio);
        if (activo !== undefined) {
            data.activo = Boolean(activo);
            // Reactivar limpia la fecha de baja; dar de baja la registra (si no la tenía ya)
            if (data.activo) data.fechaBaja = null;
            else {
                const actual = await prisma.servicio.findUnique({ where: { idServicio: id } });
                if (actual?.activo) data.fechaBaja = hoyUTC();
            }
        }

        const actualizado = await prisma.servicio.update({ where: { idServicio: id }, data });
        res.json({ ...actualizado, precio: actualizado.costo });
    } catch (error) {
        console.error('Error al actualizar servicio:', error);
        res.status(500).json({ error: 'Error al actualizar servicio' });
    }
};

export const deleteServicio = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    try {
        await prisma.servicio.update({ where: { idServicio: id }, data: { activo: false, fechaBaja: hoyUTC() } });
        res.json({ mensaje: 'Servicio dado de baja correctamente' });
    } catch (error) {
        console.error('Error al eliminar servicio:', error);
        res.status(500).json({ error: 'Error al dar de baja servicio' });
    }
};