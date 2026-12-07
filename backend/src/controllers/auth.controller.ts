/**
 * @file auth.controller.ts
 * @description Autenticación, alta de personal (Terapeuta / Recepcionista) y cambio de contraseña.
 * Todas las contraseñas se persisten como hash SHA-256 (ver `utils/seguridad.ts`).
 */
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../config/prisma';
import { esNombrePersonaValido, esTextoSoloLetras, etiquetaPerfil, generarNombreUsuarioUnico, limpiarTelefono, normalizarTexto, validarContrasenaSegura } from '../utils/nombreUsuario';
import { hashSha256, verificarContrasena } from '../utils/seguridad';

/**
 * POST /api/auth/login
 * Valida credenciales y devuelve los datos de sesión.
 *
 * - El `nombreUsuario` (p. ej. `recep.laura`) no distingue mayúsculas (se compara en minúsculas), la contraseña SÍ.
 * - Compatibilidad semilla: si la contraseña estaba en texto plano y coincide, se migra a SHA-256.
 * - Bloquea el acceso de personal dado de baja.
 */
export const login = async (req: Request, res: Response) => {
    const { nombreUsuario, contrasena } = req.body ?? {};
    if (!String(nombreUsuario ?? '').trim() || !contrasena) {
        return void res.status(400).json({ error: 'Debes ingresar usuario y contraseña' });
    }

    try {
        const usuario = await prisma.usuario.findUnique({
            where: { nombreUsuario: String(nombreUsuario).trim().toLowerCase() },
            include: { terapeuta: true, recepcionista: true }
        });

        const { valida, requiereMigracion } = usuario
            ? verificarContrasena(String(contrasena), usuario.contrasena)
            : { valida: false, requiereMigracion: false };

        // Mensaje genérico: no revelamos si el usuario existe
        if (!usuario || !valida) {
            return void res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
        }

        if (usuario.rol === 'TERAPEUTA' && usuario.terapeuta && !usuario.terapeuta.activo) {
            return void res.status(403).json({ error: 'Esta cuenta de terapeuta está dada de baja.' });
        }
        if (usuario.rol === 'RECEPCIONISTA' && usuario.recepcionista && !usuario.recepcionista.activo) {
            return void res.status(403).json({ error: 'Esta cuenta de recepcionista está dada de baja.' });
        }

        // Migración transparente de contraseñas semilla en texto plano → SHA-256
        if (requiereMigracion) {
            await prisma.usuario.update({
                where: { idUsuario: usuario.idUsuario },
                data: { contrasena: hashSha256(String(contrasena)) }
            });
        }

        const perfil = usuario.terapeuta || usuario.recepcionista || { nombre: 'ADMINISTRADOR' };
        res.json({
            usuario: {
                idUsuario: usuario.idUsuario,
                nombreUsuario: usuario.nombreUsuario, // usuario de acceso, ej. "recep.laura"
                // Texto del menú Perfil, ej. "RECEPCIONISTA LAURA" (ADMINISTRADOR no lleva nombre)
                etiquetaPerfil: usuario.rol === 'ADMINISTRADOR' ? 'ADMINISTRADOR' : etiquetaPerfil(usuario.rol, perfil.nombre),
                rol: usuario.rol.toLowerCase(), // 'administrador' | 'recepcionista' | 'terapeuta'
                perfil
            }
        });
    } catch (error) {
        console.error('Error en login:', error);
        res.status(500).json({ error: 'Error al iniciar sesión' });
    }
};

/**
 * POST /api/auth/register  (alias: /api/auth/registro)
 * Registra un Terapeuta o Recepcionista junto con su cuenta de usuario en una sola transacción.
 *
 * Reglas de negocio:
 *  - `nombreUsuario` se GENERA en el servidor: `ter.<nombre>` / `recep.<nombre>` (se ignora el enviado);
 *    si ya existe se desempata con el apellido paterno (`ter.carlos.gomez`).
 *  - Ningún campo puede quedar vacío; el teléfono debe tener 10 dígitos.
 *  - La contraseña debe cumplir la política (1 mayúscula, 2 números) y se guarda en SHA-256.
 */
export const registrarUsuario = async (req: Request, res: Response) => {
    const { rol, nombre, aPaterno, aMaterno, contactoTelefonico, especialidad, contrasena } = req.body ?? {};
    const rolUpper = normalizarTexto(rol);

    if (rolUpper !== 'TERAPEUTA' && rolUpper !== 'RECEPCIONISTA') {
        return void res.status(400).json({ error: 'Rol inválido para registro' });
    }

    const nombreN = normalizarTexto(nombre);
    const aPaternoN = normalizarTexto(aPaterno);
    const aMaternoN = normalizarTexto(aMaterno);
    const especialidadN = normalizarTexto(especialidad);
    const telefono = limpiarTelefono(contactoTelefonico);

    if (!nombreN || !aPaternoN || !aMaternoN) {
        return void res.status(400).json({ error: 'Todos los campos personales son obligatorios' });
    }
    if (!esNombrePersonaValido(nombreN) || !esNombrePersonaValido(aPaternoN) || !esNombrePersonaValido(aMaternoN)) {
        return void res.status(400).json({ error: 'Nombre y apellidos solo admiten letras, acentos y espacios (sin números ni caracteres especiales).' });
    }
    if (!telefono) {
        return void res.status(400).json({ error: 'El teléfono debe tener exactamente 10 dígitos' });
    }
    if (rolUpper === 'TERAPEUTA' && !especialidadN) {
        return void res.status(400).json({ error: 'La especialidad es obligatoria' });
    }
    if (rolUpper === 'TERAPEUTA' && !esTextoSoloLetras(especialidadN)) {
        return void res.status(400).json({ error: 'La especialidad solo admite letras, acentos y espacios.' });
    }
    const errPass = validarContrasenaSegura(contrasena);
    if (errPass) return void res.status(400).json({ error: errPass });

    let nombreUsuarioGenerado = '';

    try {
        nombreUsuarioGenerado = await generarNombreUsuarioUnico(rolUpper, nombreN, aPaternoN, async (candidato) =>
            Boolean(await prisma.usuario.findUnique({ where: { nombreUsuario: candidato } }))
        );

        const creado = await prisma.$transaction(async (tx) => {
            const nuevoUsuario = await tx.usuario.create({
                data: { nombreUsuario: nombreUsuarioGenerado, contrasena: hashSha256(String(contrasena)), rol: rolUpper }
            });

            const datosPersona = {
                nombre: nombreN,
                aPaterno: aPaternoN,
                aMaterno: aMaternoN,
                contactoTelefonico: telefono,
                idUsuario: nuevoUsuario.idUsuario
            };

            if (rolUpper === 'TERAPEUTA') {
                await tx.terapeuta.create({ data: { ...datosPersona, especialidad: especialidadN } });
            } else {
                await tx.recepcionista.create({ data: datosPersona });
            }
            return nuevoUsuario;
        });

        res.status(201).json({ idUsuario: creado.idUsuario, nombreUsuario: creado.nombreUsuario });
    } catch (error) {
        // P2002 = violación de índice único (UQ_Usuario_Nombre)
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            return void res.status(409).json({ error: `El usuario "${nombreUsuarioGenerado}" ya existe.` });
        }
        console.error('Error al registrar usuario:', error);
        res.status(500).json({ error: 'Error al registrar el usuario' });
    }
};

/**
 * PUT /api/auth/cambiar-contrasena
 * Cambia la contraseña del usuario en sesión.
 *
 * Body: `{ idUsuario, contrasenaActual, contrasenaNueva, confirmarContrasena?, confirmacionFinal? }`
 *
 * Validaciones críticas:
 *  1. La contraseña ACTUAL debe coincidir (comparación sensible a mayúsculas, vía hash).
 *  2. Si se envían `confirmarContrasena` / `confirmacionFinal` (doble confirmación del frontend),
 *     deben ser idénticas a la nueva.
 *  3. La nueva debe cumplir la política y ser distinta de la actual.
 */
export const cambiarContrasena = async (req: Request, res: Response) => {
    const { idUsuario, contrasenaActual, contrasenaNueva, confirmarContrasena, confirmacionFinal } = req.body ?? {};

    if (!idUsuario || !contrasenaActual || !contrasenaNueva) {
        return void res.status(400).json({ error: 'Todos los campos de contraseña son obligatorios.' });
    }
    const confirmaciones = [confirmarContrasena, confirmacionFinal].filter((c) => c !== undefined && c !== null);
    if (confirmaciones.some((c) => String(c) !== String(contrasenaNueva))) {
        return void res.status(400).json({ error: 'Las contraseñas nuevas no coinciden.' });
    }
    if (String(contrasenaActual) === String(contrasenaNueva)) {
        return void res.status(400).json({ error: 'La nueva contraseña debe ser diferente a la actual.' });
    }
    const errPass = validarContrasenaSegura(contrasenaNueva);
    if (errPass) return void res.status(400).json({ error: errPass });

    try {
        const user = await prisma.usuario.findUnique({ where: { idUsuario: Number(idUsuario) } });
        if (!user) return void res.status(404).json({ error: 'Usuario no encontrado.' });

        if (!verificarContrasena(String(contrasenaActual), user.contrasena).valida) {
            return void res.status(401).json({ error: 'La contraseña actual es incorrecta.' });
        }

        await prisma.usuario.update({
            where: { idUsuario: user.idUsuario },
            data: { contrasena: hashSha256(String(contrasenaNueva)) }
        });

        res.json({ mensaje: 'Contraseña actualizada correctamente.' });
    } catch (error) {
        console.error('Error al cambiar contraseña:', error);
        res.status(500).json({ error: 'Error al actualizar la contraseña.' });
    }
};
