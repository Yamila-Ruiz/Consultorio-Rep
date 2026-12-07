import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Alert,
    Box,
    Button,
    Chip,
    FormControl,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    Stack,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Tabs,
    TextField,
    Typography
} from '@mui/material';
import { IconArrowLeft } from '@tabler/icons-react';
import PageCard from '../../components/PageCard.jsx';
import { citaDePago, metodoLegible } from '../../utils/formato.js';
import { COLOR_MULTA, estiloFilaMulta } from '../../utils/colores.js';
import ReporteCitas from './ReporteCitas.jsx';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const obtenerFechaLocalISO = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const nombreCompleto = (p) => `${p?.nombre || ''} ${p?.aPaterno || ''} ${p?.aMaterno || ''}`.trim().toUpperCase();

/**
 * Módulo REPORTES (Administrador), organizado en pestañas:
 *  - INGRESOS: suma de pagos por día o por periodo.
 *  - CITAS: conteo de citas por terapeuta y periodo, con gráficas (ver `ReporteCitas.jsx`).
 */
export default function Reportes() {
    const navigate = useNavigate();
    const hoyISO = obtenerFechaLocalISO();
    const primerDiaMesISO = `${hoyISO.slice(0, 8)}01`;

    const [pestana, setPestana] = useState('INGRESOS'); // 'INGRESOS' | 'CITAS'
    const [pagos, setPagos] = useState([]);
    const [error, setError] = useState('');
    const [modoFiltro, setModoFiltro] = useState('PERIODO'); // 'DIA' | 'PERIODO'
    const [fechaDia, setFechaDia] = useState(hoyISO);
    const [fechaInicio, setFechaInicio] = useState(primerDiaMesISO);
    const [fechaFin, setFechaFin] = useState(hoyISO);

    useEffect(() => {
        const cargarPagos = async () => {
            try {
                const res = await fetch(`${API_URL}/pagos`);
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'No se pudieron cargar los pagos');
                setPagos(Array.isArray(data) ? data : []);
            } catch (e) {
                setError(e.message || 'Error al cargar los ingresos.');
            }
        };
        cargarPagos();
    }, []);

    const pagosFiltrados = useMemo(() => {
        return pagos
            .filter((p) => {
                const fechaPago = String(p.fecha || '').slice(0, 10);
                if (!fechaPago) return false;
                if (modoFiltro === 'DIA') {
                    return fechaPago === fechaDia;
                }
                if (fechaInicio && fechaPago < fechaInicio) return false;
                if (fechaFin && fechaPago > fechaFin) return false;
                return true;
            })
            .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    }, [pagos, modoFiltro, fechaDia, fechaInicio, fechaFin]);

    const sumaIngresos = useMemo(() => pagosFiltrados.reduce((acum, p) => acum + Number(p.monto || 0), 0), [pagosFiltrados]);

    return (
        <PageCard
            title="Reportes"
            secondary={
                <Button variant="outlined" size="small" startIcon={<IconArrowLeft size={16} />} onClick={() => navigate('/')}>
                    Inicio
                </Button>
            }
        >
            <Tabs value={pestana} onChange={(_e, v) => setPestana(v)} sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}>
                <Tab value="INGRESOS" label="Ingresos" />
                <Tab value="CITAS" label="Citas" />
            </Tabs>

            {pestana === 'CITAS' && <ReporteCitas />}

            {pestana === 'INGRESOS' && (
                <>
                    {error && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {error}
                        </Alert>
                    )}

                    <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                        <Stack
                            direction={{ xs: 'column', md: 'row' }}
                            spacing={2} sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
                                <FormControl size="small" sx={{ minWidth: 190 }}>
                                    <InputLabel>Consultar por</InputLabel>
                                    <Select label="Consultar por" value={modoFiltro} onChange={(e) => setModoFiltro(e.target.value)}>
                                        <MenuItem value="DIA">Por día</MenuItem>
                                        <MenuItem value="PERIODO">Por periodo</MenuItem>
                                    </Select>
                                </FormControl>

                                {modoFiltro === 'DIA' ? (
                                    <TextField
                                        size="small"
                                        type="date"
                                        label="Fecha"
                                        InputLabelProps={{ shrink: true }}
                                        value={fechaDia}
                                        onChange={(e) => setFechaDia(e.target.value)}
                                    />
                                ) : (
                                    <>
                                        <TextField
                                            size="small"
                                            type="date"
                                            label="Desde"
                                            InputLabelProps={{ shrink: true }}
                                            value={fechaInicio}
                                            onChange={(e) => setFechaInicio(e.target.value)}
                                        />
                                        <TextField
                                            size="small"
                                            type="date"
                                            label="Hasta"
                                            InputLabelProps={{ shrink: true }}
                                            value={fechaFin}
                                            onChange={(e) => setFechaFin(e.target.value)}
                                        />
                                    </>
                                )}
                            </Stack>

                            <Paper
                                variant="outlined"
                                sx={{
                                    px: 2.5,
                                    py: 1.25,
                                    bgcolor: 'primary.light',
                                    borderColor: 'primary.main'
                                }}
                            >
                                <Typography variant="caption" color="primary.800" fontWeight={700}>
                                    SUMA DE INGRESOS ({pagosFiltrados.length} {pagosFiltrados.length === 1 ? 'pago' : 'pagos'})
                                </Typography>
                                <Typography variant="h3" color="primary.800" fontWeight={800}>
                                    ${sumaIngresos.toFixed(2)}
                                </Typography>
                            </Paper>
                        </Stack>
                    </Paper>

                    <TableContainer component={Paper} variant="outlined">
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell>
                                        <strong>Fecha</strong>
                                    </TableCell>
                                    <TableCell>
                                        <strong>Paciente</strong>
                                    </TableCell>
                                    <TableCell>
                                        <strong>Terapeuta</strong>
                                    </TableCell>
                                    <TableCell>
                                        <strong>Servicio</strong>
                                    </TableCell>
                                    <TableCell>
                                        <strong>Método de pago</strong>
                                    </TableCell>
                                    <TableCell align="right">
                                        <strong>Monto</strong>
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {pagosFiltrados.map((p) => (
                                    <TableRow key={p.idPago} sx={estiloFilaMulta(p)}>
                                        <TableCell>{String(p.fecha).slice(0, 10)}</TableCell>
                                        <TableCell>{nombreCompleto(citaDePago(p)?.paciente) || '—'}</TableCell>
                                        <TableCell>{nombreCompleto(citaDePago(p)?.slotdisponibilidad?.terapeuta) || '—'}</TableCell>
                                        <TableCell>
                                            {p.esMulta ? (
                                                <Chip size="small" label="MULTA" sx={{ bgcolor: COLOR_MULTA.borde, color: '#fff', fontWeight: 700 }} />
                                            ) : (
                                                (p.cita?.servicio?.nombre || '—').toUpperCase()
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Chip size="small" label={metodoLegible(p.metodo)} />
                                        </TableCell>
                                        <TableCell align="right">
                                            <strong>${Number(p.monto || 0).toFixed(2)}</strong>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {pagosFiltrados.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={6} align="center">
                                            No se encontraron pagos registrados en la fecha o periodo seleccionado.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </>
            )}
        </PageCard>
    );
}
