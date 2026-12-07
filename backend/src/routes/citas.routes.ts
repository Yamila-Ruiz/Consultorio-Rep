import { Router } from 'express';
import { createCita, getCitas, reagendarCita, updateCitaEstado } from '../controllers/citas.controller';

const router = Router();
router.get('/', getCitas);
router.post('/', createCita);
router.put('/:id/estado', updateCitaEstado);
router.put('/:id/reagendar', reagendarCita);

export default router;
