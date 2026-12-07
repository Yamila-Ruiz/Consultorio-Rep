import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Alert,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    FormControlLabel,
    IconButton,
    InputAdornment,
    MenuItem,
    Paper,
    Stack,
    Switch,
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
import Grid from '@mui/material/Grid';
import { IconArrowLeft, IconClipboardCheck, IconEdit, IconPlus, IconRefresh, IconSearch, IconTrash } from '@tabler/icons-react';
import PageCard from '../../components/PageCard.jsx';
import { filaEditable } from '../../utils/tablas.js';
import { apiHeaders, getStoredUser } from '../../utils/session.js';
import { colorTerapeuta } from '../../utils/colores.js';
import { esNombrePersonaValido, fechaBajaTexto, limpiarSoloNombre } from '../../utils/formato.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const obtenerFechaLocalISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Calcula la edad exacta (fecha actual - fechaNacimiento)
const calcularEdad = (fechaNacimiento, edadRespaldo) => {
    if (!fechaNacimiento) return edadRespaldo ?? '—';
    const soloFecha = String(fechaNacimiento).slice(0, 10);
    const nacimiento = new Date(`${soloFecha}T12:00:00`);
    if (Number.isNaN(nacimiento.getTime())) return edadRespaldo ?? '—';
    const hoy = new Date();
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const mesDiff = hoy.getMonth() - nacimiento.getMonth();
    if (mesDiff < 0 || (mesDiff === 0 && hoy.getDate() < nacimiento.getDate())) {
        edad -= 1;
    }
    return Math.max(0, edad);
};

// Muestra primero Nombre(s), luego Apellido Paterno y Apellido Materno
const formatearNombre = (persona) => {
    if (!persona) return 'SIN ASIGNAR';
    return `${persona.nombre || ''} ${persona.aPaterno || ''} ${persona.aMaterno || ''}`.trim().toUpperCase();
};

const ordenarPorApellidos = (lista) =>
    [...lista].sort(
        (a, b) =>
            (a.aPaterno || '').localeCompare(b.aPaterno || '', 'es') ||
            (a.aMaterno || '').localeCompare(b.aMaterno || '', 'es') ||
            (a.nombre || '').localeCompare(b.nombre || '', 'es')
    );

const formatearTelefono = (valor) => {
    const digitos = String(valor || '')
        .replace(/\D/g, '')
        .slice(0, 10);
    if (digitos.length < 3) return digitos;
    if (digitos.length === 3) {
        return String(valor || '').endsWith(')') ? `(${digitos})` : digitos;
    }
    if (digitos.length <= 6) {
        return `(${digitos.slice(0, 3)})${digitos.slice(3)}`;
    }
    return `(${digitos.slice(0, 3)})${digitos.slice(3, 6)}-${digitos.slice(6, 10)}`;
};

/** Rango de edad atendido por el consultorio (mismo que valida el backend). */
const EDAD_MINIMA = 3;
const EDAD_MAXIMA = 17;

/**
 * Límites del selector de fecha de nacimiento para que la edad quede entre 3 y 17 años cumplidos:
 *  - max: hoy − 3 años (quien nace después aún no cumple 3).
 *  - min: hoy − 18 años + 1 día (quien nace en esa fecha o antes ya cumplió 18).
 */
const limitesFechaNacimiento = () => {
    const hoy = new Date();
    const max = new Date(hoy.getFullYear() - EDAD_MINIMA, hoy.getMonth(), hoy.getDate());
    const min = new Date(hoy.getFullYear() - (EDAD_MAXIMA + 1), hoy.getMonth(), hoy.getDate() + 1);
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { min: iso(min), max: iso(max) };
};

/** Chip con el color del terapeuta asignado. */
const chipTerapeuta = (t) => {
    if (!t) return 'SIN ASIGNAR';
    const color = colorTerapeuta(t.idTerapeuta);
    return (
        <Chip
            size="small"
            label={formatearNombre(t)}
            sx={{ bgcolor: color.fondo, color: color.borde, fontWeight: 600, border: `1px solid ${color.borde}` }}
        />
    );
};

/** Texto sin acentos y en minúsculas, para comparar nombres sin importar acentos. */
const sinAcentos = (t) =>
    String(t || '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase();

const esActivoPaciente = (p) => p.estado !== false && p.estado !== 0 && p.activo !== false && p.activo !== 0;

const estadoInicial = {
    nombre: '',
    aPaterno: '',
    aMaterno: '',
    fechaNacimiento: '',
    contactoTelefonico: '',
    fechaRegistro: obtenerFechaLocalISO(),
    idTerapeuta: '',
    estado: true
};

/**
 * Módulo Pacientes (tabla unificada para los tres roles).
 *
 * Columnas: NOMBRE COMPLETO | EDAD | TELÉFONO | FECHA REGISTRO | TERAPEUTA | ACCIONES.
 * El estado se distingue por sección (ACTIVOS / DADOS DE BAJA), por eso no se repite un chip de estado.
 * Cada terapeuta tiene un color (chip y borde de fila) y la lista se agrupa por terapeuta asignado.
 * Permisos:
 *  - Administrador: alta, edición de TODOS los campos (incluida fechaRegistro), baja y reactivación.
 *  - Recepcionista: alta y edición sin campos vacíos; `idPaciente` y `fechaRegistro` bloqueados. Filtro por terapeuta.
 *  - Terapeuta: solo sus pacientes, con la fecha de su última cita agendada en lugar de la columna Terapeuta.
 */
export default function Pacientes() {
    const navigate = useNavigate();
    const usuario = getStoredUser();
    const rol = String(usuario?.rol || '').toLowerCase();
    const esAdmin = rol === 'administrador';
    const esRecepcionista = rol === 'recepcionista';
    const esTerapeuta = rol === 'terapeuta';
    const idTerapeutaSesion = Number(usuario?.perfil?.idTerapeuta);

    const [pacientes, setPacientes] = useState([]);
    const [terapeutas, setTerapeutas] = useState([]);
    const [citas, setCitas] = useState([]);
    const [busqueda, setBusqueda] = useState('');
    /** Aviso cuando se teclean números o caracteres especiales en la búsqueda (se descartan). */
    const [avisoBusqueda, setAvisoBusqueda] = useState(false);
    const [filtroTerapeuta, setFiltroTerapeuta] = useState('');
    const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });

    const [openModal, setOpenModal] = useState(false);
    const [editandoId, setEditandoId] = useState(null);
    const [form, setForm] = useState(estadoInicial);

    const cargarDatos = async () => {
        try {
            const [resPac, resTer, resCitas] = await Promise.all([
                fetch(`${API_URL}/pacientes`),
                fetch(`${API_URL}/terapeutas`),
                fetch(`${API_URL}/citas`)
            ]);
            if (resPac.ok) {
                const dataPac = await resPac.json();
                setPacientes(ordenarPorApellidos(dataPac));
            }
            if (resTer.ok) {
                const dataTer = await resTer.json();
                setTerapeutas(ordenarPorApellidos(dataTer));
            }
            if (resCitas.ok) {
                setCitas(await resCitas.json());
            }
        } catch (error) {
            console.error('Error al cargar pacientes:', error);
        }
    };

    useEffect(() => {
        cargarDatos();
    }, []);

    /** La columna "Última cita agendada" se muestra a Recepcionista y Terapeuta. */
    const muestraUltimaCita = esRecepcionista || esTerapeuta;

    /**
     * Fecha de la ÚLTIMA cita que se agendó para el paciente (la creada más recientemente, calculada en el
     * backend como `ultimaCitaAgendada`). Puede ser anterior o posterior a hoy; se marca si ya pasó o es próxima.
     */
    const celdaUltimaCita = (p) => {
        if (!p.ultimaCitaAgendada) return 'SIN CITAS';
        const futura = p.ultimaCitaAgendada >= obtenerFechaLocalISO();
        return (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <span>{p.ultimaCitaAgendada}</span>
                <Chip size="small" variant="outlined" color={futura ? 'primary' : 'default'} label={futura ? 'PRÓXIMA' : 'PASADA'} />
            </Stack>
        );
    };

    const abrirNuevo = () => {
        setEditandoId(null);
        setForm({ ...estadoInicial, fechaRegistro: obtenerFechaLocalISO() });
        setOpenModal(true);
    };

    const abrirEditar = (paciente) => {
        setEditandoId(paciente.idPaciente);
        setForm({
            nombre: (paciente.nombre || '').toUpperCase(),
            aPaterno: (paciente.aPaterno || '').toUpperCase(),
            aMaterno: (paciente.aMaterno || '').toUpperCase(),
            fechaNacimiento: paciente.fechaNacimiento ? String(paciente.fechaNacimiento).slice(0, 10) : '',
            contactoTelefonico: formatearTelefono(paciente.contactoTelefonico),
            fechaRegistro: String(paciente.fechaRegistro || obtenerFechaLocalISO()).slice(0, 10),
            idTerapeuta: paciente.idTerapeuta || '',
            estado: esActivoPaciente(paciente)
        });
        setOpenModal(true);
    };

    const handleGuardar = async (e) => {
        e.preventDefault();
        setMensaje({ tipo: '', texto: '' });

        if (!form.nombre.trim() || !form.aPaterno.trim() || !form.aMaterno.trim() || !form.fechaNacimiento || !form.idTerapeuta) {
            setMensaje({ tipo: 'error', texto: 'Todos los campos son obligatorios y no pueden quedar vacíos.' });
            return;
        }
        if (!esNombrePersonaValido(form.nombre) || !esNombrePersonaValido(form.aPaterno) || !esNombrePersonaValido(form.aMaterno)) {
            setMensaje({
                tipo: 'error',
                texto: 'Nombre y apellidos solo admiten letras, acentos y espacios (sin números ni caracteres especiales).'
            });
            return;
        }

        // Regla de negocio: solo pacientes de 3 a 17 años
        const edadCapturada = calcularEdad(form.fechaNacimiento, null);
        if (edadCapturada === null || edadCapturada < EDAD_MINIMA || edadCapturada > EDAD_MAXIMA) {
            setMensaje({
                tipo: 'error',
                texto: `El paciente debe tener entre ${EDAD_MINIMA} y ${EDAD_MAXIMA} años (edad calculada: ${edadCapturada ?? '—'}).`
            });
            return;
        }

        const telefonoLimpio = form.contactoTelefonico.replace(/\D/g, '');
        if (telefonoLimpio.length !== 10) {
            setMensaje({ tipo: 'error', texto: 'El teléfono debe tener exactamente 10 dígitos.' });
            return;
        }

        const url = editandoId ? `${API_URL}/pacientes/${editandoId}` : `${API_URL}/pacientes`;
        const method = editandoId ? 'PUT' : 'POST';

        const payload = {
            nombre: form.nombre.trim().toUpperCase(),
            aPaterno: form.aPaterno.trim().toUpperCase(),
            aMaterno: form.aMaterno.trim().toUpperCase(),
            fechaNacimiento: form.fechaNacimiento,
            contactoTelefonico: telefonoLimpio,
            idTerapeuta: Number(form.idTerapeuta),
            estado: Boolean(form.estado),
            activo: Boolean(form.estado)
        };

        // Regla de negocio: solo el Administrador captura/modifica fechaRegistro.
        // Para Recepcionista el backend asigna HOY al registrar y conserva la original al editar.
        if (esAdmin) {
            payload.fechaRegistro = form.fechaRegistro || obtenerFechaLocalISO();
        }

        try {
            const res = await fetch(url, {
                method,
                headers: apiHeaders(),
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            if (!res.ok) {
                setMensaje({ tipo: 'error', texto: data.error || 'Error al guardar el paciente' });
                return;
            }

            setMensaje({
                tipo: 'success',
                texto: editandoId ? 'Datos del paciente actualizados' : 'Paciente registrado correctamente'
            });
            setOpenModal(false);
            cargarDatos();
        } catch {
            setMensaje({ tipo: 'error', texto: 'Error de conexión con el servidor' });
        }
    };

    const handleEliminar = async (paciente) => {
        const confirmado = window.confirm(`¿Deseas dar de baja al paciente ${formatearNombre(paciente)}?`);
        if (!confirmado) return;

        setMensaje({ tipo: '', texto: '' });
        try {
            const res = await fetch(`${API_URL}/pacientes/${paciente.idPaciente}`, { method: 'DELETE', headers: apiHeaders() });
            const data = await res.json();

            if (!res.ok) {
                setMensaje({ tipo: 'error', texto: data.error || 'No se pudo dar de baja al paciente' });
                return;
            }

            setMensaje({ tipo: 'success', texto: 'Paciente dado de baja correctamente' });
            cargarDatos();
        } catch {
            setMensaje({ tipo: 'error', texto: 'Error de conexión al dar de baja al paciente' });
        }
    };

    const handleReactivar = async (paciente) => {
        const confirmado = window.confirm(`¿Deseas reactivar al paciente ${formatearNombre(paciente)}?`);
        if (!confirmado) return;

        setMensaje({ tipo: '', texto: '' });
        try {
            const res = await fetch(`${API_URL}/pacientes/${paciente.idPaciente}`, {
                method: 'PUT',
                headers: apiHeaders(),
                body: JSON.stringify({ estado: true, activo: true })
            });
            const data = await res.json();

            if (!res.ok) {
                setMensaje({ tipo: 'error', texto: data.error || 'No se pudo reactivar al paciente' });
                return;
            }

            setMensaje({ tipo: 'success', texto: 'Paciente reactivado correctamente' });
            cargarDatos();
        } catch {
            setMensaje({ tipo: 'error', texto: 'Error de conexión al reactivar al paciente' });
        }
    };

    const pacientesFiltrados = pacientes.filter((p) => {
        if (esTerapeuta && Number(p.idTerapeuta) !== idTerapeutaSesion) return false;
        if (!esTerapeuta && filtroTerapeuta && Number(p.idTerapeuta) !== Number(filtroTerapeuta)) return false;

        // Búsqueda SOLO por nombre: cada palabra tecleada debe aparecer en el nombre completo (sin importar acentos ni orden)
        const nombre = sinAcentos(formatearNombre(p));
        return sinAcentos(busqueda)
            .split(' ')
            .filter(Boolean)
            .every((palabra) => nombre.includes(palabra));
    });

    // Agrupa por terapeuta asignado (apellidos del terapeuta) y dentro del grupo por apellidos del paciente
    pacientesFiltrados.sort(
        (a, b) =>
            formatearNombre(a.terapeuta).localeCompare(formatearNombre(b.terapeuta), 'es') ||
            (a.aPaterno || '').localeCompare(b.aPaterno || '', 'es') ||
            (a.aMaterno || '').localeCompare(b.aMaterno || '', 'es') ||
            (a.nombre || '').localeCompare(b.nombre || '', 'es')
    );
    const pacientesActivos = pacientesFiltrados.filter(esActivoPaciente);
    const pacientesInactivos = pacientesFiltrados.filter((p) => !esActivoPaciente(p));
    const terapeutasActivos = terapeutas.filter((t) => t.activo !== false && t.activo !== 0);

    return (
        <PageCard
            title={esTerapeuta ? 'Mis Pacientes' : 'Catálogo de Pacientes'}
            secondary={
                <Stack direction="row" spacing={1}>
                    <Button
                        variant="outlined"
                        color="secondary"
                        startIcon={<IconClipboardCheck size={18} />}
                        onClick={() => navigate('/asistencias')}
                    >
                        Ver Asistencias
                    </Button>
                    {(esAdmin || esRecepcionista) && (
                        <Button variant="contained" startIcon={<IconPlus size={18} />} onClick={abrirNuevo}>
                            Nuevo Paciente
                        </Button>
                    )}
                    <Button variant="outlined" size="small" startIcon={<IconArrowLeft size={16} />} onClick={() => navigate('/')}>
                        Inicio
                    </Button>
                </Stack>
            }
        >
            {mensaje.texto && (
                <Alert severity={mensaje.tipo} sx={{ mb: 2 }} onClose={() => setMensaje({ tipo: '', texto: '' })}>
                    {mensaje.texto}
                </Alert>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3 }}>
                <TextField
                    fullWidth
                    size="small"
                    placeholder="Buscar paciente por nombre o apellidos"
                    value={busqueda}
                    onChange={(e) => {
                        const limpio = limpiarSoloNombre(e.target.value);
                        setAvisoBusqueda(limpio.replace(/\s/g, '') !== e.target.value.toUpperCase().replace(/\s/g, ''));
                        setBusqueda(limpio);
                    }}
                    error={avisoBusqueda}
                    helperText={avisoBusqueda ? 'La búsqueda es solo por nombre: no se admiten números ni caracteres especiales.' : ''}
                    inputProps={{ maxLength: 120 }}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <IconSearch size={18} />
                            </InputAdornment>
                        )
                    }}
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

            <Typography variant="h4" sx={{ mb: 2 }}>
                PACIENTES ACTIVOS
            </Typography>

            <TableContainer component={Paper} variant="outlined" sx={{ mb: 4 }}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>
                                <strong>NOMBRE COMPLETO</strong>
                            </TableCell>
                            <TableCell>
                                <strong>EDAD</strong>
                            </TableCell>
                            <TableCell>
                                <strong>TELÉFONO</strong>
                            </TableCell>
                            <TableCell>
                                <strong>FECHA REGISTRO</strong>
                            </TableCell>
                            {!esTerapeuta && (
                                <TableCell>
                                    <strong>TERAPEUTA</strong>
                                </TableCell>
                            )}
                            {muestraUltimaCita && (
                                <TableCell>
                                    <strong>ÚLTIMA CITA AGENDADA</strong>
                                </TableCell>
                            )}
                            {(esAdmin || esRecepcionista) && (
                                <TableCell align="center">
                                    <strong>ACCIONES</strong>
                                </TableCell>
                            )}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {pacientesActivos.map((p) => (
                            <TableRow key={p.idPaciente} {...filaEditable((esAdmin || esRecepcionista) && (() => abrirEditar(p)))}>
                                <TableCell>{formatearNombre(p)}</TableCell>
                                <TableCell>{`${calcularEdad(p.fechaNacimiento, p.edad)} AÑOS`}</TableCell>
                                <TableCell>{formatearTelefono(p.contactoTelefonico)}</TableCell>
                                <TableCell>{p.fechaRegistro ? String(p.fechaRegistro).slice(0, 10) : '—'}</TableCell>
                                {!esTerapeuta && <TableCell>{chipTerapeuta(p.terapeuta)}</TableCell>}
                                {muestraUltimaCita && <TableCell>{celdaUltimaCita(p)}</TableCell>}
                                {(esAdmin || esRecepcionista) && (
                                    <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                                        <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'center' }}>
                                            <Tooltip title="Modificar">
                                                <IconButton size="small" color="primary" onClick={() => abrirEditar(p)}>
                                                    <IconEdit size={18} />
                                                </IconButton>
                                            </Tooltip>
                                            <Tooltip title="Dar de baja">
                                                <IconButton size="small" color="error" onClick={() => handleEliminar(p)}>
                                                    <IconTrash size={18} />
                                                </IconButton>
                                            </Tooltip>
                                        </Stack>
                                    </TableCell>
                                )}
                            </TableRow>
                        ))}
                        {pacientesActivos.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={7} align="center">
                                    No se encontraron pacientes activos.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {!esTerapeuta && (
                <>
                    <Divider sx={{ my: 3 }} />
                    <Typography variant="h4" sx={{ mb: 2 }}>
                        PACIENTES DADOS DE BAJA
                    </Typography>
                    <TableContainer component={Paper} variant="outlined">
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell>
                                        <strong>NOMBRE COMPLETO</strong>
                                    </TableCell>
                                    <TableCell>
                                        <strong>EDAD</strong>
                                    </TableCell>
                                    <TableCell>
                                        <strong>TELÉFONO</strong>
                                    </TableCell>
                                    <TableCell>
                                        <strong>FECHA REGISTRO</strong>
                                    </TableCell>
                                    <TableCell>
                                        <strong>TERAPEUTA</strong>
                                    </TableCell>
                                    {muestraUltimaCita && (
                                        <TableCell>
                                            <strong>ÚLTIMA CITA AGENDADA</strong>
                                        </TableCell>
                                    )}
                                    <TableCell>
                                        <strong>FECHA DE BAJA</strong>
                                    </TableCell>
                                    <TableCell align="center">
                                        <strong>ACCIONES</strong>
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {pacientesInactivos.map((p) => (
                                    <TableRow key={p.idPaciente} {...filaEditable(esAdmin && (() => abrirEditar(p)), { opacity: 0.75 })}>
                                        <TableCell>{formatearNombre(p)}</TableCell>
                                        <TableCell>{`${calcularEdad(p.fechaNacimiento, p.edad)} AÑOS`}</TableCell>
                                        <TableCell>{formatearTelefono(p.contactoTelefonico)}</TableCell>
                                        <TableCell>{p.fechaRegistro ? String(p.fechaRegistro).slice(0, 10) : '—'}</TableCell>
                                        <TableCell>{chipTerapeuta(p.terapeuta)}</TableCell>
                                        {muestraUltimaCita && <TableCell>{celdaUltimaCita(p)}</TableCell>}
                                        <TableCell>{fechaBajaTexto(p.fechaBaja)}</TableCell>
                                        <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                                            {esAdmin && (
                                                <Tooltip title="Modificar">
                                                    <IconButton size="small" color="primary" onClick={() => abrirEditar(p)}>
                                                        <IconEdit size={18} />
                                                    </IconButton>
                                                </Tooltip>
                                            )}
                                            <Tooltip title="Reactivar">
                                                <IconButton color="success" size="small" onClick={() => handleReactivar(p)}>
                                                    <IconRefresh size={18} />
                                                </IconButton>
                                            </Tooltip>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {pacientesInactivos.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={8} align="center">
                                            No hay pacientes dados de baja.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </>
            )}

            {/* Modal Registrar / Editar Paciente */}
            <Dialog open={openModal} onClose={() => setOpenModal(false)} maxWidth="sm" fullWidth>
                <Box component="form" onSubmit={handleGuardar}>
                    <DialogTitle>{editandoId ? 'Actualizar Datos del Paciente' : 'Registrar Nuevo Paciente'}</DialogTitle>
                    <DialogContent dividers>
                        {/* Errores de validación visibles dentro del modal (no detrás de él) */}
                        {openModal && mensaje.tipo === 'error' && (
                            <Alert severity="error" sx={{ mb: 2 }}>
                                {mensaje.texto}
                            </Alert>
                        )}
                        <Grid container spacing={2} sx={{ mt: 0.5 }}>
                            {editandoId && (
                                <Grid size={{ xs: 12 }}>
                                    <TextField fullWidth disabled label="ID Paciente" value={editandoId} />
                                </Grid>
                            )}
                            <Grid size={{ xs: 12, sm: 4 }}>
                                <TextField
                                    fullWidth
                                    required
                                    label="Nombre(s)"
                                    inputProps={{ maxLength: 50 }}
                                    value={form.nombre}
                                    onChange={(e) => setForm({ ...form, nombre: limpiarSoloNombre(e.target.value) })}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 4 }}>
                                <TextField
                                    fullWidth
                                    required
                                    label="Apellido Paterno"
                                    inputProps={{ maxLength: 50 }}
                                    value={form.aPaterno}
                                    onChange={(e) => setForm({ ...form, aPaterno: limpiarSoloNombre(e.target.value) })}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 4 }}>
                                <TextField
                                    fullWidth
                                    required
                                    label="Apellido Materno"
                                    inputProps={{ maxLength: 50 }}
                                    value={form.aMaterno}
                                    onChange={(e) => setForm({ ...form, aMaterno: limpiarSoloNombre(e.target.value) })}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField
                                    fullWidth
                                    required
                                    type="date"
                                    label="Fecha de nacimiento"
                                    slotProps={{
                                        inputLabel: { shrink: true },
                                        input: { notched: true },
                                        htmlInput: limitesFechaNacimiento()
                                    }}
                                    value={form.fechaNacimiento}
                                    onChange={(e) => setForm({ ...form, fechaNacimiento: e.target.value })}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField
                                    fullWidth
                                    required
                                    label="Teléfono"
                                    inputProps={{ maxLength: 13 }}
                                    value={form.contactoTelefonico}
                                    onChange={(e) => setForm({ ...form, contactoTelefonico: formatearTelefono(e.target.value) })}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField
                                    fullWidth
                                    required
                                    type="date"
                                    label="Fecha de registro"
                                    slotProps={{ inputLabel: { shrink: true } }}
                                    disabled={!esAdmin}
                                    value={form.fechaRegistro || obtenerFechaLocalISO()}
                                    onChange={(e) => setForm({ ...form, fechaRegistro: e.target.value })}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField
                                    select
                                    fullWidth
                                    required
                                    label="Terapeuta Asignado"
                                    value={form.idTerapeuta}
                                    onChange={(e) => setForm({ ...form, idTerapeuta: e.target.value })}
                                >
                                    <MenuItem value="" disabled>
                                        SELECCIONA UN TERAPEUTA
                                    </MenuItem>
                                    {terapeutasActivos.map((t) => (
                                        <MenuItem key={t.idTerapeuta} value={t.idTerapeuta}>
                                            {formatearNombre(t)}
                                        </MenuItem>
                                    ))}
                                </TextField>
                            </Grid>

                            {editandoId && (
                                <Grid size={{ xs: 12 }}>
                                    <FormControlLabel
                                        control={
                                            <Switch
                                                checked={Boolean(form.estado)}
                                                onChange={(e) => setForm({ ...form, estado: e.target.checked })}
                                            />
                                        }
                                        label="Paciente activo"
                                    />
                                </Grid>
                            )}
                        </Grid>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setOpenModal(false)}>Cancelar</Button>
                        <Button type="submit" variant="contained">
                            {editandoId ? 'Actualizar' : 'Registrar'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>
        </PageCard>
    );
}
