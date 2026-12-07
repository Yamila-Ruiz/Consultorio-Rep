import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import PageCard from '../../components/PageCard.jsx';
import AgendarCitaDialog from '../../components/AgendarCitaDialog.jsx';
import RegistrarPagoDialog from '../../components/RegistrarPagoDialog.jsx';
import { API_URL } from '../../utils/session.js';
import { fechaLocalISO, horaDeSlot, nombreCompleto } from '../../utils/formato.js';
import { colorTerapeuta } from '../../utils/colores.js';

/** `HH:MM` → minutos del día, para saber si una cita está EN CURSO. */
const aMinutos = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** "miércoles, 3 de diciembre de 2026" */
const fechaLegible = (iso) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Color del chip según el estado de la cita (el chip muestra SOLO el estado). */
const COLOR_ESTADO = { AGENDADA: 'default', CONFIRMADA: 'info', ATENDIDA: 'success', INASISTENCIA: 'error', REAGENDADA: 'secondary' };
const esPendiente = (cita) => ['AGENDADA', 'CONFIRMADA', 'REAGENDADA'].includes(cita.estado);

/**
 * INICIO de RECEPCIÓN — "Agenda de hoy" (mismo diseño que la versión anterior del sistema).
 *
 * - Panel izquierdo: fecha del día, total de citas y cuántas están EN CURSO.
 * - Panel derecho: citas de hoy agrupadas por terapeuta (un color por terapeuta); la que está dentro de su
 *   bloque horario se marca con el chip `EN CURSO` y borde resaltado.
 * - Acciones por cita:
 *     · Confirmar ............ AGENDADA → CONFIRMADA
 *     · Asistencia ........... CONFIRMADA → ATENDIDA (el backend guarda `fechaAtencion` → módulo Asistencias)
 *     · Inasistencia ......... AGENDADA/REAGENDADA/CONFIRMADA → INASISTENCIA (siempre genera multa automática)
 *     · Registrar pago ....... habilitado para CONFIRMADA o ATENDIDA sin pago previo
 *     · Agendar nueva cita ... conserva al paciente
 *
 * Nota: el pago NO es un estado de la cita. Si la cita ya tiene pago, el chip sigue mostrando su estado
 * real (p. ej. ATENDIDA) y el botón cambia a "Pago registrado" (deshabilitado).
 */
export default function Inicio() {
    const navigate = useNavigate();
    const hoy = fechaLocalISO();
    const [citas, setCitas] = useState([]);
    const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });
    const [cargando, setCargando] = useState(false);
    const [ahora, setAhora] = useState(new Date());
    const [citaCobro, setCitaCobro] = useState(null);
    const [agendar, setAgendar] = useState({ open: false, idPaciente: '' });

    const cargarDatos = useCallback(async () => {
        setCargando(true);
        try {
            const res = await fetch(`${API_URL}/citas`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setCitas(Array.isArray(data) ? data : []);
        } catch {
            setMensaje({ tipo: 'error', texto: 'No fue posible conectar con el servidor.' });
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        cargarDatos();
    }, [cargarDatos]);

    // Reloj para refrescar el indicador EN CURSO cada 30 s
    useEffect(() => {
        const reloj = setInterval(() => setAhora(new Date()), 30000);
        return () => clearInterval(reloj);
    }, []);

    const minutosActuales = ahora.getHours() * 60 + ahora.getMinutes();

    /** Citas de hoy (sin canceladas) ordenadas por hora. */
    const citasHoy = useMemo(
        () =>
            citas
                .filter((c) => c.slotdisponibilidad?.fecha?.slice(0, 10) === hoy && c.estado !== 'CANCELADA')
                .sort((a, b) => horaDeSlot(a.slotdisponibilidad?.inicio).localeCompare(horaDeSlot(b.slotdisponibilidad?.inicio))),
        [citas, hoy]
    );

    /** Agrupación por terapeuta dentro de las citas pendientes y finalizadas. */
    const terapeutasHoy = useMemo(() => {
        const pendientes = new Map();
        const finalizadas = new Map();
        citasHoy.forEach((c) => {
            const t = c.slotdisponibilidad?.terapeuta;
            const id = t?.idTerapeuta ?? 'sin-terapeuta';
            const pendiente = esPendiente(c);
            const mapa = pendiente ? pendientes : finalizadas;
            if (!mapa.has(id)) mapa.set(id, { terapeuta: t, citas: [] });
            mapa.get(id).citas.push(c);
        });
        const gruposFinalizados = [...finalizadas.values()].map((grupo, index) => ({
            ...grupo,
            finalizado: true,
            primeroFinalizado: index === 0
        }));
        return [...pendientes.values(), ...gruposFinalizados];
    }, [citasHoy]);

    /** ¿La cita está dentro de su bloque horario en este momento? */
    const estaEnCurso = (c) =>
        esPendiente(c) &&
        minutosActuales >= aMinutos(horaDeSlot(c.slotdisponibilidad?.inicio)) &&
        minutosActuales < aMinutos(horaDeSlot(c.slotdisponibilidad?.fin));

    const totalEnCurso = citasHoy.filter(estaEnCurso).length;

    /**
     * Cambia el estado de la cita (las transiciones también las valida el backend).
     * @param {object} cita
     * @param {'CONFIRMADA'|'ATENDIDA'|'INASISTENCIA'} estado
     */
    const actualizarEstado = async (cita, estado) => {
        setMensaje({ tipo: '', texto: '' });
        const generaMulta = estado === 'INASISTENCIA' && !cita.multaGenerada;
        if (
            estado === 'INASISTENCIA' &&
            !window.confirm(`¿Registrar inasistencia de ${nombreCompleto(cita.paciente)}?${generaMulta ? ' Se generará una multa.' : ''}`)
        ) {
            return;
        }
        try {
            const r = await fetch(`${API_URL}/citas/${cita.idCita}/estado`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ estado })
            });
            const d = await r.json();
            if (!r.ok) throw new Error(d.error || 'No se pudo actualizar la cita.');
            const textos = {
                CONFIRMADA: 'Cita confirmada.',
                ATENDIDA: `Asistencia registrada para ${nombreCompleto(cita.paciente)}.`,
                INASISTENCIA: `Inasistencia registrada.${generaMulta ? ' Se generó la multa correspondiente.' : ''}`
            };
            setCitas((actuales) => actuales.map((actual) => (actual.idCita === cita.idCita ? { ...actual, estado: d.estado } : actual)));
            setMensaje({ tipo: 'success', texto: textos[estado] });
            await cargarDatos();
        } catch (e) {
            setMensaje({ tipo: 'error', texto: e.message });
        }
    };

    return (
        <PageCard
            title="Agenda de hoy"
            secondary={
                <Stack direction="row" spacing={1}>
                    <Button variant="outlined" onClick={() => navigate('/citas')}>
                        Calendario de citas
                    </Button>
                    <Button variant="contained" onClick={() => setAgendar({ open: true, idPaciente: '' })}>
                        Agendar cita
                    </Button>
                </Stack>
            }
        >
            <Paper variant="outlined" sx={{ p: 2 }}>
                <Grid container spacing={2}>
                    {/* Panel izquierdo: fecha del día */}
                    <Grid size={{ xs: 12, md: 3 }}>
                        <Paper variant="outlined" sx={{ p: 2, height: '100%', bgcolor: 'background.default' }}>
                            <Typography variant="overline" color="text.secondary">
                                AGENDA DEL DÍA
                            </Typography>
                            <Typography variant="h2" fontWeight={800} color="primary.main">
                                {new Date(`${hoy}T12:00:00`).getDate()}
                            </Typography>
                            <Typography variant="h6" fontWeight={700}>
                                {new Date(`${hoy}T12:00:00`).toLocaleDateString('es-MX', { month: 'long' })}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                {new Date().getFullYear()}
                            </Typography>
                            <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', mt: 2 }}>
                                <Chip color="primary" label={`${citasHoy.length} citas`} />
                                {totalEnCurso > 0 && <Chip color="error" label={`${totalEnCurso} en curso`} />}
                            </Stack>
                        </Paper>
                    </Grid>

                    {/* Panel derecho: citas agrupadas por terapeuta */}
                    <Grid size={{ xs: 12, md: 9 }}>
                        {mensaje.texto && (
                            <Alert severity={mensaje.tipo} sx={{ mb: 2 }} onClose={() => setMensaje({ tipo: '', texto: '' })}>
                                {mensaje.texto}
                            </Alert>
                        )}
                        {cargando && <Typography sx={{ mb: 2 }}>Actualizando agenda…</Typography>}
                        {terapeutasHoy.length === 0 && (
                            <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
                                <Typography color="text.secondary">No hay citas registradas para hoy.</Typography>
                            </Paper>
                        )}
                        <Stack spacing={2}>
                            {terapeutasHoy.map(({ terapeuta, citas: citasTerapeuta, finalizado, primeroFinalizado }) => {
                                const color = colorTerapeuta(terapeuta?.idTerapeuta);
                                return (
                                    <Fragment
                                        key={`${finalizado ? 'finalizadas' : 'pendientes'}-${terapeuta?.idTerapeuta ?? 'sin-terapeuta'}`}
                                    >
                                        {primeroFinalizado && <Typography variant="h6">Citas finalizadas</Typography>}
                                        <Paper variant="outlined" sx={{ p: 2, borderLeft: `6px solid ${color.borde}` }}>
                                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
                                                <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: color.borde }} />
                                                <Typography variant="h6" sx={{ color: color.borde }}>
                                                    {nombreCompleto(terapeuta) || 'Terapeuta no asignado'}
                                                </Typography>
                                            </Stack>
                                            <Stack spacing={1.25}>
                                                {citasTerapeuta.map((c) => {
                                                    const enCurso = estaEnCurso(c);
                                                    const porConfirmar = ['AGENDADA', 'REAGENDADA'].includes(c.estado);
                                                    const pendiente = esPendiente(c);
                                                    const puedeReagendar = pendiente || (c.estado === 'INASISTENCIA' && !c.reagendamiento);
                                                    const puedeCobrar = ['CONFIRMADA', 'ATENDIDA'].includes(c.estado) && !c.pago;
                                                    return (
                                                        <Paper
                                                            key={c.idCita}
                                                            variant="outlined"
                                                            sx={{
                                                                p: 1.5,
                                                                bgcolor: color.fondo,
                                                                borderColor: enCurso ? 'primary.main' : color.borde,
                                                                borderWidth: enCurso ? 2 : 1
                                                            }}
                                                        >
                                                            <Stack
                                                                direction={{ xs: 'column', md: 'row' }}
                                                                spacing={1.5}
                                                                sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}
                                                            >
                                                                <Box sx={{ minWidth: 220 }}>
                                                                    <Typography fontWeight={800}>
                                                                        {horaDeSlot(c.slotdisponibilidad?.inicio)} –{' '}
                                                                        {horaDeSlot(c.slotdisponibilidad?.fin)}
                                                                    </Typography>
                                                                    <Typography fontWeight={700}>{nombreCompleto(c.paciente)}</Typography>
                                                                    <Typography variant="body2">
                                                                        {c.servicio?.nombre || 'Servicio'} · $
                                                                        {Number(c.servicio?.precio ?? c.servicio?.costo ?? 0).toFixed(2)}
                                                                    </Typography>
                                                                    <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
                                                                        <Chip
                                                                            size="small"
                                                                            label={c.estado}
                                                                            color={COLOR_ESTADO[c.estado] || 'default'}
                                                                        />
                                                                        {enCurso && <Chip size="small" color="primary" label="EN CURSO" />}
                                                                    </Stack>
                                                                </Box>
                                                                <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
                                                                    {porConfirmar && (
                                                                        <Button
                                                                            size="small"
                                                                            variant="outlined"
                                                                            onClick={() => actualizarEstado(c, 'CONFIRMADA')}
                                                                        >
                                                                            Confirmar
                                                                        </Button>
                                                                    )}
                                                                    {/* Registro de asistencia: solo CONFIRMADA → ATENDIDA */}
                                                                    {c.estado === 'CONFIRMADA' && (
                                                                        <Button
                                                                            size="small"
                                                                            variant="contained"
                                                                            color="success"
                                                                            onClick={() => actualizarEstado(c, 'ATENDIDA')}
                                                                        >
                                                                            Asistencia
                                                                        </Button>
                                                                    )}
                                                                    {pendiente && (
                                                                        <Button
                                                                            size="small"
                                                                            variant="contained"
                                                                            color="error"
                                                                            onClick={() => actualizarEstado(c, 'INASISTENCIA')}
                                                                        >
                                                                            Inasistencia
                                                                        </Button>
                                                                    )}
                                                                    <Button
                                                                        size="small"
                                                                        variant="outlined"
                                                                        onClick={() => setCitaCobro(c)}
                                                                        disabled={!puedeCobrar}
                                                                    >
                                                                        {c.pago ? 'Pago registrado' : 'Registrar pago'}
                                                                    </Button>
                                                                    {puedeReagendar && (
                                                                        <Button
                                                                            size="small"
                                                                            variant="outlined"
                                                                            onClick={() =>
                                                                                setAgendar({
                                                                                    open: true,
                                                                                    idPaciente: c.idPaciente,
                                                                                    cita: c
                                                                                })
                                                                            }
                                                                        >
                                                                            Reagendar
                                                                        </Button>
                                                                    )}
                                                                    <Button
                                                                        size="small"
                                                                        variant="outlined"
                                                                        onClick={() => setAgendar({ open: true, idPaciente: c.idPaciente })}
                                                                    >
                                                                        Agendar nueva cita
                                                                    </Button>
                                                                </Stack>
                                                            </Stack>
                                                        </Paper>
                                                    );
                                                })}
                                            </Stack>
                                        </Paper>
                                    </Fragment>
                                );
                            })}
                        </Stack>
                    </Grid>
                </Grid>
            </Paper>

            <RegistrarPagoDialog
                open={Boolean(citaCobro)}
                cita={citaCobro}
                onClose={() => setCitaCobro(null)}
                onGuardado={() => {
                    setMensaje({ tipo: 'success', texto: 'Pago registrado correctamente.' });
                    cargarDatos();
                }}
            />
            <AgendarCitaDialog
                open={agendar.open}
                idPacienteInicial={agendar.idPaciente}
                citaReagendar={agendar.cita}
                onClose={() => setAgendar({ open: false, idPaciente: '' })}
                onGuardado={() => {
                    setMensaje({
                        tipo: 'success',
                        texto: agendar.cita ? 'Cita reagendada correctamente.' : 'Nueva cita agendada conservando el paciente.'
                    });
                    cargarDatos();
                }}
            />
        </PageCard>
    );
}
