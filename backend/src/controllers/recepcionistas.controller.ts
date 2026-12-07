/**
 * @file recepcionistas.controller.ts
 * @description Catálogo de recepcionistas (uso del Administrador): consulta, edición con
 * sincronización automática del `nombreUsuario`, baja lógica y reactivación.
 */
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../config/prisma';
import { esNombrePersonaValido, generarNombreUsuarioUnico, limpiarTelefono, normalizarTexto } from '../utils/nombreUsuario';

/**
 * GET /api/recepcionistas
 * Lista todas las recepcionistas con su usuario de acceso.
 */
export const getRecepcionistas = async (_req: Request, res: Response) => {
    try {
        const lista = await prisma.recepcionista.findMany({
            include: { usuario: { select: { idUsuario: true, nombreUsuario: true } } },
            orderBy: [{ aPaterno: 'asc' }, { aMaterno: 'asc' }, { nombre: 'asc' }]
        });
        res.json(lista);
    } catch (error) {
        console.error('Error al listar recepcionistas:', error);
        res.status(500).json({ error: 'Error al obtener recepcionistas' });
    }
};

/**
 * PUT /api/recepcionistas/:id
 * Edita (o reactiva con `{ activo: true }`) a una recepcionista.
 *
 * Validaciones críticas:
 *  - Sin campos en blanco; teléfono de 10 dígitos.
 *  - `nombreUsuario` se recalcula siempre como "RECEPCIONISTA NOMBRE APATERNO".
 */
export const updateRecepcionista = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const { nombre, aPaterno, aMaterno, contactoTelefonico, activo } = req.body ?? {};

    try {
        const actual = await prisma.recepcionista.findUnique({ where: { idRecepcionista: id } });
        if (!actual) return void res.status(404).json({ error: 'Recepcionista no encontrada' });

        const nuevoNombre = nombre !== undefined ? normalizarTexto(nombre) : actual.nombre;
        const nuevoAPaterno = aPaterno !== undefined ? normalizarTexto(aPaterno) : actual.aPaterno;
        const nuevoAMaterno = aMaterno !== undefined ? normalizarTexto(aMaterno) : actual.aMaterno;
        const nuevoTel = contactoTelefonico !== undefined ? limpiarTelefono(contactoTelefonico) : actual.contactoTelefonico;

        if (!nuevoNombre || !nuevoAPaterno || !nuevoAMaterno) {
            return void res.status(400).json({ error: 'Ningún campo puede quedar en blanco' });
        }
        if (!esNombrePersonaValido(nuevoNombre) || !esNombrePersonaValido(nuevoAPaterno) || !esNombrePersonaValido(nuevoAMaterno)) {
            return void res.status(400).json({ error: 'Nombre y apellidos solo admiten letras, acentos y espacios (sin números ni caracteres especiales).' });
        }
        if (!nuevoTel) {
            return void res.status(400).json({ error: 'El teléfono debe tener exactamente 10 dígitos' });
        }

        // El usuario de acceso (`recep.<nombre>`) se recalcula SOLO si cambió el nombre o el apellido paterno
        const cambioIdentidad = nuevoNombre !== actual.nombre || nuevoAPaterno !== actual.aPaterno;
        const usuarioActual = await prisma.usuario.findUniqueOrThrow({ where: { idUsuario: actual.idUsuario } });
        const nuevoUsuario = cambioIdentidad
            ? await generarNombreUsuarioUnico('RECEPCIONISTA', nuevoNombre, nuevoAPaterno, async (candidato) => {
                  const otro = await prisma.usuario.findUnique({ where: { nombreUsuario: candidato } });
                  return Boolean(otro && otro.idUsuario !== actual.idUsuario);
              })
            : usuarioActual.nombreUsuario;

        const actualizado = await prisma.$transaction(async (tx) => {
            await tx.usuario.update({ where: { idUsuario: actual.idUsuario }, data: { nombreUsuario: nuevoUsuario } });
            return tx.recepcionista.update({
                where: { idRecepcionista: id },
                data: {
                    nombre: nuevoNombre,
                    aPaterno: nuevoAPaterno,
                    aMaterno: nuevoAMaterno,
                    contactoTelefonico: nuevoTel,
                    activo: activo !== undefined ? Boolean(activo) : actual.activo
                },
                include: { usuario: { select: { idUsuario: true, nombreUsuario: true } } }
            });
        });

        res.json(actualizado);
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            return void res.status(409).json({ error: 'Ya existe otro usuario con ese nombre y apellido paterno.' });
        }
        console.error('Error al actualizar recepcionista:', error);
        res.status(500).json({ error: 'Error al actualizar recepcionista' });
    }
};

/**
 * DELETE /api/recepcionistas/:id
 * Baja lógica: la cuenta deja de poder iniciar sesión, pero se conserva el histórico.
 */
export const deleteRecepcionista = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    try {
        await prisma.recepcionista.update({ where: { idRecepcionista: id }, data: { activo: false } });
        res.json({ mensaje: 'Recepcionista dada de baja correctamente' });
    } catch (error) {
        console.error('Error al dar de baja recepcionista:', error);
        res.status(500).json({ error: 'Error al dar de baja recepcionista' });
    }
};
