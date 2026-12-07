/**
 * @file ReporteCitas.jsx
 * @description Pestaña "Citas" del módulo Reportes (Administrador): conteo de citas por terapeuta en un periodo,
 * con una gráfica y una tabla de pacientes.
 *
 *  0. Tarjetas: terapeuta con MÁS PACIENTES activos asignados, terapeuta con MÁS CITAS y % de ASISTENCIA del periodo.
 *  1. Barras horizontales: citas de cada terapeuta como porcentaje del TOTAL del periodo (riel = 100 %).
 *  2. Tabla de PACIENTES activos con sus citas ATENDIDAS e INASISTENCIAS del periodo. Al hacer clic en un terapeuta
 *     de la gráfica (o en el selector "Terapeuta") la tabla se filtra a los pacientes cuyo `idTerapeuta`
 *     (terapeuta asignado) es el seleccionado, y se muestra cuántas citas ATENDIDAS tuvo ese terapeuta.
 *
 * El periodo se toma por la FECHA DEL HORARIO de la cita (no por la fecha en que se agendó).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    Grid,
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
    Typography,
    alpha
} from '@mui/material';
import { IconCalendarStats, IconUsers, IconUserStar } from '@tabler/icons-react';
import { API_URL } from '../../utils/session.js';
import { errorPeriodo, fechaLocalISO, nombreCompleto, sumarDiasISO } from '../../utils/formato.js';

/** 🎨 Color de las barras de la gráfica "Citas por terapeuta". Cambia aquí el tono si lo necesitas. */
const COLOR_TOTAL = '#257de0';

/** Atajos de periodo: cada uno devuelve `{ desde, hasta }` en `YYYY-MM-DD`. */
export const ATAJOS = [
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

/** Tarjeta de indicador destacado (terapeuta con más pacientes, con más citas, % de asistencia). */
function Tarjeta({ icono, titulo, valor, detalle, color = 'primary' }) {
    return (
        <Paper
            variant="outlined"
            sx={{ p: 2, height: '100%', borderColor: `${color}.main`, bgcolor: (theme) => alpha(theme.palette[color].main, 0.08) }}
        >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
                {icono}
                <Typography variant="caption" fontWeight={700} sx={{ textTransform: 'uppercase' }}>
                    {titulo}
                </Typography>
            </Stack>
            <Typography variant="h4" fontWeight={800} sx={{ textTransform: 'uppercase', lineHeight: 1.25 }}>
                {valor}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, textTransform: 'uppercase' }}>
                {detalle}
            </Typography>
        </Paper>
    );
}

/** Porcentaje entero de `parte` sobre `total` (0 si no hay total). */
const porcentaje = (parte, total) => (total ? Math.round((parte / total) * 100) : 0);

/**
 * Gráfica 1: citas por terapeuta como PARTE DEL TOTAL del periodo.
 * Cada barra va sobre un riel gris que representa el 100 % de las citas; su largo es el porcentaje que aportó
 * ese terapeuta, y se rotula con "N citas · X %". Así se aprecia de un vistazo quién concentra más citas.
 * Cada fila es seleccionable: al hacer clic filtra la tabla de pacientes por ese terapeuta (otro clic quita el filtro).
 * @param {{ filas: Array<{ idTerapeuta: number, total: number }>, totalGeneral: number,
 *           seleccionado: number|null, onSeleccionar: (id: number|null) => void }} props
 */
function GraficaTotales({ filas, totalGeneral, seleccionado, onSeleccionar }) {
    return (
        <Stack spacing={0.5}>
            {filas.map((t) => (
                <Stack
                    key={t.idTerapeuta}
                    direction="row"

                    spacing={1.5}
                    role="button"
                    tabIndex={0}
                    aria-pressed={seleccionado === t.idTerapeuta}
                    onClick={() => onSeleccionar(seleccionado === t.idTerapeuta ? null : t.idTerapeuta)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSeleccionar(seleccionado === t.idTerapeuta ? null : t.idTerapeuta);
                        }
                    }}
                    sx={{
                        alignItems: 'center',
                        px: 1,
                        borderRadius: 1,
                        cursor: 'pointer',
                        bgcolor: seleccionado === t.idTerapeuta ? 'primary.light' : 'transparent',
                        // Si hay un terapeuta elegido, los demás se atenúan (el color de la barra no cambia)
                        opacity: seleccionado && seleccionado !== t.idTerapeuta ? 0.45 : 1,
                        '&:hover': { bgcolor: 'grey.100' }
                    }}
                >
                    <Typography variant="body2" sx={{ width: 200, flexShrink: 0 }} noWrap title={nombreCompleto(t)}>
                        {nombreCompleto(t)}
                    </Typography>
                    <Tooltip
                        title={
                            <TextoTooltip
                                titulo={nombreCompleto(t)}
                                filas={[
                                    ['Citas', t.total],
                                    ['Del total', `${porcentaje(t.total, totalGeneral)} % de ${totalGeneral}`],
                                    ['Clic', seleccionado === t.idTerapeuta ? 'quitar filtro' : 'ver sus pacientes']
                                ]}
                            />
                        }
                        placement="top"
                        arrow
                    >
                        {/* Zona de hover más grande que la barra */}
                        <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', py: 0.75 }}>
                            {/* Riel = 100 % de las citas del periodo; la barra es la parte de este terapeuta */}
                            <Box sx={{ flex: 1, height: 16, bgcolor: 'grey.100', borderRadius: '0 4px 4px 0' }}>
                                <Box
                                    sx={{
                                        height: '100%',
                                        width: `${porcentaje(t.total, totalGeneral)}%`,
                                        minWidth: t.total ? 4 : 0,
                                        bgcolor: COLOR_TOTAL,
                                        borderRadius: '0 4px 4px 0'
                                    }}
                                />
                            </Box>
                            <Typography variant="body2" sx={{ ml: 1.5, width: 120, flexShrink: 0, whiteSpace: 'nowrap' }}>
                                <strong>{t.total}</strong> {t.total === 1 ? 'cita' : 'citas'} ·{' '}
                                <strong>{porcentaje(t.total, totalGeneral)} %</strong>
                            </Typography>
                        </Box>
                    </Tooltip>
                </Stack>
            ))}
        </Stack>
    );
}

/**
 * Pestaña de reporte de citas por terapeuta y periodo.
 */
export default function ReporteCitas() {
    const [periodo, setPeriodo] = useState(() => ATAJOS[0].rango());
    const [reporte, setReporte] = useState(null);
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(false);
    /** Terapeuta elegido en la gráfica "Citas por terapeuta" (`null` = todos los pacientes). */
    const [idTerapeutaSel, setIdTerapeutaSel] = useState(null);

    /** Consulta `GET /reportes/citas` para el periodo seleccionado. */
    // `signal` cancela la petición anterior si el periodo cambia antes de que responda.
    const cargar = useCallback(async ({ desde, hasta }, signal) => {
        setError('');
        if (!desde || !hasta || errorPeriodo(desde, hasta)) {
            setCargando(false);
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

    /** Solo se usa el reporte si corresponde al periodo visible (evita mostrar datos de un periodo anterior). */
    const reporteActual = reporte?.desde === periodo.desde && reporte?.hasta === periodo.hasta ? reporte : null;
    const filas = reporteActual?.terapeutas ?? [];
    const totalGeneral = reporteActual?.total ?? 0;
    const terapeutaSel = filas.find((t) => t.idTerapeuta === idTerapeutaSel) || null;
    /** Citas ATENDIDAS del terapeuta seleccionado, o de todos si no hay selección. */
    const atendidas = (terapeutaSel ?? reporteActual)?.porEstado.ATENDIDA ?? 0;

    /** Nombre del terapeuta asignado, por id (para la tabla sin filtro). */
    const nombrePorTerapeuta = useMemo(() => new Map(filas.map((t) => [t.idTerapeuta, nombreCompleto(t)])), [filas]);

    /**
     * Indicadores destacados del periodo (en empate se listan todos los terapeutas empatados):
     *  - Más pacientes: pacientes ACTIVOS asignados (`paciente.idTerapeuta`).
     *  - Más citas: total de citas del periodo (mismo conteo que la gráfica).
     *  - Asistencia general: ATENDIDAS / (ATENDIDAS + INASISTENCIAS) del periodo.
     */
    const destacados = useMemo(() => {
        if (!reporteActual) return null;
        const asignados = new Map();
        reporteActual.pacientes.forEach((p) => asignados.set(p.idTerapeuta, (asignados.get(p.idTerapeuta) || 0) + 1));
        const maximos = (valorDe) => {
            const valor = Math.max(0, ...filas.map(valorDe));
            return {
                valor,
                nombres: valor
                    ? filas
                          .filter((t) => valorDe(t) === valor)
                          .map(nombreCompleto)
                          .join(' · ')
                    : ''
            };
        };
        const { ATENDIDA = 0, INASISTENCIA = 0 } = reporteActual.porEstado;
        return {
            masPacientes: maximos((t) => asignados.get(t.idTerapeuta) || 0),
            masCitas: maximos((t) => t.total),
            atendidas: ATENDIDA,
            inasistencias: INASISTENCIA,
            asistencia: ATENDIDA + INASISTENCIA ? porcentaje(ATENDIDA, ATENDIDA + INASISTENCIA) : null
        };
    }, [reporteActual, filas]);

    /** Pacientes activos, filtrados por el terapeuta asignado si hay uno seleccionado en la gráfica. */
    const pacientes = useMemo(() => {
        const lista = reporteActual?.pacientes ?? [];
        return idTerapeutaSel ? lista.filter((p) => p.idTerapeuta === idTerapeutaSel) : lista;
    }, [reporteActual, idTerapeutaSel]);

    return (
        <Box>
            {/* Filtros en una sola fila sobre las gráficas */}
            <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                <Stack
                    direction={{ xs: 'column', md: 'row' }}
                    spacing={2}
                    sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}
                >
                    <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        useFlexGap
                        spacing={2}
                        sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}
                    >
                        <TextField
                            size="small"
                            type="date"
                            label="Desde"
                            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: sumarDiasISO(periodo.hasta, -1) || undefined } }}
                            value={periodo.desde}
                            onChange={(e) => setPeriodo((p) => ({ ...p, desde: e.target.value }))}
                        />
                        <TextField
                            size="small"
                            type="date"
                            label="Hasta"
                            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: sumarDiasISO(periodo.desde, 1) || undefined } }}
                            value={periodo.hasta}
                            onChange={(e) => setPeriodo((p) => ({ ...p, hasta: e.target.value }))}
                            error={Boolean(errorPeriodo(periodo.desde, periodo.hasta))}
                            helperText={errorPeriodo(periodo.desde, periodo.hasta)}
                        />
                        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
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
                        sx={{ px: 2.5, py: 1.25, bgcolor: 'primary.light', borderColor: 'primary.main', flexShrink: 0 }}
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

            {/* Indicadores destacados del periodo */}
            {destacados && (
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid size={{ xs: 12, md: 4 }}>
                        <Tarjeta
                            icono={<IconUserStar size={20} />}
                            titulo="Terapeuta con más pacientes"
                            valor={destacados.masPacientes.nombres || 'SIN PACIENTES'}
                            detalle={`${destacados.masPacientes.valor} ${destacados.masPacientes.valor === 1 ? 'paciente activo asignado' : 'pacientes activos asignados'}`}
                        />
                    </Grid>
                    <Grid size={{ xs: 12, md: 4 }}>
                        <Tarjeta
                            icono={<IconCalendarStats size={20} />}
                            titulo="Terapeuta con más citas"
                            color="warning"
                            valor={destacados.masCitas.nombres || 'SIN CITAS'}
                            detalle={`${destacados.masCitas.valor} ${destacados.masCitas.valor === 1 ? 'cita' : 'citas'} · ${porcentaje(destacados.masCitas.valor, totalGeneral)} % del total`}
                        />
                    </Grid>
                    <Grid size={{ xs: 12, md: 4 }}>
                        <Tarjeta
                            icono={<IconUsers size={20} />}
                            titulo="Porcentaje de asistencia"
                            color="success"
                            valor={destacados.asistencia === null ? '—' : `${destacados.asistencia} %`}
                            detalle={`${destacados.atendidas} atendidas · ${destacados.inasistencias} inasistencias`}
                        />
                    </Grid>
                </Grid>
            )}

            {/* Selector de terapeuta: mismo filtro que el clic en la gráfica */}
            <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={2}
                    sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
                >
                    <TextField
                        select
                        size="small"
                        label="Terapeuta"
                        value={terapeutaSel ? String(idTerapeutaSel) : ''}
                        onChange={(e) => setIdTerapeutaSel(e.target.value ? Number(e.target.value) : null)}
                        sx={{ minWidth: 220 }}
                    >
                        <MenuItem value="">Todos los terapeutas</MenuItem>
                        {filas.map((t) => (
                            <MenuItem key={t.idTerapeuta} value={String(t.idTerapeuta)}>
                                {nombreCompleto(t)}
                                {!t.activo && ' (BAJA)'}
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
                <Paper variant="outlined" sx={{ p: 2.5, mb: 3 }}>
                    <Typography variant="h4" sx={{ mb: 2 }}>
                        Citas por terapeuta
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 0.5 }}>
                        Total del periodo: <strong>{totalGeneral}</strong> {totalGeneral === 1 ? 'cita' : 'citas'}.
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                        Selecciona el terapeuta para ver las citas registradas.
                    </Typography>
                    <GraficaTotales
                        filas={filas}
                        totalGeneral={totalGeneral}
                        seleccionado={idTerapeutaSel}
                        onSeleccionar={setIdTerapeutaSel}
                    />
                </Paper>
            )}

            {/* Tabla de pacientes: conteo de ASISTENCIAS (citas ATENDIDAS) e INASISTENCIAS del periodo */}
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1.5 }}>
                <Typography variant="h4">
                    {terapeutaSel ? `Pacientes de ${nombreCompleto(terapeutaSel)}` : 'Pacientes activos'}
                    {` (${pacientes.length})`}
                </Typography>
                {terapeutaSel && (
                    <Chip
                        size="small"
                        label="Quitar filtro"
                        onDelete={() => setIdTerapeutaSel(null)}
                        onClick={() => setIdTerapeutaSel(null)}
                    />
                )}
            </Stack>
            <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>
                                <strong>Paciente</strong>
                            </TableCell>
                            {!terapeutaSel && (
                                <TableCell>
                                    <strong>Terapeuta asignado</strong>
                                </TableCell>
                            )}
                            <TableCell align="right">
                                <strong>Citas atendidas</strong>
                            </TableCell>
                            <TableCell align="right">
                                <strong>Inasistencias</strong>
                            </TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {pacientes.map((p) => (
                            <TableRow key={p.idPaciente}>
                                <TableCell>{nombreCompleto(p)}</TableCell>
                                {!terapeutaSel && <TableCell>{nombrePorTerapeuta.get(p.idTerapeuta) || '—'}</TableCell>}
                                <TableCell align="right">{p.atendidas}</TableCell>
                                <TableCell align="right">{p.inasistencias}</TableCell>
                            </TableRow>
                        ))}
                        {reporteActual && pacientes.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={terapeutaSel ? 3 : 4} align="center">
                                    {terapeutaSel ? 'Este terapeuta no tiene pacientes activos asignados.' : 'No hay pacientes activos.'}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
        </Box>
    );
}
