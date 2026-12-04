import { Router } from 'express';
import { createCita, getCitas, updateCitaEstado } from '../controllers/citas.controller';

const router = Router();
router.get('/', getCitas);
router.post('/', createCita);
router.put('/:id/estado', updateCitaEstado);

export default router;