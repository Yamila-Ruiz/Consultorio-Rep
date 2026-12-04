/**
 * @file pagos.routes.ts
 * @description Rutas de pagos de citas.
 */
import { Router } from 'express';
import { getPagos, getUltimoNombreFacturacion, registrarPago } from '../controllers/pagos.controller';

const router = Router();
router.get('/', getPagos);
router.get('/ultimo-nombre-facturacion', getUltimoNombreFacturacion);
router.post('/', registrarPago);

export default router;
