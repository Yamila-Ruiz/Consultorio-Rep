/**
 * @file app.ts
 * @description Construye la aplicación Express con todas las rutas `/api/*`, sin abrir el puerto.
 * `index.ts` la pone a escuchar; las pruebas de integración la importan directamente con supertest.
 */
import express from 'express';
import cors from 'cors';

import authRoutes from './routes/auth.routes';
import recepcionistasRoutes from './routes/recepcionistas.routes';
import terapeutasRoutes from './routes/terapeutas.routes';
import pacientesRoutes from './routes/pacientes.routes';
import serviciosRoutes from './routes/servicios.routes';
import slotsRoutes from './routes/slots.routes';
import citasRoutes from './routes/citas.routes';
import pagosRoutes from './routes/pagos.routes';
import multasRoutes from './routes/multas.routes';
import reportesRoutes from './routes/reportes.routes';

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/recepcionistas', recepcionistasRoutes);
app.use('/api/terapeutas', terapeutasRoutes);
app.use('/api/pacientes', pacientesRoutes);
app.use('/api/servicios', serviciosRoutes);
app.use('/api/slots', slotsRoutes);
app.use('/api/citas', citasRoutes);
app.use('/api/pagos', pagosRoutes);
app.use('/api/multas', multasRoutes);
app.use('/api/reportes', reportesRoutes);

export default app;
