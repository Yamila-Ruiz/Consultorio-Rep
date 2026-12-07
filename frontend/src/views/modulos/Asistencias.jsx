/**
 * @file Asistencias.jsx
 * @description Módulo ASISTENCIAS (Administrador, Recepcionista y Terapeuta) en pantallas sucesivas:
 *
 *  1. TERAPEUTA  → se elige el terapeuta (el Terapeuta en sesión entra directo a sus pacientes).
 *  2. PACIENTES  → pacientes ASIGNADOS a ese terapeuta (`paciente.idTerapeuta`), como botones.
 *  3. RESUMEN    → primera sesión, última asistencia, total de asistencias e inasistencias del paciente.
 *  4. REGISTRO   → hoja tipo Excel: nombre del paciente en la primera columna y una columna por cada sesión
 *                  a la que asistió, en orden de fecha. Se puede acotar a un periodo y muestra el conteo.
 *
 * Una ASISTENCIA es una cita en estado ATENDIDA (registrada desde Inicio: CONFIRMADA → ATENDIDA);
 * la fecha de la sesión es la fecha del horario de la cita.
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Alert,
    Avatar,
    Box,
    Breadcrumbs,
    Button,
    ButtonBase,
    Chip,
    Fade,
    Grid,
    Link,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography
} from '@mui/material';
import { IconArrowLeft, IconCalendarCheck, IconChevronRight, IconListDetails, IconUsers } from '@tabler/icons-react';
import PageCard from '../../components/PageCard.jsx';
import { API_URL, getStoredUser } from '../../utils/session.js';
import { colorTerapeuta } from '../../utils/colores.js';
import { errorPeriodo, fechaLocalISO, nombreCompleto, sumarDiasISO } from '../../utils/formato.js';

/** `YYYY-MM-DD` → `DD/MM/YYYY`. */
const fechaCorta = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');

/** Iniciales para el avatar (nombre y apellido paterno). */
const iniciales = (p) => `${p?.nombre?.[0] || ''}${p?.aPaterno?.[0] || ''}`.toUpperCase();

/** Fechas (`YYYY-MM-DD`, ascendentes) de las citas ATENDIDAS de un paciente. */
const fechasAsistencia = (paciente) =>
    (paciente.cita || [])
        .filter((c) => c.estado === 'ATENDIDA')
        .map((c) => String(c.slotdisponibilidad?.fecha || '').slice(0, 10))
        .filter(Boolean)
        .sort();

/** Atajos de periodo para la hoja de registro. `null` = todo el historial. */
const PERIODOS = [
    { clave: 'TODO', etiqueta: 'Todo el historial', rango: () => ({ desde: '', hasta: '' }) },
    {
        clave: 'MES',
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
        clave: 'MES_ANTERIOR',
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
        clave: 'ANIO',
        etiqueta: 'Este año',
        rango: () => {
            const a = new Date().getFullYear();
            return { desde: `${a}-01-01`, hasta: `${a}-12-31` };
        }
    }
];

/**
 * Hoja de registro tipo Excel: una fila por paciente, nombre en la primera columna, conteo de asistencias
 * en el periodo y después una columna por sesión ("1", "2", "3"…) con la fecha en que asistió.
 * @param {{ pacientes: Array<object>, periodo: { desde: string, hasta: string } }} props
 */
function HojaAsistencias({ pacientes, periodo }) {
    const filas = pacientes.map((p) => ({
        paciente: p,
        // Con un periodo inválido ("Hasta" no posterior a "Desde") no se cuenta ninguna asistencia
        fechas: errorPeriodo(periodo.desde, periodo.hasta)
            ? []
            : fechasAsistencia(p).filter((f) => (!periodo.desde || f >= periodo.desde) && (!periodo.hasta || f <= periodo.hasta))
    }));
    const columnas = Math.max(0, ...filas.map((f) => f.fechas.length));
    const total = filas.reduce((s, f) => s + f.fechas.length, 0);

    // Las dos primeras columnas quedan fijas al desplazarse horizontalmente, como en una hoja de cálculo
    const fija = (left, ancho) => ({ position: 'sticky', left, zIndex: 1, bgcolor: 'background.paper', minWidth: ancho, maxWidth: ancho });

    return (
        <Box>
            <Paper
                variant="outlined"
                sx={{ px: 2.5, py: 1.25, mb: 2, display: 'inline-block', bgcolor: 'primary.light', borderColor: 'primary.main' }}
            >
                <Typography variant="caption" color="primary.800" sx={{ fontWeight: 700, display: 'block' }}>
                    ASISTENCIAS EN EL PERIODO
                </Typography>
                <Typography variant="h3" color="primary.800" sx={{ fontWeight: 800 }}>
                    {total}
                </Typography>
            </Paper>
            <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
                <Table size="small" sx={{ '& td, & th': { borderRight: 1, borderColor: 'divider', whiteSpace: 'nowrap' } }}>
                    <TableHead>
                        <TableRow sx={{ bgcolor: 'grey.50' }}>
                            <TableCell sx={{ ...fija(0, 240), bgcolor: 'grey.50' }}>
                                <strong>Paciente</strong>
                            </TableCell>
                            <TableCell align="center" sx={{ ...fija(240, 110), bgcolor: 'grey.50' }}>
                                <strong>Asistencias</strong>
                            </TableCell>
                            {Array.from({ length: columnas }, (_, i) => (
                                <TableCell key={i} align="center" sx={{ minWidth: 100 }}>
                                    <strong>{i + 1}</strong>
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {filas.map(({ paciente, fechas }) => (
                            <TableRow key={paciente.idPaciente} hover>
                                <TableCell sx={fija(0, 240)}>
                                    {nombreCompleto(paciente)}
                                    {!paciente.estado && ' (BAJA)'}
                                </TableCell>
                                <TableCell align="center" sx={fija(240, 110)}>
                                    <strong>{fechas.length}</strong>
                                </TableCell>
                                {Array.from({ length: columnas }, (_, i) => (
                                    <TableCell key={i} align="center">
                                        {fechas[i] ? fechaCorta(fechas[i]) : ''}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                        {filas.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={2} align="center">
                                    No hay pacientes.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
            {total === 0 && filas.length > 0 && (
                <Alert severity="info" sx={{ mt: 2 }}>
                    No hay asistencias registradas en el periodo seleccionado.
                </Alert>
            )}
        </Box>
    );
}

/** Dato del resumen del paciente. */
const Dato = ({ titulo, valor }) => (
    <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block' }}>
            {titulo}
        </Typography>
        <Typography variant="h3" sx={{ mt: 0.5 }}>
            {valor}
        </Typography>
    </Paper>
);

/**
 * Vista principal del módulo Asistencias.
 */
export default function Asistencias() {
    const navigate = useNavigate();
    const usuario = getStoredUser();
    const esTerapeuta = String(usuario?.rol || '').toUpperCase() === 'TERAPEUTA';
    const idTerapeutaSesion = Number(usuario?.perfil?.idTerapeuta) || null;

    const [terapeutas, setTerapeutas] = useState([]);
    const [pacientes, setPacientes] = useState([]);
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(true);

    // Navegación entre pantallas
    const [idTerapeuta, setIdTerapeuta] = useState(esTerapeuta ? idTerapeutaSesion : null);
    const [idPaciente, setIdPaciente] = useState(null);
    /** 'TERAPEUTA' | 'PACIENTES' | 'RESUMEN' | 'REGISTRO' | 'REGISTRO_TERAPEUTA' */
    const [pantalla, setPantalla] = useState(esTerapeuta ? 'PACIENTES' : 'TERAPEUTA');
    const [periodo, setPeriodo] = useState(PERIODOS[0].rango());

    useEffect(() => {
        Promise.all([fetch(`${API_URL}/terapeutas`).then((r) => r.json()), fetch(`${API_URL}/pacientes`).then((r) => r.json())])
            .then(([ter, pac]) => {
                setTerapeutas(Array.isArray(ter) ? ter : []);
                setPacientes(Array.isArray(pac) ? pac : []);
            })
            .catch(() => setError('No se pudo cargar la información de asistencias.'))
            .finally(() => setCargando(false));
    }, []);

    /** Pacientes asignados a cada terapeuta: activos primero, luego dados de baja; por nombre. */
    const pacientesPorTerapeuta = useMemo(() => {
        const mapa = new Map();
        [...pacientes]
            .sort((a, b) => Number(b.estado) - Number(a.estado) || nombreCompleto(a).localeCompare(nombreCompleto(b)))
            .forEach((p) => {
                if (!mapa.has(p.idTerapeuta)) mapa.set(p.idTerapeuta, []);
                mapa.get(p.idTerapeuta).push(p);
            });
        return mapa;
    }, [pacientes]);

    const terapeuta = terapeutas.find((t) => t.idTerapeuta === idTerapeuta) || null;
    const susPacientes = pacientesPorTerapeuta.get(idTerapeuta) || [];
    const paciente = susPacientes.find((p) => p.idPaciente === idPaciente) || null;
    const colorTer = idTerapeuta ? colorTerapeuta(idTerapeuta) : null;

    const irA = (destino) => {
        if (destino === 'TERAPEUTA') {
            setIdTerapeuta(null);
            setIdPaciente(null);
        }
        if (destino === 'PACIENTES') setIdPaciente(null);
        setPantalla(destino);
    };

    /** Migas de navegación: cada paso anterior es clicable. */
    const migas = [];
    if (!esTerapeuta) migas.push({ clave: 'TERAPEUTA', texto: 'Terapeutas' });
    if (terapeuta) migas.push({ clave: 'PACIENTES', texto: nombreCompleto(terapeuta) });
    if (pantalla === 'REGISTRO_TERAPEUTA') migas.push({ clave: 'REGISTRO_TERAPEUTA', texto: 'Registro de asistencias' });
    if (paciente) migas.push({ clave: 'RESUMEN', texto: nombreCompleto(paciente) });
    if (pantalla === 'REGISTRO') migas.push({ clave: 'REGISTRO', texto: 'Registro de asistencias' });

    /** Encabezado con el terapeuta (en su color asignado). */
    const encabezadoTerapeuta = terapeuta && (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2.5 }}>
            <Avatar sx={{ bgcolor: colorTer.fondo, color: colorTer.borde, border: 2, borderColor: colorTer.borde, fontWeight: 700 }}>
                {iniciales(terapeuta)}
            </Avatar>
            <Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    Terapeuta
                </Typography>
                <Typography variant="h4">{nombreCompleto(terapeuta)}</Typography>
            </Box>
        </Stack>
    );

    /** Selector de periodo + atajos (pantallas de registro). */
    const selectorPeriodo = (
        <Paper variant="outlined" sx={{ p: 2, mb: 2.5 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} useFlexGap sx={{ alignItems: { md: 'center' }, flexWrap: 'wrap' }}>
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
                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                    {PERIODOS.map((op) => {
                        const r = op.rango();
                        const activo = r.desde === periodo.desde && r.hasta === periodo.hasta;
                        return (
                            <Button
                                key={op.clave}
                                size="small"
                                variant={activo ? 'contained' : 'outlined'}
                                onClick={() => setPeriodo(r)}
                                sx={{ whiteSpace: 'nowrap' }}
                            >
                                {op.etiqueta}
                            </Button>
                        );
                    })}
                </Stack>
            </Stack>
        </Paper>
    );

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
            {esTerapeuta && !idTerapeutaSesion && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                    Tu usuario no está ligado a un terapeuta. Cierra sesión y vuelve a entrar.
                </Alert>
            )}

            {migas.length > 1 && (
                <Breadcrumbs separator={<IconChevronRight size={14} />} sx={{ mb: 2.5 }}>
                    {migas.map((m, i) =>
                        i === migas.length - 1 ? (
                            <Typography key={m.clave} variant="body2" color="text.primary" sx={{ fontWeight: 600 }}>
                                {m.texto}
                            </Typography>
                        ) : (
                            <Link key={m.clave} component="button" variant="body2" underline="hover" onClick={() => irA(m.clave)}>
                                {m.texto}
                            </Link>
                        )
                    )}
                </Breadcrumbs>
            )}

            {/* 1. Selección de terapeuta */}
            {pantalla === 'TERAPEUTA' && (
                <Fade in timeout={350}>
                    <Box>
                        <Typography variant="h4" sx={{ mb: 2 }}>
                            Selecciona el terapeuta
                        </Typography>
                        <Grid container spacing={2}>
                            {[...terapeutas]
                                .sort((a, b) => Number(b.activo) - Number(a.activo) || nombreCompleto(a).localeCompare(nombreCompleto(b)))
                                .map((t) => {
                                    const c = colorTerapeuta(t.idTerapeuta);
                                    const lista = pacientesPorTerapeuta.get(t.idTerapeuta) || [];
                                    const activos = lista.filter((p) => p.estado).length;
                                    return (
                                        <Grid key={t.idTerapeuta} size={{ xs: 12, sm: 6, lg: 4 }}>
                                            <ButtonBase
                                                onClick={() => {
                                                    setIdTerapeuta(t.idTerapeuta);
                                                    setPantalla('PACIENTES');
                                                }}
                                                sx={{
                                                    width: '100%',
                                                    textAlign: 'left',
                                                    justifyContent: 'flex-start',
                                                    p: 2,
                                                    borderRadius: 2,
                                                    border: 1,
                                                    borderColor: 'divider',
                                                    borderLeft: 6,
                                                    borderLeftColor: c.borde,
                                                    bgcolor: 'background.paper',
                                                    opacity: t.activo ? 1 : 0.6,
                                                    transition: 'box-shadow .2s, background-color .2s',
                                                    '&:hover': { bgcolor: c.fondo, boxShadow: 2 }
                                                }}
                                            >
                                                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                                                    <Avatar
                                                        sx={{
                                                            bgcolor: c.fondo,
                                                            color: c.borde,
                                                            border: 2,
                                                            borderColor: c.borde,
                                                            fontWeight: 700
                                                        }}
                                                    >
                                                        {iniciales(t)}
                                                    </Avatar>
                                                    <Box>
                                                        <Typography variant="h5" sx={{ fontWeight: 600 }}>
                                                            {nombreCompleto(t)}
                                                            {!t.activo && ' (BAJA)'}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            {`${(t.especialidad || '').toUpperCase()} · ${activos} PACIENTE(S) ACTIVO(S)`}
                                                        </Typography>
                                                    </Box>
                                                </Stack>
                                            </ButtonBase>
                                        </Grid>
                                    );
                                })}
                        </Grid>
                        {!cargando && terapeutas.length === 0 && <Alert severity="info">No hay terapeutas registrados.</Alert>}
                    </Box>
                </Fade>
            )}

            {/* 2. Pacientes asignados al terapeuta */}
            {pantalla === 'PACIENTES' && (
                <Fade in timeout={350}>
                    <Box>
                        {encabezadoTerapeuta}
                        <Stack
                            direction={{ xs: 'column', sm: 'row' }}

                            spacing={1}
                            sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', mb: 2 }}
                        >
                            <Typography variant="h4">{`Pacientes asignados (${susPacientes.length})`}</Typography>
                            {susPacientes.length > 0 && (
                                <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<IconListDetails size={16} />}
                                    onClick={() => setPantalla('REGISTRO_TERAPEUTA')}
                                >
                                    Registro de todos sus pacientes
                                </Button>
                            )}
                        </Stack>
                        {/* Botones de paciente en tono neutro: nunca usan el color asignado al terapeuta */}
                        <Grid container spacing={1.5}>
                            {susPacientes.map((p) => {
                                const total = fechasAsistencia(p).length;
                                return (
                                    <Grid key={p.idPaciente} size={{ xs: 12, sm: 6, md: 4 }}>
                                        <ButtonBase
                                            onClick={() => {
                                                setIdPaciente(p.idPaciente);
                                                setPantalla('RESUMEN');
                                            }}
                                            sx={{
                                                width: '100%',
                                                justifyContent: 'space-between',
                                                p: 1.5,
                                                borderRadius: 2,
                                                border: 1,
                                                borderColor: 'divider',
                                                bgcolor: 'grey.50',
                                                opacity: p.estado ? 1 : 0.6,
                                                transition: 'box-shadow .2s, border-color .2s',
                                                '&:hover': { borderColor: 'text.secondary', boxShadow: 1, bgcolor: 'background.paper' }
                                            }}
                                        >
                                            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                                                <Avatar
                                                    sx={{ width: 32, height: 32, fontSize: 13, bgcolor: 'grey.300', color: 'text.primary' }}
                                                >
                                                    {iniciales(p)}
                                                </Avatar>
                                                <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>
                                                    {nombreCompleto(p)}
                                                    {!p.estado && ' (BAJA)'}
                                                </Typography>
                                            </Stack>
                                            <Chip size="small" variant="outlined" label={total} title="Asistencias" />
                                        </ButtonBase>
                                    </Grid>
                                );
                            })}
                        </Grid>
                        {!cargando && susPacientes.length === 0 && (
                            <Alert severity="info">Este terapeuta no tiene pacientes asignados.</Alert>
                        )}
                    </Box>
                </Fade>
            )}

            {/* 3. Resumen general del paciente */}
            {pantalla === 'RESUMEN' && Boolean(paciente) && (
                <Fade in timeout={350}>
                    <Box>
                        {paciente &&
                            (() => {
                                const fechas = fechasAsistencia(paciente);
                                const inasistencias = (paciente.cita || []).filter((c) => c.estado === 'INASISTENCIA').length;
                                return (
                                    <>
                                        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2.5 }}>
                                            <Avatar sx={{ bgcolor: 'grey.300', color: 'text.primary', fontWeight: 700 }}>
                                                {iniciales(paciente)}
                                            </Avatar>
                                            <Box>
                                                <Typography variant="h3">
                                                    {nombreCompleto(paciente)}
                                                    {!paciente.estado && ' (BAJA)'}
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {`Terapeuta asignado: ${nombreCompleto(terapeuta)}`}
                                                </Typography>
                                            </Box>
                                        </Stack>
                                        <Grid container spacing={2} sx={{ mb: 3 }}>
                                            <Grid size={{ xs: 6, md: 3 }}>
                                                <Dato titulo="Primera sesión" valor={fechaCorta(fechas[0])} />
                                            </Grid>
                                            <Grid size={{ xs: 6, md: 3 }}>
                                                <Dato titulo="Última asistencia" valor={fechaCorta(fechas[fechas.length - 1])} />
                                            </Grid>
                                            <Grid size={{ xs: 6, md: 3 }}>
                                                <Dato titulo="Asistencias" valor={fechas.length} />
                                            </Grid>
                                            <Grid size={{ xs: 6, md: 3 }}>
                                                <Dato titulo="Inasistencias" valor={inasistencias} />
                                            </Grid>
                                        </Grid>
                                        <Button
                                            variant="contained"
                                            startIcon={<IconCalendarCheck size={18} />}
                                            onClick={() => setPantalla('REGISTRO')}
                                        >
                                            Mostrar asistencias
                                        </Button>
                                    </>
                                );
                            })()}
                    </Box>
                </Fade>
            )}

            {/* 4. Registro de asistencias (un paciente o todos los del terapeuta) */}
            {(pantalla === 'REGISTRO' || pantalla === 'REGISTRO_TERAPEUTA') && (
                <Fade in timeout={350}>
                    <Box>
                        {encabezadoTerapeuta}
                        {selectorPeriodo}
                        <HojaAsistencias pacientes={pantalla === 'REGISTRO' && paciente ? [paciente] : susPacientes} periodo={periodo} />
                    </Box>
                </Fade>
            )}
        </PageCard>
    );
}
