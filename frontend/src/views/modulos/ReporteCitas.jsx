/**
 * @file ReporteCitas.jsx
 * @description Pestaña "Citas" del módulo Reportes (Administrador): conteo de citas por terapeuta en un periodo,
 * con dos gráficas y una tabla de respaldo.
 *
 *  1. Barras horizontales: total de citas por terapeuta (una sola serie, un solo color).
 *  2. Barras apiladas: el mismo total desglosado por estado de la cita.
 *  3. Tabla: los mismos números (vista accesible e imprimible).
 *
 * El periodo se toma por la FECHA DEL HORARIO de la cita (no por la fecha en que se agendó).
 */
import { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    Box,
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
    TextField,
    Tooltip,
    Typography
} from '@mui/material';
import { API_URL } from '../../utils/session.js';
import { fechaLocalISO, nombreCompleto } from '../../utils/formato.js';

/**
 * 🎨 Colores de las gráficas. Paleta categórica validada (distinguible con daltonismo, orden fijo):
 * el color sigue al ESTADO, nunca a su posición en la barra. Cambia aquí los tonos si lo necesitas.
 */
const COLOR_TOTAL = '#257de0';
const ESTADOS = [
    { clave: 'AGENDADA', color: '#257de0' },
    { clave: 'CONFIRMADA', color: '#f47230' },
    { clave: 'ATENDIDA', color: '#00b894' },
    { clave: 'INASISTENCIA', color: '#f2a600' },
    { clave: 'CANCELADA', color: '#ee7fac' },
    { clave: 'REAGENDADA', color: '#8055c8' }
];

/** Atajos de periodo: cada uno devuelve `{ desde, hasta }` en `YYYY-MM-DD`. */
const ATAJOS = [
    {
        etiqueta: 'Este mes',
        rango: () => {
            const h = new Date();
            return {
                desde: fechaLocalISO(new Date(h.getFullYear(), h.getMonth(), 1)),
                hasta: fechaLocalISO(new Date(h.getFullYear(), h.getMonth() + 1, 0))
            };
        }
    },
    {
        etiqueta: 'Mes anterior',
        rango: () => {
            const h = new Date();
            return {
                desde: fechaLocalISO(new Date(h.getFullYear(), h.getMonth() - 1, 1)),
                hasta: fechaLocalISO(new Date(h.getFullYear(), h.getMonth(), 0))
            };
        }
    },
    {
        etiqueta: 'Últimos 3 meses',
        rango: () => {
            const h = new Date();
            return {
                desde: fechaLocalISO(new Date(h.getFullYear(), h.getMonth() - 2, 1)),
                hasta: fechaLocalISO(new Date(h.getFullYear(), h.getMonth() + 1, 0))
            };
        }
    },
    {
        etiqueta: 'Este año',
        rango: () => {
            const a = new Date().getFullYear();
            return { desde: `${a}-01-01`, hasta: `${a}-12-31` };
        }
    }
];

/** Contenido del tooltip de una barra. */
const TextoTooltip = ({ titulo, filas }) => (
    <Box sx={{ textTransform: 'uppercase' }}>
        <Typography variant="caption" sx={{ display: 'block', fontWeight: 700 }}>
            {titulo}
        </Typography>
        {filas.map(([k, v]) => (
            <Typography key={k} variant="caption" sx={{ display: 'block' }}>
                {`${k}: ${v}`}
            </Typography>
        ))}
    </Box>
);

/**
 * Gráfica 1: total de citas por terapeuta (barras horizontales, valor rotulado al final de cada barra).
 * @param {{ filas: Array<{ idTerapeuta: number, total: number }>, maximo: number }} props
 */
function GraficaTotales({ filas, maximo }) {
    return (
        <Stack spacing={1.25}>
            {filas.map((t) => (
                <Stack key={t.idTerapeuta} direction="row" alignItems="center" spacing={1.5}>
                    <Typography variant="body2" sx={{ width: 200, flexShrink: 0 }} noWrap title={nombreCompleto(t)}>
                        {nombreCompleto(t)}
                    </Typography>
                    <Tooltip
                        title={<TextoTooltip titulo={nombreCompleto(t)} filas={[['Total de citas', t.total]]} />}
                        placement="top"
                        arrow
                    >
                        {/* Zona de hover más grande que la barra */}
                        <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', py: 0.5, cursor: 'default' }}>
                            <Box
                                sx={{
                                    height: 16,
                                    width: `${maximo ? (t.total / maximo) * 100 : 0}%`,
                                    minWidth: t.total ? 4 : 0,
                                    bgcolor: COLOR_TOTAL,
                                    borderRadius: '0 4px 4px 0'
                                }}
                            />
                            <Typography variant="body2" fontWeight={700} sx={{ ml: 1 }}>
                                {t.total}
                            </Typography>
                        </Box>
                    </Tooltip>
                </Stack>
            ))}
        </Stack>
    );
}

/**
 * Gráfica 2: citas por terapeuta desglosadas por estado (barras apiladas con separación de 2px entre segmentos).
 * @param {{ filas: Array<{ idTerapeuta: number, total: number, porEstado: Record<string, number> }>, maximo: number }} props
 */
function GraficaPorEstado({ filas, maximo }) {
    return (
        <Box>
            {/* Leyenda: siempre visible, el color nunca es la única pista (también hay tooltip y tabla) */}
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={2} sx={{ mb: 2 }}>
                {ESTADOS.map((e) => (
                    <Stack key={e.clave} direction="row" alignItems="center" spacing={0.75}>
                        <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: e.color }} />
                        <Typography variant="caption" color="text.primary">
                            {e.clave}
                        </Typography>
                    </Stack>
                ))}
            </Stack>
            <Stack spacing={1.25}>
                {filas.map((t) => {
                    const segmentos = ESTADOS.filter((e) => t.porEstado[e.clave] > 0);
                    return (
                        <Stack key={t.idTerapeuta} direction="row" alignItems="center" spacing={1.5}>
                            <Typography variant="body2" sx={{ width: 200, flexShrink: 0 }} noWrap title={nombreCompleto(t)}>
                                {nombreCompleto(t)}
                            </Typography>
                            <Box sx={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                                <Box sx={{ display: 'flex', gap: '2px', width: `${maximo ? (t.total / maximo) * 100 : 0}%` }}>
                                    {segmentos.map((e, i) => (
                                        <Tooltip
                                            key={e.clave}
                                            arrow
                                            placement="top"
                                            title={
                                                <TextoTooltip
                                                    titulo={nombreCompleto(t)}
                                                    filas={[
                                                        [e.clave, t.porEstado[e.clave]],
                                                        ['Total de citas', t.total]
                                                    ]}
                                                />
                                            }
                                        >
                                            <Box sx={{ flexGrow: t.porEstado[e.clave], flexBasis: 0, py: 0.5, cursor: 'default' }}>
                                                <Box
                                                    sx={{
                                                        height: 16,
                                                        minWidth: 4,
                                                        bgcolor: e.color,
                                                        borderRadius: i === segmentos.length - 1 ? '0 4px 4px 0' : 0
                                                    }}
                                                />
                                            </Box>
                                        </Tooltip>
                                    ))}
                                </Box>
                                <Typography variant="body2" fontWeight={700} sx={{ ml: 1 }}>
                                    {t.total}
                                </Typography>
                            </Box>
                        </Stack>
                    );
                })}
            </Stack>
        </Box>
    );
}

/**
 * Pestaña de reporte de citas por terapeuta y periodo.
 */
export default function ReporteCitas() {
    const [periodo, setPeriodo] = useState(() => ATAJOS[0].rango());
    const [reporte, setReporte] = useState(null);
    const [idTerapeuta, setIdTerapeuta] = useState('');
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(false);

    /** Consulta `GET /reportes/citas` para el periodo seleccionado. */
    const cargar = useCallback(async ({ desde, hasta }, signal) => {
        setError('');
        if (!desde || !hasta || desde > hasta) {
            setCargando(false);
            if (desde && hasta) setError('La fecha inicial no puede ser mayor a la final.');
            return;
        }
        setCargando(true);
        try {
            const res = await fetch(`${API_URL}/reportes/citas?desde=${desde}&hasta=${hasta}`, { signal });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'No se pudo generar el reporte de citas.');
            if (!signal.aborted) setReporte(data);
        } catch (e) {
            if (!signal.aborted) setError(e.message);
        } finally {
            if (!signal.aborted) setCargando(false);
        }
    }, []);

    useEffect(() => {
        const peticion = new AbortController();
        cargar(periodo, peticion.signal);
        return () => peticion.abort();
    }, [periodo, cargar]);

    const reporteActual = reporte?.desde === periodo.desde && reporte?.hasta === periodo.hasta ? reporte : null;
    const filas = reporteActual?.terapeutas ?? [];
    const terapeutaElegido = filas.find((t) => String(t.idTerapeuta) === idTerapeuta);
    const atendidas = (terapeutaElegido ?? reporteActual)?.porEstado.ATENDIDA ?? 0;
    const maximo = Math.max(0, ...filas.map((t) => t.total));

    return (
        <Box>
            {/* Filtros en una sola fila sobre las gráficas */}
            <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
                    <Stack direction={{ xs: 'column', sm: 'row' }} flexWrap="wrap" useFlexGap spacing={2} alignItems={{ sm: 'center' }}>
                        <TextField
                            size="small"
                            type="date"
                            label="Desde"
                            slotProps={{ inputLabel: { shrink: true } }}
                            value={periodo.desde}
                            onChange={(e) => setPeriodo((p) => ({ ...p, desde: e.target.value }))}
                        />
                        <TextField
                            size="small"
                            type="date"
                            label="Hasta"
                            slotProps={{ inputLabel: { shrink: true } }}
                            value={periodo.hasta}
                            onChange={(e) => setPeriodo((p) => ({ ...p, hasta: e.target.value }))}
                        />
                        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1}>
                            {ATAJOS.map((a) => {
                                const r = a.rango();
                                const activo = r.desde === periodo.desde && r.hasta === periodo.hasta;
                                return (
                                    <Button
                                        key={a.etiqueta}
                                        size="small"
                                        variant={activo ? 'contained' : 'outlined'}
                                        onClick={() => setPeriodo(r)}
                                        sx={{ whiteSpace: 'nowrap' }}
                                    >
                                        {a.etiqueta}
                                    </Button>
                                );
                            })}
                        </Stack>
                    </Stack>

                    <Paper
                        variant="outlined"
                        sx={{ px: 2.5, py: 1.25, bgcolor: 'primary.light', borderColor: 'primary.main' }}
                    >
                        <Typography variant="caption" color="primary.800" fontWeight={700}>
                            TOTAL DE CITAS
                        </Typography>
                        <Typography variant="h3" color="primary.800" fontWeight={800}>
                            {cargando ? '…' : (reporteActual?.total ?? 0)}
                        </Typography>
                    </Paper>
                </Stack>
            </Paper>

            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                    <TextField
                        select
                        size="small"
                        label="Terapeuta"
                        value={terapeutaElegido ? idTerapeuta : ''}
                        onChange={(e) => setIdTerapeuta(e.target.value)}
                        sx={{ minWidth: 220 }}
                    >
                        <MenuItem value="">Todos los terapeutas</MenuItem>
                        {filas.map((t) => (
                            <MenuItem key={t.idTerapeuta} value={String(t.idTerapeuta)}>
                                {nombreCompleto(t)}{!t.activo && ' (BAJA)'}
                            </MenuItem>
                        ))}
                    </TextField>
                    <Typography variant="h4">
                        Citas atendidas <strong>{cargando || !reporteActual ? '—' : atendidas}</strong>
                    </Typography>
                </Stack>
            </Paper>

            {reporteActual && reporteActual.total === 0 && (
                <Alert severity="info" sx={{ mb: 2 }}>
                    No hay citas en el periodo seleccionado.
                </Alert>
            )}

            {reporteActual && reporteActual.total > 0 && (
                <Stack direction={{ xs: 'column', lg: 'row' }} spacing={3} sx={{ mb: 3 }}>
                    <Paper variant="outlined" sx={{ p: 2.5, flex: 1 }}>
                        <Typography variant="h4" sx={{ mb: 2 }}>
                            Citas por terapeuta
                        </Typography>
                        <GraficaTotales filas={filas} maximo={maximo} />
                    </Paper>
                    <Paper variant="outlined" sx={{ p: 2.5, flex: 1 }}>
                        <Typography variant="h4" sx={{ mb: 2 }}>
                            Citas por terapeuta y estado
                        </Typography>
                        <GraficaPorEstado filas={filas} maximo={maximo} />
                    </Paper>
                </Stack>
            )}

            <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>
                                <strong>Terapeuta</strong>
                            </TableCell>
                            {ESTADOS.map((e) => (
                                <TableCell key={e.clave} align="right">
                                    <strong>{e.clave}</strong>
                                </TableCell>
                            ))}
                            <TableCell align="right">
                                <strong>Total</strong>
                            </TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {filas.map((t) => (
                            <TableRow key={t.idTerapeuta}>
                                <TableCell>
                                    {nombreCompleto(t)}
                                    {!t.activo && ' (BAJA)'}
                                </TableCell>
                                {ESTADOS.map((e) => (
                                    <TableCell key={e.clave} align="right">
                                        {t.porEstado[e.clave]}
                                    </TableCell>
                                ))}
                                <TableCell align="right">
                                    <strong>{t.total}</strong>
                                </TableCell>
                            </TableRow>
                        ))}
                        {reporteActual && (
                            <TableRow sx={{ bgcolor: 'grey.50' }}>
                                <TableCell>
                                    <strong>Total</strong>
                                </TableCell>
                                {ESTADOS.map((e) => (
                                    <TableCell key={e.clave} align="right">
                                        <strong>{reporteActual.porEstado[e.clave]}</strong>
                                    </TableCell>
                                ))}
                                <TableCell align="right">
                                    <strong>{reporteActual.total}</strong>
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
        </Box>
    );
}
