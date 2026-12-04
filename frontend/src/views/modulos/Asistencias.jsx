import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Alert,
    Button,
    MenuItem,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField
} from '@mui/material';
import { IconArrowLeft, IconUsers } from '@tabler/icons-react';
import PageCard from '../../components/PageCard.jsx';
import { getStoredUser } from '../../utils/session.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const formatearNombre = (p) => `${p?.nombre || ''} ${p?.aPaterno || ''} ${p?.aMaterno || ''}`.trim().toUpperCase();

/**
 * Módulo ASISTENCIAS.
 * Historial de citas con estado ATENDIDA (registradas desde Inicio: CONFIRMADA → ATENDIDA),
 * ordenadas de la más reciente a la más antigua según `fechaAtencion` (no se muestra como columna).
 *  - Terapeuta: solo sus pacientes.
 *  - Administrador / Recepcionista: vista global con filtro por terapeuta.
 */
export default function Asistencias() {
    const navigate = useNavigate();
    const usuario = getStoredUser();
    const rol = String(usuario?.rol || '').toLowerCase();
    const esTerapeuta = rol === 'terapeuta';
    const idTerapeutaSesion = Number(usuario?.perfil?.idTerapeuta);

    const [citas, setCitas] = useState([]);
    const [terapeutas, setTerapeutas] = useState([]);
    const [filtroTerapeuta, setFiltroTerapeuta] = useState('');
    const [busqueda, setBusqueda] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        const cargar = async () => {
            try {
                const [resCitas, resTer] = await Promise.all([fetch(`${API_URL}/citas`), fetch(`${API_URL}/terapeutas`)]);
                if (resCitas.ok) setCitas(await resCitas.json());
                if (resTer.ok) setTerapeutas(await resTer.json());
            } catch {
                setError('No se pudo cargar el historial de asistencias.');
            }
        };
        cargar();
    }, []);

    const asistencias = useMemo(() => {
        return citas
            .filter((c) => {
                if (c.estado !== 'ATENDIDA') return false;
                const idTerCita = Number(c.slotdisponibilidad?.idTerapeuta ?? c.slotdisponibilidad?.terapeuta?.idTerapeuta);
                if (esTerapeuta && idTerCita !== idTerapeutaSesion) return false;
                if (!esTerapeuta && filtroTerapeuta && idTerCita !== Number(filtroTerapeuta)) return false;

                const texto = `${formatearNombre(c.paciente)} ${c.servicio?.nombre || ''}`.toLowerCase();
                return texto.includes(busqueda.toLowerCase());
            })
            // Más recientes primero según el momento del registro de asistencia
            .sort((a, b) =>
                String(b.fechaAtencion || b.slotdisponibilidad?.fecha || '').localeCompare(String(a.fechaAtencion || a.slotdisponibilidad?.fecha || ''))
            );
    }, [citas, esTerapeuta, idTerapeutaSesion, filtroTerapeuta, busqueda]);

    return (
        <PageCard
            title={esTerapeuta ? 'Asistencias de mis Pacientes' : 'Registro de Asistencias'}
            secondary={
                <Stack direction="row" spacing={1}>
                    <Button variant="outlined" size="small" startIcon={<IconUsers size={16} />} onClick={() => navigate('/pacientes')}>
                        Pacientes
                    </Button>
                    <Button variant="outlined" size="small" startIcon={<IconArrowLeft size={16} />} onClick={() => navigate('/')}>
                        Inicio
                    </Button>
                </Stack>
            }
        >
            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3 }}>
                <TextField
                    fullWidth
                    size="small"
                    label="Buscar paciente o servicio"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                />
                {!esTerapeuta && (
                    <TextField
                        select
                        size="small"
                        label="Filtrar por terapeuta"
                        value={filtroTerapeuta}
                        onChange={(e) => setFiltroTerapeuta(e.target.value)}
                        sx={{ minWidth: 260 }}
                    >
                        <MenuItem value="">TODOS LOS TERAPEUTAS</MenuItem>
                        {terapeutas.map((t) => (
                            <MenuItem key={t.idTerapeuta} value={t.idTerapeuta}>
                                {formatearNombre(t)}
                            </MenuItem>
                        ))}
                    </TextField>
                )}
            </Stack>

            <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>
                                <strong>Fecha cita</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Paciente</strong>
                            </TableCell>
                            {!esTerapeuta && (
                                <TableCell>
                                    <strong>Terapeuta</strong>
                                </TableCell>
                            )}
                            <TableCell>
                                <strong>Servicio</strong>
                            </TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {asistencias.map((c) => (
                            <TableRow key={c.idCita}>
                                <TableCell>{String(c.slotdisponibilidad?.fecha || '').slice(0, 10)}</TableCell>
                                <TableCell>{formatearNombre(c.paciente)}</TableCell>
                                {!esTerapeuta && <TableCell>{formatearNombre(c.slotdisponibilidad?.terapeuta)}</TableCell>}
                                <TableCell>{(c.servicio?.nombre || '—').toUpperCase()}</TableCell>
                            </TableRow>
                        ))}
                        {asistencias.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={esTerapeuta ? 3 : 4} align="center">
                                    No hay asistencias registradas.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
        </PageCard>
    );
}