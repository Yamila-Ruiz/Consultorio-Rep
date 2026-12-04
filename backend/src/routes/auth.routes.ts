/**
 * @file auth.routes.ts
 * @description Rutas de autenticación y gestión de credenciales.
 */
import { Router } from 'express';
import { cambiarContrasena, login, registrarUsuario } from '../controllers/auth.controller';

const router = Router();
router.post('/login', login);
router.post('/register', registrarUsuario);
// Alias en español: las vistas de Terapeutas y Recepcionistas consumen /auth/registro
router.post('/registro', registrarUsuario);
router.put('/cambiar-contrasena', cambiarContrasena);

export default router;
