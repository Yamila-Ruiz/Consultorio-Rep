/**
 * @file reportes.routes.ts
 * @description Rutas de indicadores y reportes del Administrador.
 */
import { Router } from 'express';
import { getIngresos, getReporteCitas, getResumen } from '../controllers/reportes.controller';

const router = Router();
router.get('/resumen', getResumen);
router.get('/ingresos', getIngresos);
router.get('/citas', getReporteCitas);

export default router;
