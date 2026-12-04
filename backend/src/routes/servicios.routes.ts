import { Router } from 'express';
import { createServicio, deleteServicio, getServicios, updateServicio } from '../controllers/servicios.controller';

const router = Router();
router.get('/', getServicios);
router.post('/', createServicio);
router.put('/:id', updateServicio);
router.delete('/:id', deleteServicio);

export default router;