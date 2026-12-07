import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    Alert,
    Box,
    Button,
    Divider,
    FormControlLabel,
    IconButton,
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
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Grid from '@mui/material/Grid';
import { IconArrowLeft, IconEdit, IconRefresh, IconTrash, IconUserPlus } from '@tabler/icons-react';
import PageCard from '../../components/PageCard.jsx';
import { cumplePoliticaPassword, esNombrePersonaValido, limpiarSoloNombre, previewUsuario, usuarioEnEdicion } from '../../utils/formato.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const formatearNombre = (persona) => {
    if (!persona) return '—';
    return `${persona.nombre || ''} ${persona.aPaterno || ''} ${persona.aMaterno || ''}`.trim().toUpperCase();
};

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

/** Vista previa del usuario de acceso (`recep.<nombre>`); el definitivo lo asigna el backend. */
const generarUsuarioRecepcionista = (nombre) => previewUsuario('recep', nombre);

export default function Recepcionistas() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [recepcionistas, setRecepcionistas] = useState([]);
    const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });
    const [errorModal, setErrorModal] = useState('');

    const [openRegistro, setOpenRegistro] = useState(false);
    const [formReg, setFormReg] = useState({
        nombre: '',
        aPaterno: '',
        aMaterno: '',
        contactoTelefonico: '',
        contrasena: ''
    });

    const [openEditar, setOpenEditar] = useState(false);
    const [editItem, setEditItem] = useState(null);

    const cargarDatos = async () => {
        try {
            const res = await fetch(`${API_URL}/recepcionistas`);
            if (res.ok) {
                const data = await res.json();
                data.sort(
                    (a, b) =>
                        (a.aPaterno || '').localeCompare(b.aPaterno || '', 'es') ||
                        (a.aMaterno || '').localeCompare(b.aMaterno || '', 'es') ||
                        (a.nombre || '').localeCompare(b.nombre || '', 'es')
                );
                setRecepcionistas(data);
            }
        } catch (e) {
            console.error('Error al cargar recepcionistas:', e);
        }
    };

    useEffect(() => {
        cargarDatos();
    }, []);

    useEffect(() => {
        if (searchParams.get('nuevo') === '1') {
            setErrorModal('');
            setOpenRegistro(true);
            setSearchParams({});
        }
    }, [searchParams, setSearchParams]);

    const handleRegistrar = async (e) => {
        e.preventDefault();
        setMensaje({ tipo: '', texto: '' });
        setErrorModal('');

        if (!formReg.nombre.trim() || !formReg.aPaterno.trim() || !formReg.aMaterno.trim() || !formReg.contrasena.trim()) {
            setErrorModal('No se permiten campos vacíos.');
            return;
        }
        if (!esNombrePersonaValido(formReg.nombre) || !esNombrePersonaValido(formReg.aPaterno) || !esNombrePersonaValido(formReg.aMaterno)) {
            setErrorModal('Nombre y apellidos solo pueden contener letras (no se permiten números).');
            return;
        }
        if (!/[A-ZÁÉÍÓÚÑ]/.test(formReg.contrasena)) {
            setErrorModal('La contraseña debe incluir al menos una letra MAYÚSCULA.');
            return;
        }
        if (!cumplePoliticaPassword(formReg.contrasena)) {
            setErrorModal('La contraseña debe incluir al menos una letra MAYÚSCULA y 2 números.');
            return;
        }

        const telefonoLimpio = formReg.contactoTelefonico.replace(/\D/g, '');
        if (telefonoLimpio.length !== 10) {
            setErrorModal('El teléfono debe tener exactamente 10 dígitos.');
            return;
        }

        const usuarioGenerado = generarUsuarioRecepcionista(formReg.nombre);

        try {
            const res = await fetch(`${API_URL}/auth/registro`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    rol: 'RECEPCIONISTA',
                    nombreUsuario: usuarioGenerado,
                    nombre: formReg.nombre.trim().toUpperCase(),
                    aPaterno: formReg.aPaterno.trim().toUpperCase(),
                    aMaterno: formReg.aMaterno.trim().toUpperCase(),
                    contactoTelefonico: telefonoLimpio,
                    contrasena: formReg.contrasena
                })
            });
            const data = await res.json();
            if (!res.ok) {
                setErrorModal(data.error || 'No se pudo registrar la recepcionista');
                return;
            }

            setMensaje({
                tipo: 'success',
                texto: `Recepcionista registrada correctamente. Usuario asignado: ${data.nombreUsuario || usuarioGenerado}`
            });
            setErrorModal('');
            setOpenRegistro(false);
            setFormReg({ nombre: '', aPaterno: '', aMaterno: '', contactoTelefonico: '', contrasena: '' });
            cargarDatos();
        } catch {
            setErrorModal('Error de conexión con el servidor');
        }
    };

    const handleActualizar = async (e) => {
        e.preventDefault();
        setMensaje({ tipo: '', texto: '' });
        setErrorModal('');

        if (!editItem.nombre?.trim() || !editItem.aPaterno?.trim() || !editItem.aMaterno?.trim()) {
            setErrorModal('No puedes dejar ningún campo de nombre o apellidos en blanco.');
            return;
        }
        if (!esNombrePersonaValido(editItem.nombre) || !esNombrePersonaValido(editItem.aPaterno) || !esNombrePersonaValido(editItem.aMaterno)) {
            setErrorModal('Nombre y apellidos solo pueden contener letras (no se permiten números).');
            return;
        }

        const telefonoLimpio = (editItem.contactoTelefonico || '').replace(/\D/g, '');
        if (telefonoLimpio.length !== 10) {
            setErrorModal('El teléfono debe tener exactamente 10 dígitos.');
            return;
        }

        try {
            const res = await fetch(`${API_URL}/recepcionistas/${editItem.idRecepcionista}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nombre: editItem.nombre.trim().toUpperCase(),
                    aPaterno: editItem.aPaterno.trim().toUpperCase(),
                    aMaterno: editItem.aMaterno.trim().toUpperCase(),
                    contactoTelefonico: telefonoLimpio,
                    activo: Boolean(editItem.activo)
                })
            });
            const data = await res.json();
            if (!res.ok) {
                setErrorModal(data.error || 'Error al actualizar recepcionista');
                return;
            }

            setMensaje({ tipo: 'success', texto: 'Datos de la recepcionista actualizados.' });
            setErrorModal('');
            setOpenEditar(false);
            cargarDatos();
        } catch {
            setErrorModal('Error de conexión con el servidor');
        }
    };

    const handleDarDeBaja = async (item) => {
        if (!window.confirm(`¿Deseas dar de baja a ${formatearNombre(item)}?`)) return;
        try {
            const res = await fetch(`${API_URL}/recepcionistas/${item.idRecepcionista}`, { method: 'DELETE' });
            const data = await res.json();
            if (!res.ok) {
                setMensaje({ tipo: 'error', texto: data.error || 'No se pudo dar de baja' });
                return;
            }
            setMensaje({ tipo: 'success', texto: 'Recepcionista dada de baja correctamente.' });
            cargarDatos();
        } catch {
            setMensaje({ tipo: 'error', texto: 'Error de conexión con el servidor' });
        }
    };

    const handleReactivar = async (item) => {
        try {
            const res = await fetch(`${API_URL}/recepcionistas/${item.idRecepcionista}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ activo: true })
            });
            if (res.ok) {
                setMensaje({ tipo: 'success', texto: 'Recepcionista reactivada correctamente.' });
                cargarDatos();
            }
        } catch {
            setMensaje({ tipo: 'error', texto: 'Error de conexión con el servidor' });
        }
    };

    const activas = recepcionistas.filter((r) => Boolean(r.activo));
    const inactivas = recepcionistas.filter((r) => !Boolean(r.activo));

    return (
        <PageCard
            title="Catálogo de Recepcionistas"
            secondary={
                <Stack direction="row" spacing={1}>
                    <Button
                        variant="contained"
                        startIcon={<IconUserPlus size={18} />}
                        onClick={() => {
                            setErrorModal('');
                            setOpenRegistro(true);
                        }}
                    >
                        Registrar Recepcionista
                    </Button>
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

            <Typography variant="h4" sx={{ mb: 2 }}>
                RECEPCIONISTAS ACTIVAS
            </Typography>
            <TableContainer component={Paper} variant="outlined" sx={{ mb: 4 }}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>
                                <strong>Código</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Nombre Completo</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Teléfono</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Usuario</strong>
                            </TableCell>
                            <TableCell align="right">
                                <strong>Acciones</strong>
                            </TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {activas.map((r) => (
                            <TableRow key={r.idRecepcionista}>
                                <TableCell>{`R-${r.idRecepcionista}`}</TableCell>
                                <TableCell>{formatearNombre(r)}</TableCell>
                                <TableCell>{formatearTelefono(r.contactoTelefonico)}</TableCell>
                                <TableCell className="texto-original">{r.usuario?.nombreUsuario || generarUsuarioRecepcionista(r.nombre)}</TableCell>
                                <TableCell align="right">
                                    <Tooltip title="Editar">
                                        <IconButton
                                            size="small"
                                            color="primary"
                                            onClick={() => {
                                                setErrorModal('');
                                                setEditItem({
                                                    ...r,
                                                    nombre: (r.nombre || '').toUpperCase(),
                                                    aPaterno: (r.aPaterno || '').toUpperCase(),
                                                    aMaterno: (r.aMaterno || '').toUpperCase(),
                                                    contactoTelefonico: formatearTelefono(r.contactoTelefonico)
                                                });
                                                setOpenEditar(true);
                                            }}
                                        >
                                            <IconEdit size={18} />
                                        </IconButton>
                                    </Tooltip>
                                    <Tooltip title="Dar de baja">
                                        <IconButton size="small" color="error" onClick={() => handleDarDeBaja(r)}>
                                            <IconTrash size={18} />
                                        </IconButton>
                                    </Tooltip>
                                </TableCell>
                            </TableRow>
                        ))}
                        {activas.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={5} align="center">
                                    No hay recepcionistas activas registradas.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            <Divider sx={{ my: 3 }} />

            <Typography variant="h4" sx={{ mb: 2 }}>
                RECEPCIONISTAS DADAS DE BAJA
            </Typography>
            <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>
                                <strong>Código</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Nombre Completo</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Teléfono</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Usuario</strong>
                            </TableCell>
                            <TableCell align="right">
                                <strong>Acciones</strong>
                            </TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {inactivas.map((r) => (
                            <TableRow key={r.idRecepcionista} sx={{ opacity: 0.75 }}>
                                <TableCell>{`R-${r.idRecepcionista}`}</TableCell>
                                <TableCell>{formatearNombre(r)}</TableCell>
                                <TableCell>{formatearTelefono(r.contactoTelefonico)}</TableCell>
                                <TableCell className="texto-original">{r.usuario?.nombreUsuario || '—'}</TableCell>
                                <TableCell align="right">
                                    <Tooltip title="Reactivar">
                                        <IconButton size="small" color="success" onClick={() => handleReactivar(r)}>
                                            <IconRefresh size={18} />
                                        </IconButton>
                                    </Tooltip>
                                </TableCell>
                            </TableRow>
                        ))}
                        {inactivas.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={5} align="center">
                                    No hay recepcionistas dadas de baja.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Modal Registrar Recepcionista */}
            <Dialog open={openRegistro} onClose={() => setOpenRegistro(false)} maxWidth="sm" fullWidth>
                <Box component="form" onSubmit={handleRegistrar}>
                    <DialogTitle>Registrar Nueva Recepcionista</DialogTitle>
                    <DialogContent dividers>
                        {errorModal && (
                            <Alert severity="error" sx={{ mb: 2 }}>
                                {errorModal}
                            </Alert>
                        )}
                        <Grid container spacing={2} sx={{ mt: 0.5 }}>
                            <Grid size={{ xs: 12, sm: 4 }}>
                                <TextField
                                    fullWidth
                                    required
                                    label="Nombre(s)"
                                    inputProps={{ maxLength: 100 }}
                                    value={formReg.nombre}
                                    onChange={(e) => setFormReg({ ...formReg, nombre: limpiarSoloNombre(e.target.value) })}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 4 }}>
                                <TextField
                                    fullWidth
                                    required
                                    label="Apellido Paterno"
                                    inputProps={{ maxLength: 100 }}
                                    value={formReg.aPaterno}
                                    onChange={(e) => setFormReg({ ...formReg, aPaterno: limpiarSoloNombre(e.target.value) })}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 4 }}>
                                <TextField
                                    fullWidth
                                    required
                                    label="Apellido Materno"
                                    inputProps={{ maxLength: 100 }}
                                    value={formReg.aMaterno}
                                    onChange={(e) => setFormReg({ ...formReg, aMaterno: limpiarSoloNombre(e.target.value) })}
                                />
                            </Grid>
                            <Grid size={{ xs: 12 }}>
                                <TextField
                                    fullWidth
                                    disabled
                                    label="Usuario asignado automáticamente"
                                    value={generarUsuarioRecepcionista(formReg.nombre) || 'recep.nombre'}
                                    helperText="Se asigna automáticamente al guardar"
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField
                                    fullWidth
                                    required
                                    label="Teléfono"
                                    inputProps={{ maxLength: 13 }}
                                    value={formReg.contactoTelefonico}
                                    onChange={(e) => setFormReg({ ...formReg, contactoTelefonico: formatearTelefono(e.target.value) })}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <TextField
                                    fullWidth
                                    required
                                    type="password"
                                    label="Contraseña"
                                    inputProps={{ maxLength: 30 }}
                                    error={Boolean(formReg.contrasena) && !cumplePoliticaPassword(formReg.contrasena)}
                                    helperText="Incluye al menos una letra mayúscula y dos números."
                                    value={formReg.contrasena}
                                    onChange={(e) => setFormReg({ ...formReg, contrasena: e.target.value })}
                                />
                            </Grid>
                        </Grid>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setOpenRegistro(false)}>Cancelar</Button>
                        <Button type="submit" variant="contained">
                            Guardar Recepcionista
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            {/* Modal Editar Recepcionista */}
            <Dialog open={openEditar} onClose={() => setOpenEditar(false)} maxWidth="sm" fullWidth>
                {editItem && (
                    <Box component="form" onSubmit={handleActualizar}>
                        <DialogTitle>Actualizar Recepcionista</DialogTitle>
                        <DialogContent dividers>
                            {errorModal && (
                                <Alert severity="error" sx={{ mb: 2 }}>
                                    {errorModal}
                                </Alert>
                            )}
                            <Stack spacing={2} sx={{ mt: 1 }}>
                                <TextField
                                    fullWidth
                                    required
                                    label="Nombre(s)"
                                    value={editItem.nombre || ''}
                                    onChange={(e) => setEditItem({ ...editItem, nombre: limpiarSoloNombre(e.target.value) })}
                                />
                                <TextField
                                    fullWidth
                                    required
                                    label="Apellido Paterno"
                                    value={editItem.aPaterno || ''}
                                    onChange={(e) => setEditItem({ ...editItem, aPaterno: limpiarSoloNombre(e.target.value) })}
                                />
                                <TextField
                                    fullWidth
                                    required
                                    label="Apellido Materno"
                                    value={editItem.aMaterno || ''}
                                    onChange={(e) => setEditItem({ ...editItem, aMaterno: limpiarSoloNombre(e.target.value) })}
                                />
                                <TextField
                                    fullWidth
                                    disabled
                                    label="Usuario (se actualiza automáticamente)"
                                    value={usuarioEnEdicion('recep', editItem.nombre, editItem.usuario?.nombreUsuario)}
                                    helperText="Se recalcula si cambias el nombre o el apellido paterno"
                                />
                                <TextField
                                    fullWidth
                                    required
                                    label="Teléfono"
                                    inputProps={{ maxLength: 13 }}
                                    value={editItem.contactoTelefonico || ''}
                                    onChange={(e) => setEditItem({ ...editItem, contactoTelefonico: formatearTelefono(e.target.value) })}
                                />
                                <FormControlLabel
                                    control={
                                        <Switch checked={Boolean(editItem.activo)} onChange={(e) => setEditItem({ ...editItem, activo: e.target.checked })} />
                                    }
                                    label="Recepcionista activa"
                                />
                            </Stack>
                        </DialogContent>
                        <DialogActions>
                            <Button onClick={() => setOpenEditar(false)}>Cancelar</Button>
                            <Button type="submit" variant="contained">
                                Actualizar
                            </Button>
                        </DialogActions>
                    </Box>
                )}
            </Dialog>
        </PageCard>
    );
}