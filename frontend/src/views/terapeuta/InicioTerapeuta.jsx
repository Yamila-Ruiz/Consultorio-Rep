import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Divider,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography
} from '@mui/material';
import Grid from '@mui/material/Grid';
import { IconClipboardCheck, IconUsers } from '@tabler/icons-react';
import PageCard from '../../components/PageCard.jsx';
import { getStoredUser } from '../../utils/session.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const fechaLocal = () => {
    const fecha = new Date();
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
};

const nombreCompleto = (persona) =>
    `${persona?.nombre || ''} ${persona?.aPaterno || ''} ${persona?.aMaterno || ''}`.trim().toUpperCase();

const horaLocal = (valor) => {
    if (typeof valor !== 'string') return '--:--';
    const coincidencia = valor.match(/T(\d{2}:\d{2})/) || valor.match(/^(\d{2}:\d{2})/);
    return coincidencia ? coincidencia[1] : valor.slice(0, 5);
};

const fechaLegible = (valor) =>
    new Date(`${valor}T12:00:00`).toLocaleDateString('es-MX', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });

export default function InicioTerapeuta() {
    const navigate = useNavigate();
    const usuario = getStoredUser();
    const idTerapeuta = Number(usuario?.perfil?.idTerapeuta);
    const idValido = Number.isSafeInteger(idTerapeuta) && idTerapeuta > 0;
    const [citas, setCitas] = useState([]);
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(true);
    const [ahora, setAhora] = useState(new Date());
    const hoy = fechaLocal();

    useEffect(() => {
        const reloj = setInterval(() => setAhora(new Date()), 30000);
        return () => clearInterval(reloj);
    }, []);

    useEffect(() => {
        let activo = true;

        if (!idValido) {
            setError('No se pudo identificar la cuenta del terapeuta. Cierra sesión e inicia nuevamente.');
            setCargando(false);
            return () => {
                activo = false;
            };
        }

        const cargarDatos = async () => {
            setCargando(true);
            setError('');
            try {
                const respuestaCitas = await fetch(`${API_URL}/citas`);
                const listaCitas = await respuestaCitas.json();
                if (!respuestaCitas.ok) throw new Error(listaCitas?.error || 'No fue posible cargar las citas.');
                if (activo) {
                    setCitas(Array.isArray(listaCitas) ? listaCitas : []);
                }
            } catch (requestError) {
                if (activo) {
                    setError(requestError instanceof Error ? requestError.message : 'No fue posible cargar los datos.');
                }
            } finally {
                if (activo) setCargando(false);
            }
        };

        cargarDatos();
        return () => {
            activo = false;
        };
    }, [idTerapeuta, idValido]);

    const citasAgendadas = useMemo(
        () =>
            citas
                .filter((cita) => {
                    const fecha = cita.slotdisponibilidad?.fecha?.slice(0, 10);
                    const terapeutaId = cita.slotdisponibilidad?.idTerapeuta ?? cita.slotdisponibilidad?.terapeuta?.idTerapeuta;
                    return (
                        Number(terapeutaId) === idTerapeuta &&
                        fecha >= hoy &&
                        ['AGENDADA', 'CONFIRMADA', 'REAGENDADA'].includes(cita.estado)
                    );
                })
                .sort((a, b) => {
                    const fechaA = a.slotdisponibilidad?.fecha?.slice(0, 10) || '';
                    const fechaB = b.slotdisponibilidad?.fecha?.slice(0, 10) || '';
                    return (
                        fechaA.localeCompare(fechaB) ||
                        horaLocal(a.slotdisponibilidad?.inicio).localeCompare(horaLocal(b.slotdisponibilidad?.inicio))
                    );
                }),
        [citas, hoy, idTerapeuta]
    );

    const minutosActuales = ahora.getHours() * 60 + ahora.getMinutes();

    const citaActual = useMemo(() => {
        return citasAgendadas.find((c) => {
            const fecha = c.slotdisponibilidad?.fecha?.slice(0, 10);
            if (fecha !== hoy) return false;
            const ini = horaLocal(c.slotdisponibilidad?.inicio);
            const fin = horaLocal(c.slotdisponibilidad?.fin);
            const minIni = Number(ini.slice(0, 2)) * 60 + Number(ini.slice(3, 5));
            const minFin = Number(fin.slice(0, 2)) * 60 + Number(fin.slice(3, 5));
            return minutosActuales >= minIni && minutosActuales < minFin;
        });
    }, [citasAgendadas, hoy, minutosActuales]);

    const proximaCita = useMemo(() => {
        return citasAgendadas.find((c) => {
            if (citaActual && c.idCita === citaActual.idCita) return false;
            const fecha = c.slotdisponibilidad?.fecha?.slice(0, 10);
            if (fecha > hoy) return true;
            const ini = horaLocal(c.slotdisponibilidad?.inicio);
            const minIni = Number(ini.slice(0, 2)) * 60 + Number(ini.slice(3, 5));
            return fecha === hoy && minIni >= minutosActuales;
        });
    }, [citasAgendadas, citaActual, hoy, minutosActuales]);

    const nombreTerapeuta = nombreCompleto(usuario?.perfil) || 'TERAPEUTA';

    return (
        <PageCard
            title="Mi Panel de Atención"
            secondary={
                <Stack direction="row" spacing={1}>
                    <Button variant="outlined" size="small" startIcon={<IconUsers size={16} />} onClick={() => navigate('/pacientes')}>
                        Mis Pacientes
                    </Button>
                    <Button variant="outlined" size="small" startIcon={<IconClipboardCheck size={16} />} onClick={() => navigate('/asistencias')}>
                        Asistencias
                    </Button>
                </Stack>
            }
        >
            <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 2 }}>
                Bienvenido/a, <strong>{nombreTerapeuta}</strong>
            </Typography>

            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            {cargando ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                    <CircularProgress aria-label="Cargando citas" />
                </Box>
            ) : (
                <Stack spacing={3}>
                    {/* Tarjetas destacadas: Cita Actual y Próxima Cita Agendada */}
                    <Grid container spacing={2.5}>
                        <Grid size={{ xs: 12, md: 6 }}>
                            <Paper
                                variant="outlined"
                                sx={{
                                    p: 2.5,
                                    height: '100%',
                                    borderLeft: '6px solid',
                                    borderLeftColor: 'primary.main',
                                    bgcolor: citaActual ? 'primary.light' : 'background.paper'
                                }}
                            >
                                <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                                    <Typography variant="overline" fontWeight={700} color="primary.800">
                                        CITA ACTUAL (EN CURSO)
                                    </Typography>
                                    {citaActual && <Chip size="small" color="primary" label="EN CURSO" />}
                                </Stack>
                                <Divider sx={{ mb: 1.5 }} />
                                {citaActual ? (
                                    <Box>
                                        <Typography variant="h4" fontWeight={700}>
                                            {nombreCompleto(citaActual.paciente)}
                                        </Typography>
                                        <Typography variant="body1" sx={{ mt: 0.5 }}>
                                            Horario: <strong>{horaLocal(citaActual.slotdisponibilidad?.inicio)} – {horaLocal(citaActual.slotdisponibilidad?.fin)}</strong>
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Servicio: {(citaActual.servicio?.nombre || '—').toUpperCase()}
                                        </Typography>
                                    </Box>
                                ) : (
                                    <Typography color="text.secondary">No tienes ninguna cita en curso en este momento.</Typography>
                                )}
                            </Paper>
                        </Grid>

                        <Grid size={{ xs: 12, md: 6 }}>
                            <Paper
                                variant="outlined"
                                sx={{
                                    p: 2.5,
                                    height: '100%',
                                    borderLeft: '6px solid',
                                    borderLeftColor: 'secondary.main'
                                }}
                            >
                                <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                                    <Typography variant="overline" fontWeight={700} color="secondary.800">
                                        PRÓXIMA CITA AGENDADA
                                    </Typography>
                                    {proximaCita && <Chip size="small" color="secondary" label={proximaCita.estado} />}
                                </Stack>
                                <Divider sx={{ mb: 1.5 }} />
                                {proximaCita ? (
                                    <Box>
                                        <Typography variant="h4" fontWeight={700}>
                                            {nombreCompleto(proximaCita.paciente)}
                                        </Typography>
                                        <Typography variant="body1" sx={{ mt: 0.5 }}>
                                            Fecha: <strong>{fechaLegible(proximaCita.slotdisponibilidad?.fecha?.slice(0, 10))}</strong>
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Horario: <strong>{horaLocal(proximaCita.slotdisponibilidad?.inicio)} – {horaLocal(proximaCita.slotdisponibilidad?.fin)}</strong> · {(proximaCita.servicio?.nombre || '—').toUpperCase()}
                                        </Typography>
                                    </Box>
                                ) : (
                                    <Typography color="text.secondary">No tienes próximas citas agendadas.</Typography>
                                )}
                            </Paper>
                        </Grid>
                    </Grid>

                    {/* Tabla completa de próximas citas */}
                    <Paper variant="outlined" sx={{ p: 2 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                            <Typography variant="h4">Agenda de próximas citas</Typography>
                            <Chip label={citasAgendadas.length} color="primary" size="small" />
                        </Box>
                        <TableContainer>
                            <Table size="small" aria-label="Próximas citas del terapeuta">
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Fecha</TableCell>
                                        <TableCell>Hora</TableCell>
                                        <TableCell>Paciente</TableCell>
                                        <TableCell>Servicio</TableCell>
                                        <TableCell>Estado</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {citasAgendadas.map((cita) => {
                                        const fecha = cita.slotdisponibilidad?.fecha?.slice(0, 10) || '';
                                        return (
                                            <TableRow key={cita.idCita}>
                                                <TableCell>{fecha ? fechaLegible(fecha) : '—'}</TableCell>
                                                <TableCell>{horaLocal(cita.slotdisponibilidad?.inicio)}</TableCell>
                                                <TableCell>{nombreCompleto(cita.paciente) || 'SIN PACIENTE'}</TableCell>
                                                <TableCell>{cita.servicio?.nombre || '—'}</TableCell>
                                                <TableCell>
                                                    <Chip label={cita.estado} color={cita.estado === 'CONFIRMADA' ? 'info' : 'primary'} size="small" />
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                    {citasAgendadas.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={5} align="center">
                                                No tienes citas próximas agendadas.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Paper>
                </Stack>
            )}
        </PageCard>
    );
}
