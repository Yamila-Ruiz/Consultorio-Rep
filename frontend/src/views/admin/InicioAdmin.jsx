import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Divider, Paper, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { IconHeartbeat, IconUserPlus, IconUserShield } from '@tabler/icons-react';
import PageCard from '../../components/PageCard.jsx';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

// Formatea fecha como "miércoles 02 de diciembre"
const formatearDiaMesActual = (fecha = new Date()) => {
    const diaSemana = fecha.toLocaleDateString('es-MX', { weekday: 'long' });
    const diaNumero = String(fecha.getDate()).padStart(2, '0');
    const mesNombre = fecha.toLocaleDateString('es-MX', { month: 'long' });
    return `${diaSemana} ${diaNumero} de ${mesNombre}`;
};

/**
 * Vista Inicio del ADMINISTRADOR.
 *
 * Bloque 1: "Al día de hoy, [díaSemana DD de mes] se han registrado [X] citas en este mes."
 *           X = citas ATENDIDA desde el día 01 del mes en curso hasta hoy (calculado en el backend).
 * Bloque 2: "Existen [Y] pacientes activos hasta el día [díaSemana DD de mes]."
 *           Y = total global de pacientes activos.
 * Accesos directos: REGISTRAR TERAPEUTA / RECEPCIONISTA / SERVICIO (abren el modal de alta vía `?nuevo=1`).
 */
export default function InicioAdmin() {
    const navigate = useNavigate();
    const [resumen, setResumen] = useState({ citasAtendidasMes: 0, pacientesActivos: 0 });
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState('');

    const textoFechaHoy = formatearDiaMesActual(new Date());

    useEffect(() => {
        let activo = true;
        const cargar = async () => {
            setCargando(true);
            try {
                // El conteo se hace en BD (GET /api/reportes/resumen) para no descargar todas las citas
                const res = await fetch(`${API_URL}/reportes/resumen`);
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'No se pudo cargar el resumen.');
                if (activo) setResumen(data);
            } catch (e) {
                if (activo) setError(e.message || 'No se pudo conectar con el servidor para cargar el resumen mensual.');
            } finally {
                if (activo) setCargando(false);
            }
        };
        cargar();
        return () => {
            activo = false;
        };
    }, []);

    const citasAsistidasMes = Number(resumen.citasAtendidasMes) || 0;
    const pacientesActivosCount = Number(resumen.pacientesActivos) || 0;

    return (
        <PageCard title="Panel de Administración">
            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            {/* Controles rápidos de registro solicitados para el Administrador */}
            <Paper variant="outlined" sx={{ p: 2.5, mb: 3, bgcolor: 'background.default' }}>
                <Typography variant="h4" sx={{ mb: 2 }}>
                    Accesos directos de registro
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <Button
                        variant="contained"
                        color="primary"
                        startIcon={<IconUserPlus size={18} />}
                        onClick={() => navigate('/terapeutas?nuevo=1')}
                    >
                        REGISTRAR TERAPEUTA
                    </Button>
                    <Button
                        variant="contained"
                        color="secondary"
                        startIcon={<IconUserShield size={18} />}
                        onClick={() => navigate('/recepcionistas?nuevo=1')}
                    >
                        REGISTRAR RECEPCIONISTA
                    </Button>
                    <Button
                        variant="outlined"
                        color="primary"
                        startIcon={<IconHeartbeat size={18} />}
                        onClick={() => navigate('/servicios?nuevo=1')}
                    >
                        REGISTRAR SERVICIO
                    </Button>
                </Stack>
            </Paper>

            {cargando ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                    <CircularProgress />
                </Box>
            ) : (
                <Grid container spacing={3}>
                    {/* Tarjeta 1: Reporte mensual de citas con asistencia */}
                    <Grid size={{ xs: 12, md: 6 }}>
                        <Paper
                            variant="outlined"
                            sx={{
                                p: 3,
                                height: '100%',
                                borderLeft: '6px solid',
                                borderLeftColor: 'primary.main' // <--- AQUÍ PUEDES CAMBIAR EL COLOR DE LA BARRA LATERAL DEL BLOQUE 1
                            }}
                        >
                            <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 700 }}>
                                REPORTE MENSUAL DE CITAS
                            </Typography>
                            <Divider sx={{ my: 1.5 }} />
                            {/* <--- AQUÍ PUEDES CAMBIAR EL COLOR DEL TEXTO PRINCIPAL (color="text.primary" o ej. "#1565c0") */}
                            <Typography variant="h3" sx={{ fontWeight: 500, lineHeight: 1.5, color: 'text.primary' }}>
                                Al día de hoy,{' '}
                                {/* <--- AQUÍ PUEDES CAMBIAR EL COLOR DE LA FECHA (color: 'primary.main' o ej. '#673ab7') */}
                                <Box component="span" sx={{ fontWeight: 700, color: 'primary.main' }}>
                                    {textoFechaHoy}
                                </Box>{' '}
                                se han registrado{' '}
                                {/* <--- AQUÍ PUEDES CAMBIAR EL COLOR DEL CONTEO DE CITAS (color: 'secondary.main' o ej. '#00c853') */}
                                <Box component="span" sx={{ fontWeight: 800, color: 'secondary.main' }}>
                                    {citasAsistidasMes} {citasAsistidasMes === 1 ? 'cita' : 'citas'}
                                </Box>{' '}
                                en este mes.
                            </Typography>
                        </Paper>
                    </Grid>

                    {/* Tarjeta 2: Reporte de pacientes activos */}
                    <Grid size={{ xs: 12, md: 6 }}>
                        <Paper
                            variant="outlined"
                            sx={{
                                p: 3,
                                height: '100%',
                                borderLeft: '6px solid',
                                borderLeftColor: 'secondary.main' // <--- AQUÍ PUEDES CAMBIAR EL COLOR DE LA BARRA LATERAL DEL BLOQUE 2
                            }}
                        >
                            <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 700 }}>
                                PACIENTES ACTIVOS EN EL CONSULTORIO
                            </Typography>
                            <Divider sx={{ my: 1.5 }} />
                            {/* <--- AQUÍ PUEDES CAMBIAR EL COLOR DEL TEXTO PRINCIPAL */}
                            <Typography variant="h3" sx={{ fontWeight: 500, lineHeight: 1.5, color: 'text.primary' }}>
                                Existen{' '}
                                {/* <--- AQUÍ PUEDES CAMBIAR EL COLOR DEL CONTEO DE PACIENTES */}
                                <Box component="span" sx={{ fontWeight: 800, color: 'secondary.main' }}>
                                    {pacientesActivosCount} {pacientesActivosCount === 1 ? 'paciente activo' : 'pacientes activos'}
                                </Box>{' '}
                                hasta el día{' '}
                                {/* <--- AQUÍ PUEDES CAMBIAR EL COLOR DE LA FECHA */}
                                <Box component="span" sx={{ fontWeight: 700, color: 'primary.main' }}>
                                    {textoFechaHoy}
                                </Box>
                                .
                            </Typography>
                        </Paper>
                    </Grid>
                </Grid>
            )}
        </PageCard>
    );
}