/**
 * @file terapeutas.controller.ts
 * @description Catálogo de terapeutas: consulta, edición (con sincronización automática del
 * `nombreUsuario`), baja lógica con manejo controlado de citas futuras y reactivación.
 */
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../config/prisma';
import { esNombrePersonaValido, esTextoSoloLetras, generarNombreUsuarioUnico, limpiarTelefono, normalizarTexto } from '../utils/nombreUsuario';
import { hoyUTC } from '../utils/fechas';

/** Resultado del manejo de citas al dar de baja a un terapeuta. */
interface ResumenBaja {
    reasignadas: number;
    canceladas: number;
}

/**
 * Aplica la baja lógica de un terapeuta dentro de una transacción.
 *
 * Reasigna las citas pendientes a un terapeuta activo con la misma especialidad
 * y horario. Si no hay disponibilidad compatible, conserva la cancelación existente.
 *
 * @param tx Cliente transaccional de Prisma.
 * @param idTerapeuta Terapeuta que se da de baja.
 * @param idTerapeutaDestino (Opcional) Terapeuta activo que recibe pacientes y citas.
 */
const aplicarBajaTerapeuta = async (
    tx: Prisma.TransactionClient,
    idTerapeuta: number,
    idTerapeutaDestino?: number
): Promise<ResumenBaja> => {
    const hoy = hoyUTC();
    const resumen: ResumenBaja = { reasignadas: 0, canceladas: 0 };
    const terapeutaBaja = await tx.terapeuta.findUniqueOrThrow({ where: { idTerapeuta } });

    const citasFuturas = await tx.cita.findMany({
        where: {
            estado: { in: ['AGENDADA', 'CONFIRMADA', 'REAGENDADA'] },
            slotdisponibilidad: { idTerapeuta, fecha: { gte: hoy } }
        },
        include: { slotdisponibilidad: true, paciente: true }
    });

    for (const cita of citasFuturas) {
        const candidatos = await tx.slotdisponibilidad.findMany({
            where: {
                fecha: cita.slotdisponibilidad.fecha,
                inicio: cita.slotdisponibilidad.inicio,
                fin: cita.slotdisponibilidad.fin,
                estado: true,
                cita: { none: { estado: { not: 'CANCELADA' } } },
                terapeuta: {
                    activo: true,
                    idTerapeuta: { not: idTerapeuta },
                    especialidad: terapeutaBaja.especialidad
                }
            },
            orderBy: [{ idTerapeuta: 'asc' }, { idSlot: 'asc' }]
        });
        candidatos.sort((a, b) => Number(b.idTerapeuta === idTerapeutaDestino) - Number(a.idTerapeuta === idTerapeutaDestino));

        let slotDestino = null;
        for (const candidato of candidatos) {
            const reserva = await tx.slotdisponibilidad.updateMany({
                where: { idSlot: candidato.idSlot, estado: true },
                data: { estado: false }
            });
            if (reserva.count) {
                slotDestino = candidato;
                break;
            }
        }

        if (slotDestino) {
            await tx.cita.update({
                where: { idCita: cita.idCita },
                data: { idSlot: slotDestino.idSlot, estado: 'REAGENDADA', fechaCambioEstado: new Date() }
            });
            if (cita.paciente?.idTerapeuta === idTerapeuta) {
                await tx.paciente.update({
                    where: { idPaciente: cita.idPaciente },
                    data: { idTerapeuta: slotDestino.idTerapeuta }
                });
            }
            resumen.reasignadas += 1;
        } else {
            await tx.cita.update({
                where: { idCita: cita.idCita },
                data: { estado: 'CANCELADA', fechaCambioEstado: new Date() }
            });
            resumen.canceladas += 1;
        }
    }

    if (idTerapeutaDestino && idTerapeutaDestino !== idTerapeuta) {
        const destino = await tx.terapeuta.findFirst({
            where: { idTerapeuta: idTerapeutaDestino, activo: true, especialidad: terapeutaBaja.especialidad }
        });
        if (destino) {
            await tx.paciente.updateMany({ where: { idTerapeuta }, data: { idTerapeuta: idTerapeutaDestino } });
        }
    }

    // Bloquea la agenda futura del terapeuta dado de baja
    await tx.slotdisponibilidad.updateMany({
        where: { idTerapeuta, fecha: { gte: hoy } },
        data: { estado: false }
    });

    await tx.terapeuta.update({ where: { idTerapeuta }, data: { activo: false, fechaBaja: hoyUTC() } });
    return resumen;
};

/**
 * Al reactivar, vuelve a habilitar los slots futuros del terapeuta que no tengan una cita vigente.
 * @param tx Cliente transaccional.
 * @param idTerapeuta Terapeuta reactivado.
 */
const reabrirAgendaFutura = async (tx: Prisma.TransactionClient, idTerapeuta: number) => {
    await tx.slotdisponibilidad.updateMany({
        where: {
            idTerapeuta,
            fecha: { gte: hoyUTC() },
            cita: { none: { estado: { not: 'CANCELADA' } } }
        },
        data: { estado: true }
    });
};

/**
 * GET /api/terapeutas
 * Lista todos los terapeutas (activos y dados de baja) con su `nombreUsuario`.
 */
export const getTerapeutas = async (_req: Request, res: Response) => {
    try {
        const lista = await prisma.terapeuta.findMany({
            include: { usuario: { select: { idUsuario: true, nombreUsuario: true } } },
            orderBy: [{ aPaterno: 'asc' }, { aMaterno: 'asc' }, { nombre: 'asc' }]
        });
        res.json(lista);
    } catch (error) {
        console.error('Error al obtener terapeutas:', error);
        res.status(500).json({ error: 'Error al obtener terapeutas' });
    }
};

/**
 * PUT /api/terapeutas/:id
 * Edita datos del terapeuta (uso exclusivo del Administrador).
 *
 * Validaciones críticas:
 *  - Ningún campo puede quedar en blanco; teléfono a 10 dígitos.
 *  - `nombreUsuario` NO se acepta del cliente: se recalcula con NOMBRE + APATERNO y se guarda en `usuario`.
 *  - Si `activo` pasa de true→false se ejecuta la baja controlada; de false→true se reabre su agenda.
 */
export const updateTerapeuta = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const { nombre, aPaterno, aMaterno, contactoTelefonico, especialidad, activo, idTerapeutaDestino } = req.body ?? {};

    try {
        const actual = await prisma.terapeuta.findUnique({ where: { idTerapeuta: id } });
        if (!actual) return void res.status(404).json({ error: 'Terapeuta no encontrado' });

        const nuevoNombre = nombre !== undefined ? normalizarTexto(nombre) : actual.nombre;
        const nuevoAPaterno = aPaterno !== undefined ? normalizarTexto(aPaterno) : actual.aPaterno;
        const nuevoAMaterno = aMaterno !== undefined ? normalizarTexto(aMaterno) : actual.aMaterno;
        const nuevaEsp = especialidad !== undefined ? normalizarTexto(especialidad) : actual.especialidad;
        const nuevoTel = contactoTelefonico !== undefined ? limpiarTelefono(contactoTelefonico) : actual.contactoTelefonico;

        if (!nuevoNombre || !nuevoAPaterno || !nuevoAMaterno || !nuevaEsp) {
            return void res.status(400).json({ error: 'No se permiten campos vacíos.' });
        }
        if (!esNombrePersonaValido(nuevoNombre) || !esNombrePersonaValido(nuevoAPaterno) || !esNombrePersonaValido(nuevoAMaterno)) {
            return void res.status(400).json({ error: 'Nombre y apellidos solo admiten letras, acentos y espacios (sin números ni caracteres especiales).' });
        }
        if (!esTextoSoloLetras(nuevaEsp)) {
            return void res.status(400).json({ error: 'La especialidad solo admite letras, acentos y espacios.' });
        }
        if (!nuevoTel) {
            return void res.status(400).json({ error: 'El teléfono debe tener exactamente 10 dígitos.' });
        }

        const nuevoActivo = activo !== undefined ? Boolean(activo) : actual.activo;
        // El usuario de acceso (`ter.<nombre>`) se recalcula SOLO si cambió el nombre o el apellido paterno
        const cambioIdentidad = nuevoNombre !== actual.nombre || nuevoAPaterno !== actual.aPaterno;
        const usuarioActual = await prisma.usuario.findUniqueOrThrow({ where: { idUsuario: actual.idUsuario } });
        const nuevoNombreUsuario = cambioIdentidad
            ? await generarNombreUsuarioUnico('TERAPEUTA', nuevoNombre, nuevoAPaterno, async (candidato) => {
                  const otro = await prisma.usuario.findUnique({ where: { nombreUsuario: candidato } });
                  return Boolean(otro && otro.idUsuario !== actual.idUsuario);
              })
            : usuarioActual.nombreUsuario;

        const { terapeuta, citas } = await prisma.$transaction(async (tx) => {
            // Sincronización automática del usuario de acceso
            await tx.usuario.update({ where: { idUsuario: actual.idUsuario }, data: { nombreUsuario: nuevoNombreUsuario } });

            await tx.terapeuta.update({
                where: { idTerapeuta: id },
                data: {
                    nombre: nuevoNombre,
                    aPaterno: nuevoAPaterno,
                    aMaterno: nuevoAMaterno,
                    contactoTelefonico: nuevoTel,
                    especialidad: nuevaEsp
                }
            });

            let resumen: ResumenBaja | null = null;
            if (actual.activo && !nuevoActivo) {
                resumen = await aplicarBajaTerapeuta(tx, id, idTerapeutaDestino ? Number(idTerapeutaDestino) : undefined);
            } else if (!actual.activo && nuevoActivo) {
                await tx.terapeuta.update({ where: { idTerapeuta: id }, data: { activo: true, fechaBaja: null } });
                await reabrirAgendaFutura(tx, id);
            }

            const final = await tx.terapeuta.findUniqueOrThrow({
                where: { idTerapeuta: id },
                include: { usuario: { select: { idUsuario: true, nombreUsuario: true } } }
            });
            return { terapeuta: final, citas: resumen };
        }, actual.activo && !nuevoActivo ? { isolationLevel: Prisma.TransactionIsolationLevel.Serializable } : undefined);

        res.json({ ...terapeuta, citas });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            return void res.status(409).json({ error: 'Ya existe otro usuario con ese nombre y apellido paterno.' });
        }
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
            return void res.status(409).json({ error: 'La agenda cambió durante la baja. Intenta dar de baja al terapeuta de nuevo.' });
        }
        console.error('Error al actualizar terapeuta:', error);
        res.status(500).json({ error: 'Error al actualizar terapeuta' });
    }
};

/**
 * DELETE /api/terapeutas/:id[?idTerapeutaDestino=N]
 * Baja lógica del terapeuta con cancelación o reasignación controlada de citas futuras.
 * @returns `{ mensaje, citas: { reasignadas, canceladas } }`
 */
export const deleteTerapeuta = async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const destino = Number(req.query.idTerapeutaDestino ?? req.body?.idTerapeutaDestino) || undefined;

    try {
        const actual = await prisma.terapeuta.findUnique({ where: { idTerapeuta: id } });
        if (!actual) return void res.status(404).json({ error: 'Terapeuta no encontrado' });
        if (!actual.activo) return void res.status(409).json({ error: 'El terapeuta ya está dado de baja' });

        if (destino) {
            const terapeutaDestino = await prisma.terapeuta.findUnique({ where: { idTerapeuta: destino } });
            if (!terapeutaDestino || !terapeutaDestino.activo || destino === id) {
                return void res.status(400).json({ error: 'El terapeuta destino no es válido o no está activo' });
            }
        }

        const citas = await prisma.$transaction((tx) => aplicarBajaTerapeuta(tx, id, destino), {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable
        });
        res.json({ mensaje: 'Terapeuta dado de baja correctamente', citas });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
            return void res.status(409).json({ error: 'La agenda cambió durante la baja. Intenta dar de baja al terapeuta de nuevo.' });
        }
        console.error('Error al dar de baja terapeuta:', error);
        res.status(500).json({ error: 'Error al dar de baja terapeuta' });
    }
};
