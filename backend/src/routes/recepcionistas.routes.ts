import { Router } from 'express';
import { deleteRecepcionista, getRecepcionistas, updateRecepcionista } from '../controllers/recepcionistas.controller';

const router = Router();
router.get('/', getRecepcionistas);
router.put('/:id', updateRecepcionista);
router.delete('/:id', deleteRecepcionista);

export default router;