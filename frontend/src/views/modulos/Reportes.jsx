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
    ToggleButton,
    ToggleButtonGroup,
    Typography
} from '@mui/material';
import { IconArrowLeft, IconFileTypePdf } from '@tabler/icons-react';
import PageCard from '../../components/PageCard.jsx';
import ConfigurarReporteDialog from '../../components/ConfigurarReporteDialog.jsx';
import { agruparIngresos } from '../../utils/reportePdf.js';
import GraficaBarrasVerticales from '../../components/GraficaBarrasVerticales.jsx';
import { citaDePago, errorPeriodo, formatoMoneda, metodoLegible, sumarDiasISO } from '../../utils/formato.js';
import { COLOR_MULTA, estiloFilaMulta } from '../../utils/colores.js';
import ReporteCitas from './ReporteCitas.jsx';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const obtenerFechaLocalISO = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const nombreCompleto = (p) => `${p?.nombre || ''} ${p?.aPaterno || ''} ${p?.aMaterno || ''}`.trim().toUpperCase();

const COLOR_SERVICIOS = '#257de0';

/**
 * Módulo REPORTES (Administrador), organizado en pestañas:
 *  - INGRESOS: suma de pagos por día o por periodo y, en periodo, gráfica de barras verticales de ingresos
 *    por semana, mes o año (servicios y multas apiladas).
 *  - CITAS: terapeuta con más pacientes, con más citas y % de asistencia; conteo de citas por terapeuta
 *    con su porcentaje del total, y tabla de pacientes (ver `ReporteCitas.jsx`).
 * "Generar PDF" abre la ventana para configurar el reporte impreso (ver `ConfigurarReporteDialog.jsx`).
 * La agrupación de ingresos (`agruparIngresos`) es la misma que usa el PDF, así la gráfica coincide en ambos.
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
    const [agrupacion, setAgrupacion] = useState('SEMANA'); // 'SEMANA' | 'MES' | 'AÑO' (gráfica de ingresos)
    const [configurarPdf, setConfigurarPdf] = useState(false);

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
                // Periodo inválido ("Hasta" no posterior a "Desde"): no se muestra ningún resultado
                if (errorPeriodo(fechaInicio, fechaFin)) return false;
                if (fechaInicio && fechaPago < fechaInicio) return false;
                if (fechaFin && fechaPago > fechaFin) return false;
                return true;
            })
            .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    }, [pagos, modoFiltro, fechaDia, fechaInicio, fechaFin]);

    const barrasIngresos = useMemo(
        () => (modoFiltro === 'PERIODO' ? agruparIngresos(pagosFiltrados, fechaInicio, fechaFin, agrupacion) : []),
        [pagosFiltrados, modoFiltro, fechaInicio, fechaFin, agrupacion]
    );

    const sumaIngresos = useMemo(() => pagosFiltrados.reduce((acum, p) => acum + Number(p.monto || 0), 0), [pagosFiltrados]);

    return (
        <PageCard
            title="Reportes"
            secondary={
                <Stack direction="row" spacing={1}>
                    <Button
                        variant="contained"
                        size="small"
                        startIcon={<IconFileTypePdf size={16} />}
                        onClick={() => setConfigurarPdf(true)}
                    >
                        Generar PDF
                    </Button>
                    <Button variant="outlined" size="small" startIcon={<IconArrowLeft size={16} />} onClick={() => navigate('/')}>
                        Inicio
                    </Button>
                </Stack>
            }
        >
            {configurarPdf && <ConfigurarReporteDialog open onClose={() => setConfigurarPdf(false)} />}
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
                            spacing={2}
                            sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}
                        >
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
                                        slotProps={{ inputLabel: { shrink: true } }}
                                        value={fechaDia}
                                        onChange={(e) => setFechaDia(e.target.value)}
                                    />
                                ) : (
                                    <>
                                        <TextField
                                            size="small"
                                            type="date"
                                            label="Desde"
                                            slotProps={{
                                                inputLabel: { shrink: true },
                                                htmlInput: { max: sumarDiasISO(fechaFin, -1) || undefined }
                                            }}
                                            value={fechaInicio}
                                            onChange={(e) => setFechaInicio(e.target.value)}
                                        />
                                        <TextField
                                            size="small"
                                            type="date"
                                            label="Hasta"
                                            slotProps={{
                                                inputLabel: { shrink: true },
                                                htmlInput: { min: sumarDiasISO(fechaInicio, 1) || undefined }
                                            }}
                                            error={Boolean(errorPeriodo(fechaInicio, fechaFin))}
                                            helperText={errorPeriodo(fechaInicio, fechaFin)}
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
                                    {formatoMoneda(sumaIngresos)}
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
                                                <Chip
                                                    size="small"
                                                    label="MULTA"
                                                    sx={{ bgcolor: COLOR_MULTA.borde, color: '#fff', fontWeight: 700 }}
                                                />
                                            ) : (
                                                (p.cita?.servicio?.nombre || '—').toUpperCase()
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Chip size="small" label={metodoLegible(p.metodo)} />
                                        </TableCell>
                                        <TableCell align="right">
                                            <strong>{formatoMoneda(p.monto)}</strong>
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

                    {/* Gráfica de ingresos del periodo agrupados por semana, mes o año (debajo de la tabla) */}
                    {modoFiltro === 'PERIODO' && !errorPeriodo(fechaInicio, fechaFin) && (
                        <Paper variant="outlined" sx={{ p: 2, mt: 3 }}>
                            <Stack
                                direction="row"
                                spacing={2}
                                sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5, flexWrap: 'wrap' }}
                            >
                                <Typography variant="h5">
                                    Ingresos por {agrupacion === 'AÑO' ? 'año' : agrupacion === 'MES' ? 'mes' : 'semana'}
                                </Typography>
                                <ToggleButtonGroup
                                    size="small"
                                    exclusive
                                    color="primary"
                                    value={agrupacion}
                                    onChange={(_e, v) => v && setAgrupacion(v)}
                                >
                                    <ToggleButton value="SEMANA">Semanas</ToggleButton>
                                    <ToggleButton value="MES">Meses</ToggleButton>
                                    <ToggleButton value="AÑO">Años</ToggleButton>
                                </ToggleButtonGroup>
                            </Stack>
                            <GraficaBarrasVerticales
                                datos={barrasIngresos}
                                formato={formatoMoneda}
                                leyenda={[
                                    { nombre: 'Servicios', color: COLOR_SERVICIOS },
                                    { nombre: 'Multas', color: COLOR_MULTA.borde }
                                ]}
                                vacio="No hay ingresos en el periodo seleccionado."
                            />
                        </Paper>
                    )}
                </>
            )}
        </PageCard>
    );
}
