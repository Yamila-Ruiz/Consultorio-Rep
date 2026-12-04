import { Router } from 'express';
import { createSlot, createSlotsRecurrentes, deleteSlot, getSlots } from '../controllers/slots.controller';

const router = Router();
router.get('/', getSlots);
router.post('/', createSlot);
router.post('/recurrentes', createSlotsRecurrentes);
router.delete('/:id', deleteSlot);

export default router;