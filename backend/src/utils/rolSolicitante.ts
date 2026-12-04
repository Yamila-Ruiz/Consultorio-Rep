/**
 * @file rolSolicitante.ts
 * @description Obtiene el rol de quien hace la petición a partir del encabezado `x-rol`
 * que el frontend envía desde la sesión almacenada.
 *
 * ⚠️ Nota de seguridad: el sistema aún no emite tokens firmados (JWT), por lo que este encabezado
 * es una barrera de reglas de negocio (evita ediciones accidentales desde la UI), no un control de
 * autenticación fuerte. Cuando se incorpore JWT, este helper debe leer el rol del token verificado.
 */
import { Request } from 'express';

export type RolSistema = 'ADMINISTRADOR' | 'RECEPCIONISTA' | 'TERAPEUTA';

/**
 * @param req Petición de Express.
 * @returns Rol en mayúsculas. Si no viene o es desconocido se asume `RECEPCIONISTA`
 *          (el rol operativo más restrictivo que aún puede editar), nunca `ADMINISTRADOR`.
 */
export const obtenerRolSolicitante = (req: Request): RolSistema => {
    const rol = String(req.header('x-rol') ?? '').trim().toUpperCase();
    if (rol === 'ADMINISTRADOR' || rol === 'TERAPEUTA' || rol === 'RECEPCIONISTA') return rol;
    return 'RECEPCIONISTA';
};
