import { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    IconButton,
    MenuItem,
    Stack,
    Switch,
    TextField,
    Typography
} from '@mui/material';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { API_URL } from '../utils/session.js';
import { diaSemanaDDdeMes, fechaLocalISO, horaDeSlot, nombreCompleto } from '../utils/formato.js';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Fecha de mañana en `YYYY-MM-DD`: las citas solo se agendan a partir del día siguiente. */
const mananaISO = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return fechaLocalISO(d);
};

/** Celdas de un mes con semana iniciando en lunes (`null` = hueco). */
const celdasMes = (anio, mes) => {
    const offset = (new Date(anio, mes, 1).getDay() + 6) % 7;
    const dias = new Date(anio, mes + 1, 0).getDate();
    const celdas = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= dias; d += 1) {
        celdas.push({ dia: d, iso: `${anio}-${String(mes + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
    }
    while (celdas.length % 7) celdas.push(null);
    return celdas;
};

/**
 * Modal interactivo de agendamiento de citas (Recepción).
 *
 * Flujo:
 *  1. Paciente (precargado si se abre desde "Agendar nueva cita" de la agenda).
 *  2. Servicio: predeterminado `TERAPIA INDIVIDUAL` si existe.
 *  3. Se listan TODOS los horarios libres (desde mañana) del terapeuta asignado al paciente, agrupados por día.
 *     Nunca se ofrecen horarios de otro terapeuta; el backend también lo valida.
 *  4. El mini-calendario solo habilita días con horarios libres y sirve como filtro ("Ver todos" lo quita).
 *
 * Si se recibe `citaReagendar`, se conservan el paciente y el servicio.
 */
export default function AgendarCitaDialog({ open, idPacienteInicial = '', fechaInicial = '', citaReagendar, onClose, onGuardado }) {
    const [pacientes, setPacientes] = useState([]);
    const [servicios, setServicios] = useState([]);
    const [slots, setSlots] = useState([]);
    const [idPaciente, setIdPaciente] = useState('');
    const [idServicio, setIdServicio] = useState('');
    const [dia, setDia] = useState('');
    const [idSlot, setIdSlot] = useState('');
    const [esPrimeraSesion, setEsPrimeraSesion] = useState(false);
    const [mes, setMes] = useState(() => {
        const [a, m] = mananaISO().split('-').map(Number);
        return { anio: a, mes: m - 1 };
    });
    const [error, setError] = useState('');
    const [guardando, setGuardando] = useState(false);

    // Carga catálogos al abrir y aplica valores por defecto
    useEffect(() => {
        if (!open) return;
        setError('');
        setDia('');
        setIdSlot('');
        setEsPrimeraSesion(false);
        setIdPaciente(idPacienteInicial ? String(idPacienteInicial) : '');
        Promise.all([fetch(`${API_URL}/pacientes`).then((r) => r.json()), fetch(`${API_URL}/servicios`).then((r) => r.json())])
            .then(([pac, srv]) => {
                setPacientes(Array.isArray(pac) ? pac.filter((p) => p.estado) : []);
                const activos = Array.isArray(srv) ? srv.filter((s) => s.activo) : [];
                setServicios(activos);
                const porDefecto = activos.find((s) => String(s.nombre).toUpperCase() === 'TERAPIA INDIVIDUAL') || activos[0];
                setIdServicio(porDefecto ? String(porDefecto.idServicio) : '');
            })
            .catch(() => setError('No se pudieron cargar pacientes y servicios.'));
    }, [open, idPacienteInicial]);

    const paciente = pacientes.find((p) => String(p.idPaciente) === String(citaReagendar?.idPaciente ?? idPaciente));
    const idCitaMovida = citaReagendar?.estado === 'INASISTENCIA' ? undefined : citaReagendar?.idCita;
    const fechasOcupadas = useMemo(() => new Set(
        (paciente?.cita ?? [])
            .filter((cita) => cita.estado !== 'CANCELADA' && cita.idCita !== idCitaMovida && cita.slotdisponibilidad?.fecha)
            .map((cita) => String(cita.slotdisponibilidad.fecha).slice(0, 10))
    ), [paciente?.cita, idCitaMovida]);

    // Al cambiar de paciente se consultan los horarios libres de SU terapeuta
    useEffect(() => {
        setDia(fechaInicial);
        setIdSlot('');
        setSlots([]);
        if (!open) return;
        if (fechaInicial) {
            const [anio, mesInicial] = fechaInicial.split('-').map(Number);
            setMes({ anio, mes: mesInicial - 1 });
        }
        if (!paciente) return;

        const peticion = new AbortController();
        fetch(`${API_URL}/slots?idTerapeuta=${paciente.idTerapeuta}&soloDisponibles=true`, { signal: peticion.signal })
            .then((r) => {
                if (!r.ok) throw new Error();
                return r.json();
            })
            .then((data) => {
                if (peticion.signal.aborted) return;
                const desde = mananaISO();
                const libres = (Array.isArray(data) ? data : []).filter((s) => String(s.fecha).slice(0, 10) >= desde);
                setSlots(libres);
                const primerElegible = libres.find((s) => !fechasOcupadas.has(String(s.fecha).slice(0, 10)));
                if (!fechaInicial && primerElegible) {
                    const [a, m] = String(primerElegible.fecha).slice(0, 7).split('-').map(Number);
                    setMes({ anio: a, mes: m - 1 });
                }
            })
            .catch(() => {
                if (!peticion.signal.aborted) setError('No se pudieron cargar los horarios del terapeuta.');
            });
        return () => peticion.abort();
    }, [open, fechaInicial, paciente?.idPaciente, paciente?.idTerapeuta, fechasOcupadas]);

    const slotsElegibles = useMemo(() => slots.filter((s) => !fechasOcupadas.has(String(s.fecha).slice(0, 10))), [slots, fechasOcupadas]);
    const diasDisponibles = useMemo(() => new Set(slotsElegibles.map((s) => String(s.fecha).slice(0, 10))), [slotsElegibles]);

    /** Horarios agrupados por fecha `YYYY-MM-DD`; si hay un día elegido en el calendario solo se muestra ese. */
    const gruposPorDia = useMemo(() => {
        const grupos = new Map();
        slotsElegibles.forEach((s) => {
            const iso = String(s.fecha).slice(0, 10);
            if (dia && iso !== dia) return;
            if (!grupos.has(iso)) grupos.set(iso, []);
            grupos.get(iso).push(s);
        });
        return [...grupos.entries()];
    }, [slotsElegibles, dia]);

    const guardar = async () => {
        if (!idSlot || (!citaReagendar && (!idPaciente || !idServicio))) {
            setError(citaReagendar ? 'Selecciona un nuevo día y horario.' : 'Selecciona paciente, servicio, día y horario.');
            return;
        }
        if (!slotsElegibles.some((slot) => String(slot.idSlot) === String(idSlot))) {
            setError('Selecciona un horario disponible.');
            return;
        }
        setGuardando(true);
        setError('');
        try {
            const ruta = citaReagendar ? `/citas/${citaReagendar.idCita}/reagendar` : '/citas';
            const datos = citaReagendar
                ? { idSlot: Number(idSlot) }
                : { idPaciente: Number(idPaciente), idServicio: Number(idServicio), idSlot: Number(idSlot), esPrimeraSesion };
            const res = await fetch(`${API_URL}${ruta}`, {
                method: citaReagendar ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(datos)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || (citaReagendar ? 'No se pudo reagendar la cita.' : 'No se pudo agendar la cita.'));
            onGuardado?.();
            onClose();
        } catch (e) {
            setError(e.message);
        } finally {
            setGuardando(false);
        }
    };

    const cambiarMes = (delta) =>
        setMes((prev) => {
            const d = new Date(prev.anio, prev.mes + delta, 1);
            return { anio: d.getFullYear(), mes: d.getMonth() };
        });

    return (
        <Dialog open={open} onClose={() => !guardando && onClose()} fullWidth maxWidth="sm">
            <DialogTitle>
                {citaReagendar ? 'Reagendar cita' : 'Agendar cita'}
                {fechaInicial && ` · ${diaSemanaDDdeMes(new Date(`${fechaInicial}T12:00:00`))}`}
            </DialogTitle>
            <DialogContent dividers>
                <Stack spacing={2}>
                    {error && <Alert severity="error">{error}</Alert>}
                    {citaReagendar ? (
                        <>
                            <TextField label="Paciente" value={nombreCompleto(citaReagendar.paciente)} slotProps={{ input: { readOnly: true } }} />
                            <TextField label="Servicio" value={citaReagendar.servicio?.nombre ?? ''} slotProps={{ input: { readOnly: true } }} />
                            {pacientes.length > 0 && !paciente && <Alert severity="warning">El paciente no está activo.</Alert>}
                        </>
                    ) : (
                        <>
                            <TextField select fullWidth label="Paciente" value={idPaciente} onChange={(e) => setIdPaciente(e.target.value)}>
                                {pacientes.map((p) => (
                                    <MenuItem key={p.idPaciente} value={String(p.idPaciente)}>
                                        {`${p.idPaciente} · ${nombreCompleto(p)} — ${nombreCompleto(p.terapeuta)}`}
                                    </MenuItem>
                                ))}
                            </TextField>
                            <TextField select fullWidth label="Servicio" value={idServicio} onChange={(e) => setIdServicio(e.target.value)}>
                                {servicios.map((s) => (
                                    <MenuItem key={s.idServicio} value={String(s.idServicio)}>
                                        {`${s.nombre} · $${Number(s.costo).toFixed(2)}`}
                                    </MenuItem>
                                ))}
                            </TextField>
                            <FormControlLabel
                                control={<Switch checked={esPrimeraSesion} onChange={(e) => setEsPrimeraSesion(e.target.checked)} />}
                                label="Primera sesión"
                            />
                        </>
                    )}

                    {paciente && (
                        <Box>
                            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                                <IconButton size="small" onClick={() => cambiarMes(-1)}>
                                    <IconChevronLeft size={18} />
                                </IconButton>
                                <Typography variant="h4">{`${MESES[mes.mes]} ${mes.anio}`}</Typography>
                                <IconButton size="small" onClick={() => cambiarMes(1)}>
                                    <IconChevronRight size={18} />
                                </IconButton>
                            </Stack>
                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.5, mt: 1 }}>
                                {DIAS.map((d, i) => (
                                    <Typography key={`h${i}`} variant="caption" align="center" fontWeight={700}>
                                        {d}
                                    </Typography>
                                ))}
                                {celdasMes(mes.anio, mes.mes).map((c, i) =>
                                    c ? (
                                        <Button
                                            key={c.iso}
                                            size="small"
                                            disabled={!diasDisponibles.has(c.iso)}
                                            variant={dia === c.iso ? 'contained' : diasDisponibles.has(c.iso) ? 'outlined' : 'text'}
                                            onClick={() => {
                                                setDia(dia === c.iso ? '' : c.iso);
                                                setIdSlot('');
                                            }}
                                            sx={{ minWidth: 0, p: 0.5 }}
                                        >
                                            {c.dia}
                                        </Button>
                                    ) : (
                                        <Box key={`v${i}`} />
                                    )
                                )}
                            </Box>
                            {!slots.length && (
                                <Alert severity="info" sx={{ mt: 1 }}>
                                    {`${nombreCompleto(paciente.terapeuta)} no tiene horarios libres a partir de mañana. Asigna espacios en el módulo Terapeutas.`}
                                </Alert>
                            )}
                        </Box>
                    )}

                    {paciente && dia && fechasOcupadas.has(dia) && (
                        <Alert severity="info">El paciente ya tiene una cita para esa fecha.</Alert>
                    )}
                    {paciente && slots.length > 0 && slotsElegibles.length === 0 && !fechasOcupadas.has(dia) && (
                        <Alert severity="info">El paciente ya tiene una cita en cada fecha con horarios libres.</Alert>
                    )}
                    {paciente && slotsElegibles.length > 0 && dia && !diasDisponibles.has(dia) && !fechasOcupadas.has(dia) && (
                        <Alert severity="info">No hay horarios libres para el día seleccionado.</Alert>
                    )}
                    {paciente && slotsElegibles.length > 0 && (
                        <Box>
                            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                                <Typography variant="h5">
                                    {`${dia ? (gruposPorDia[0]?.[1].length ?? 0) : slotsElegibles.length} horario(s) disponible(s) de ${nombreCompleto(paciente.terapeuta)}`}
                                </Typography>
                                {dia && (
                                    <Button size="small" onClick={() => setDia('')}>
                                        Ver todos
                                    </Button>
                                )}
                            </Stack>
                            <Stack spacing={1.5} sx={{ maxHeight: 260, overflowY: 'auto', pr: 1 }}>
                                {gruposPorDia.map(([iso, lista]) => (
                                    <Box key={iso}>
                                        <Typography variant="caption" fontWeight={700} color="text.secondary">
                                            {diaSemanaDDdeMes(new Date(`${iso}T12:00:00`))}
                                        </Typography>
                                        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', mt: 0.5 }}>
                                            {lista.map((s) => (
                                                <Button
                                                    key={s.idSlot}
                                                    size="small"
                                                    variant={String(idSlot) === String(s.idSlot) ? 'contained' : 'outlined'}
                                                    color="secondary"
                                                    onClick={() => setIdSlot(String(s.idSlot))}
                                                >
                                                    {`${horaDeSlot(s.inicio)} - ${horaDeSlot(s.fin)}`}
                                                </Button>
                                            ))}
                                        </Stack>
                                    </Box>
                                ))}
                            </Stack>
                        </Box>
                    )}
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={guardando}>
                    Cancelar
                </Button>
                <Button variant="contained" onClick={guardar} disabled={guardando}>
                    {citaReagendar ? (guardando ? 'Reagendando…' : 'Reagendar') : (guardando ? 'Agendando…' : 'Agendar')}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
