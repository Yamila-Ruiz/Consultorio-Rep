import { Router } from 'express';
import { cancelarMulta, createMulta, getMultas, pagarMulta } from '../controllers/multas.controller';

const router = Router();
router.get('/', getMultas);
router.post('/', createMulta);
router.put('/:id/pagar', pagarMulta);
router.put('/:id/cancelar', cancelarMulta);

export default router;