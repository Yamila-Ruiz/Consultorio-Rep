import { Router } from 'express';
import { deleteTerapeuta, getTerapeutas, updateTerapeuta } from '../controllers/terapeutas.controller';

const router = Router();
router.get('/', getTerapeutas);
router.put('/:id', updateTerapeuta);
router.delete('/:id', deleteTerapeuta);

export default router;