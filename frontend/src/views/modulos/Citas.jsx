import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, ButtonBase, Chip, IconButton, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { IconCalendarPlus, IconCheck, IconChevronLeft, IconChevronRight, IconX } from '@tabler/icons-react';
import PageCard from '../../components/PageCard.jsx';
import AgendarCitaDialog from '../../components/AgendarCitaDialog.jsx';
import { API_URL } from '../../utils/session.js';
import { diaSemanaDDdeMes, fechaLocalISO, horaDeSlot, nombreCompleto } from '../../utils/formato.js';
import { colorTerapeuta } from '../../utils/colores.js';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const COLORES_ESTADO = { AGENDADA: 'info', CONFIRMADA: 'primary', ATENDIDA: 'success', CANCELADA: 'error', INASISTENCIA: 'warning', REAGENDADA: 'secondary' };
const FILTROS_HISTORIAL = { estado: 'TODOS', paciente: '', terapeuta: 'TODOS', desde: '', hasta: '' };
const textoBusqueda = (texto) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-MX').trim();
const FORMATO_CAMBIO_ESTADO = new Intl.DateTimeFormat('es-MX', {
    timeZone: 'America/Mexico_City',
    dateStyle: 'short',
    timeStyle: 'short',
    hourCycle: 'h23'
});
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/**
 * Módulo CITAS (Recepción): calendario mensual de citas actuales y próximas.
 *
 * - Cada cita se pinta con el color de su terapeuta (misma paleta que la agenda del Inicio).
 * - Muestra las citas de TODOS los terapeutas en cualquier estado excepto CANCELADA
 *   (las ATENDIDA / INASISTENCIA se ven atenuadas como historial).
 * - Acciones: ✓ confirmar (AGENDADA → CONFIRMADA) y ✕ cancelar (AGENDADA / CONFIRMADA; libera el horario).
 *   Ambas piden confirmación y muestran el mensaje de resultado.
 * - "Agendar cita" abre el modal interactivo (servicio TERAPIA INDIVIDUAL por defecto y días disponibles del terapeuta).
 */
export default function Citas() {
    const [citas, setCitas] = useState([]);
    const [terapeutas, setTerapeutas] = useState([]);
    const [mes, setMes] = useState(() => ({ anio: new Date().getFullYear(), mes: new Date().getMonth() }));
    const [agenda, setAgenda] = useState(null);
    const [paginaHistorial, setPaginaHistorial] = useState(0);
    const [filtrosHistorial, setFiltrosHistorial] = useState(FILTROS_HISTORIAL);
    const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });
    const hoy = fechaLocalISO();

    const cargar = useCallback(async () => {
        try {
            const [res, resTer] = await Promise.all([fetch(`${API_URL}/citas`), fetch(`${API_URL}/terapeutas`)]);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setCitas(Array.isArray(data) ? data : []);
            // Leyenda con TODOS los terapeutas activos registrados, tengan o no citas este mes
            const ter = resTer.ok ? await resTer.json() : [];
            setTerapeutas(Array.isArray(ter) ? ter.filter((t) => t.activo) : []);
        } catch {
            setMensaje({ tipo: 'error', texto: 'No se pudieron cargar las citas.' });
        }
    }, []);

    useEffect(() => {
        cargar();
    }, [cargar]);

    /** Mapa fecha → citas (de todos los terapeutas, sin canceladas) ordenadas por hora. */
    const porDia = useMemo(() => {
        const mapa = new Map();
        citas
            .filter((c) => c.estado !== 'CANCELADA' && c.slotdisponibilidad?.fecha)
            .sort((a, b) => horaDeSlot(a.slotdisponibilidad.inicio).localeCompare(horaDeSlot(b.slotdisponibilidad.inicio)))
            .forEach((c) => {
                const f = String(c.slotdisponibilidad.fecha).slice(0, 10);
                if (!mapa.has(f)) mapa.set(f, []);
                mapa.get(f).push(c);
            });
        return mapa;
    }, [citas, hoy]);

    const terapeutasHistorial = useMemo(() => {
        const porId = new Map();
        citas.forEach(({ slotdisponibilidad }) => {
            const terapeuta = slotdisponibilidad?.terapeuta;
            if (terapeuta) porId.set(terapeuta.idTerapeuta, terapeuta);
        });
        return [...porId.values()].sort((a, b) => nombreCompleto(a).localeCompare(nombreCompleto(b), 'es-MX'));
    }, [citas]);
    const historial = useMemo(() => {
        const { estado, paciente, terapeuta, desde, hasta } = filtrosHistorial;
        const busqueda = textoBusqueda(paciente);
        return citas.filter((cita) => {
            const slot = cita.slotdisponibilidad;
            const fecha = slot?.fecha?.slice(0, 10);
            return fecha
                && (estado === 'TODOS' || cita.estado === estado)
                && (!busqueda || textoBusqueda(nombreCompleto(cita.paciente)).includes(busqueda))
                && (terapeuta === 'TODOS' || String(slot.idTerapeuta) === terapeuta)
                && (!desde || fecha >= desde)
                && (!hasta || fecha <= hasta);
        }).sort((a, b) => {
            const cambio = (b.fechaCambioEstado ?? '').localeCompare(a.fechaCambioEstado ?? '');
            const fecha = b.slotdisponibilidad.fecha.localeCompare(a.slotdisponibilidad.fecha);
            return cambio || fecha || horaDeSlot(b.slotdisponibilidad.inicio).localeCompare(horaDeSlot(a.slotdisponibilidad.inicio)) || b.idCita - a.idCita;
        });
    }, [citas, filtrosHistorial]);
    const pagina = Math.min(paginaHistorial, Math.max(0, Math.ceil(historial.length / 10) - 1));
    const filtrosActivos = Object.keys(FILTROS_HISTORIAL).some((campo) => filtrosHistorial[campo] !== FILTROS_HISTORIAL[campo]);
    const rangoInvalido = Boolean(filtrosHistorial.desde && filtrosHistorial.hasta && filtrosHistorial.desde > filtrosHistorial.hasta);

    const cambiarFiltro = (campo) => (event) => {
        setFiltrosHistorial((prev) => ({ ...prev, [campo]: event.target.value }));
        setPaginaHistorial(0);
    };

    const celdas = useMemo(() => {
        const offset = (new Date(mes.anio, mes.mes, 1).getDay() + 6) % 7;
        const total = new Date(mes.anio, mes.mes + 1, 0).getDate();
        const lista = Array.from({ length: offset }, () => null);
        for (let d = 1; d <= total; d += 1) {
            lista.push({ dia: d, iso: `${mes.anio}-${String(mes.mes + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
        }
        while (lista.length % 7) lista.push(null);
        return lista;
    }, [mes]);

    /** Leyenda de colores: terapeutas activos + cualquier terapeuta que aparezca en las citas del mes visible. */
    const leyenda = useMemo(() => {
        const prefijo = `${mes.anio}-${String(mes.mes + 1).padStart(2, '0')}`;
        const mapa = new Map(terapeutas.map((t) => [t.idTerapeuta, t]));
        porDia.forEach((lista, f) => {
            if (f.startsWith(prefijo)) lista.forEach((c) => mapa.set(c.slotdisponibilidad.terapeuta.idTerapeuta, c.slotdisponibilidad.terapeuta));
        });
        return [...mapa.values()];
    }, [porDia, mes, terapeutas]);

    /**
     * Confirma o cancela una cita tras pedir confirmación al usuario.
     * @param {object} cita
     * @param {'CONFIRMADA'|'CANCELADA'} estado
     */
    const cambiarEstado = async (cita, estado) => {
        const paciente = nombreCompleto(cita.paciente);
        const pregunta =
            estado === 'CONFIRMADA'
                ? `¿Confirmar la cita de ${paciente}?`
                : `¿Cancelar la cita de ${paciente}? El horario quedará libre.`;
        if (!window.confirm(pregunta)) return;
        try {
            const res = await fetch(`${API_URL}/citas/${cita.idCita}/estado`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ estado })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setMensaje({
                tipo: 'success',
                texto: estado === 'CONFIRMADA' ? `Cita de ${paciente} confirmada.` : `Cita de ${paciente} cancelada.`
            });
            cargar();
        } catch (e) {
            setMensaje({ tipo: 'error', texto: e.message || 'No se pudo actualizar la cita.' });
        }
    };

    const cambiarMes = (delta) =>
        setMes((prev) => {
            const d = new Date(prev.anio, prev.mes + delta, 1);
            return { anio: d.getFullYear(), mes: d.getMonth() };
        });

    return (
        <Stack spacing={3}>
            <PageCard
                title="Calendario de citas"
                secondary={
                    <Button variant="contained" startIcon={<IconCalendarPlus size={18} />} onClick={() => setAgenda({ fecha: '' })}>
                        Agendar cita
                    </Button>
                }
            >
                {mensaje.texto && (
                    <Alert severity={mensaje.tipo} sx={{ mb: 2 }} onClose={() => setMensaje({ tipo: '', texto: '' })}>
                        {mensaje.texto}
                    </Alert>
                )}
                <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                    <IconButton onClick={() => cambiarMes(-1)}>
                        <IconChevronLeft />
                    </IconButton>
                    <Typography variant="h3">{`${MESES[mes.mes]} ${mes.anio}`}</Typography>
                    <IconButton onClick={() => cambiarMes(1)}>
                        <IconChevronRight />
                    </IconButton>
                </Stack>
                <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', mb: 2 }}>
                    {leyenda.map((t) => (
                        <Chip
                            key={t.idTerapeuta}
                            size="small"
                            label={nombreCompleto(t)}
                            sx={{ bgcolor: colorTerapeuta(t.idTerapeuta).fondo, color: colorTerapeuta(t.idTerapeuta).borde, fontWeight: 600 }}
                        />
                    ))}
                </Stack>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 0.75 }}>
                    {DIAS.map((d) => (
                        <Typography key={d} variant="caption" align="center" fontWeight={700}>
                            {d}
                        </Typography>
                    ))}
                    {celdas.map((c, i) =>
                        c ? (
                            <Paper
                                key={c.iso}
                                variant="outlined"
                                sx={{ position: 'relative', minHeight: 96, p: 0.75, bgcolor: c.iso === hoy ? 'primary.light' : 'background.paper', opacity: c.iso < hoy ? 0.55 : 1 }}
                            >
                                {c.iso > hoy && (
                                    <ButtonBase
                                        aria-label={`Agendar cita el ${diaSemanaDDdeMes(new Date(`${c.iso}T12:00:00`))}`}
                                        onClick={() => setAgenda({ fecha: c.iso })}
                                        sx={{ position: 'absolute', inset: 0, borderRadius: 'inherit', '&:hover, &.Mui-focusVisible': { bgcolor: 'action.hover' } }}
                                    />
                                )}
                                <Typography variant="caption" fontWeight={700} sx={{ pointerEvents: 'none' }}>
                                    {c.dia}
                                </Typography>
                                <Stack spacing={0.5}>
                                    {(porDia.get(c.iso) || []).map((cita) => {
                                        const color = colorTerapeuta(cita.slotdisponibilidad.terapeuta.idTerapeuta);
                                        const finalizada = ['ATENDIDA', 'INASISTENCIA'].includes(cita.estado);
                                        return (
                                            <Tooltip
                                                key={cita.idCita}
                                                title={`${nombreCompleto(cita.paciente)} · ${cita.servicio?.nombre} · ${nombreCompleto(cita.slotdisponibilidad.terapeuta)} (${cita.estado})`}
                                            >
                                                <Box
                                                    sx={{
                                                        position: 'relative',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 0.25,
                                                        px: 0.5,
                                                        borderRadius: 1,
                                                        bgcolor: color.fondo,
                                                        borderLeft: `3px solid ${color.borde}`,
                                                        fontSize: 11,
                                                        opacity: finalizada ? 0.6 : 1,
                                                        fontWeight: cita.estado === 'CONFIRMADA' ? 700 : 400
                                                    }}
                                                >
                                                    <Box sx={{ flexGrow: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        {`${horaDeSlot(cita.slotdisponibilidad.inicio)} ${cita.paciente?.nombre || ''}`}
                                                    </Box>
                                                    {['AGENDADA', 'REAGENDADA'].includes(cita.estado) && (
                                                        <IconButton size="small" color="success" sx={{ p: 0 }} onClick={() => cambiarEstado(cita, 'CONFIRMADA')} aria-label="Confirmar cita">
                                                            <IconCheck size={13} />
                                                        </IconButton>
                                                    )}
                                                    {['AGENDADA', 'CONFIRMADA', 'REAGENDADA'].includes(cita.estado) && (
                                                        <IconButton size="small" color="error" sx={{ p: 0 }} onClick={() => cambiarEstado(cita, 'CANCELADA')} aria-label="Cancelar cita">
                                                            <IconX size={13} />
                                                        </IconButton>
                                                    )}
                                                </Box>
                                            </Tooltip>
                                        );
                                    })}
                                </Stack>
                            </Paper>
                        ) : (
                            <Box key={`v${i}`} />
                        )
                    )}
                </Box>

                <AgendarCitaDialog
                    open={Boolean(agenda)}
                    fechaInicial={agenda?.fecha}
                    onClose={() => setAgenda(null)}
                    onGuardado={() => {
                        setMensaje({ tipo: 'success', texto: 'Cita agendada correctamente.' });
                        cargar();
                    }}
                />
            </PageCard>
            <PageCard title="Historial de citas">
                <Stack direction="row" useFlexGap spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 2 }}>
                    <TextField
                        size="small"
                        label="Paciente"
                        value={filtrosHistorial.paciente}
                        onChange={cambiarFiltro('paciente')}
                    />
                    <TextField
                        select
                        size="small"
                        label="Terapeuta"
                        value={filtrosHistorial.terapeuta}
                        onChange={cambiarFiltro('terapeuta')}
                        sx={{ minWidth: 155 }}
                    >
                        <MenuItem value="TODOS">Todos los terapeutas</MenuItem>
                        {terapeutasHistorial.map((t) => (
                            <MenuItem key={t.idTerapeuta} value={String(t.idTerapeuta)}>
                                {nombreCompleto(t)}{t.activo === false && ' (BAJA)'}
                            </MenuItem>
                        ))}
                    </TextField>
                    <TextField
                        select
                        size="small"
                        label="Estado"
                        value={filtrosHistorial.estado}
                        onChange={cambiarFiltro('estado')}
                        sx={{ minWidth: 155 }}
                    >
                        <MenuItem value="TODOS">Todos los estados</MenuItem>
                        {Object.keys(COLORES_ESTADO).map((estado) => (
                            <MenuItem key={estado} value={estado}>{estado}</MenuItem>
                        ))}
                    </TextField>
                    <TextField
                        size="small"
                        type="date"
                        label="Cita desde"
                        value={filtrosHistorial.desde}
                        onChange={cambiarFiltro('desde')}
                        slotProps={{ inputLabel: { shrink: true } }}
                        error={rangoInvalido}
                    />
                    <TextField
                        size="small"
                        type="date"
                        label="Cita hasta"
                        value={filtrosHistorial.hasta}
                        onChange={cambiarFiltro('hasta')}
                        slotProps={{ inputLabel: { shrink: true } }}
                        error={rangoInvalido}
                    />
                    {filtrosActivos && (
                        <Button size="small" onClick={() => {
                            setFiltrosHistorial(FILTROS_HISTORIAL);
                            setPaginaHistorial(0);
                        }}>
                            Limpiar filtros
                        </Button>
                    )}
                </Stack>
                {rangoInvalido ? (
                    <Alert severity="warning">La fecha desde debe ser anterior o igual a la fecha hasta.</Alert>
                ) : historial.length ? (
                    <>
                        <TableContainer component={Paper} variant="outlined">
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Fecha y hora</TableCell>
                                        <TableCell>Paciente</TableCell>
                                        <TableCell>Terapeuta</TableCell>
                                        <TableCell>Servicio</TableCell>
                                        <TableCell>Estado</TableCell>
                                        <TableCell>Último cambio de estado</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {historial.slice(pagina * 10, (pagina + 1) * 10).map((cita) => {
                                        const slot = cita.slotdisponibilidad;
                                        return (
                                            <TableRow key={cita.idCita}>
                                                <TableCell>{String(slot.fecha).slice(0, 10)} · {horaDeSlot(slot.inicio)}</TableCell>
                                                <TableCell>{nombreCompleto(cita.paciente)}</TableCell>
                                                <TableCell>{nombreCompleto(slot.terapeuta)}</TableCell>
                                                <TableCell>{cita.servicio?.nombre}</TableCell>
                                                <TableCell><Chip size="small" label={cita.estado} color={COLORES_ESTADO[cita.estado]} /></TableCell>
                                                <TableCell>
                                                    {cita.fechaCambioEstado
                                                        ? FORMATO_CAMBIO_ESTADO.format(new Date(cita.fechaCambioEstado))
                                                        : 'Sin registro'}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </TableContainer>
                        <TablePagination
                            component="div"
                            count={historial.length}
                            page={pagina}
                            rowsPerPage={10}
                            rowsPerPageOptions={[]}
                            labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
                            getItemAriaLabel={(tipo) => tipo === 'previous' ? 'Página anterior' : 'Página siguiente'}
                            onPageChange={(_, nuevaPagina) => setPaginaHistorial(nuevaPagina)}
                        />
                    </>
                ) : (
                    <Typography color="text.secondary">
                        {filtrosActivos ? 'No hay citas que coincidan con los filtros.' : 'No hay citas registradas.'}
                    </Typography>
                )}
            </PageCard>
        </Stack>
    );
}
