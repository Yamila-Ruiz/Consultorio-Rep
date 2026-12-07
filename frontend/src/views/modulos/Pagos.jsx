import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Alert,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    FormControlLabel,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    Stack,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography
} from '@mui/material';
import PageCard from '../../components/PageCard.jsx';
import { citaDePago, esNombreFacturacionValido, metodoLegible, METODOS_PAGO, obtenerUltimoNombreFacturacion } from '../../utils/formato.js';
import { COLOR_MULTA, estiloFilaMulta } from '../../utils/colores.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
const nombre = (p) => `${p?.nombre || ''} ${p?.aPaterno || ''} ${p?.aMaterno || ''}`.trim().toUpperCase();

export default function Pagos() {
    const navigate = useNavigate();
    const [pagos, setPagos] = useState([]);
    const [citas, setCitas] = useState([]);
    const [busqueda, setBusqueda] = useState('');
    const [error, setError] = useState('');
    const [exito, setExito] = useState('');

    // Modal Agregar Pago
    const [modalAbierto, setModalAbierto] = useState(false);
    const [citaSeleccionada, setCitaSeleccionada] = useState('');
    const [montoManual, setMontoManual] = useState('');
    const [metodoPago, setMetodoPago] = useState('EFECTIVO');
    const [facturacion, setFacturacion] = useState(false);
    const [nombreFacturacion, setNombreFacturacion] = useState('');
    const [guardando, setGuardando] = useState(false);

    // Modal Agregar Multa
    const [modalMulta, setModalMulta] = useState(false);
    const [citaMulta, setCitaMulta] = useState('');
    const [montoMulta, setMontoMulta] = useState('200');
    const [guardandoMulta, setGuardandoMulta] = useState(false);

    const cargar = async () => {
        try {
            const [respuestaPagos, respuestaCitas] = await Promise.all([
                fetch(`${API_URL}/pagos`),
                fetch(`${API_URL}/citas`)
            ]);
            const [datosPagos, datosCitas] = await Promise.all([respuestaPagos.json(), respuestaCitas.json()]);
            if (!respuestaPagos.ok) throw new Error(datosPagos.error || 'No se pudieron cargar los pagos');
            if (!respuestaCitas.ok) throw new Error(datosCitas.error || 'No se pudieron cargar las citas');
            setPagos(Array.isArray(datosPagos) ? datosPagos : []);
            setCitas(Array.isArray(datosCitas) ? datosCitas : []);
            setError('');
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Error al cargar pagos y citas.');
        }
    };

    useEffect(() => {
        cargar();
    }, []);

    const filtrados = useMemo(
        () =>
            pagos.filter((p) => {
                const c = citaDePago(p) || {};
                const texto =
                    `${p.esMulta ? 'multa ' : ''}${nombre(c.paciente)} ${c.servicio?.nombre || ''} ${c.slotdisponibilidad?.terapeuta ? nombre(c.slotdisponibilidad.terapeuta) : ''} ${p.metodo || ''} ${p.nombreFacturacion || ''}`.toLowerCase();
                return texto.includes(busqueda.toLowerCase());
            }),
        [pagos, busqueda]
    );

    const total = filtrados.reduce((s, p) => s + Number(p.monto || 0), 0);

    // Permite seleccionar cualquier cita que aún no tenga pago (no solo las marcadas con asistencia)
    const citasSinPago = citas.filter((cita) => cita.estado !== 'CANCELADA' && !cita.pago);
    const citaActiva = citasSinPago.find((cita) => String(cita.idCita) === String(citaSeleccionada));

    const abrirRegistro = () => {
        setError('');
        setExito('');
        setCitaSeleccionada('');
        setMontoManual('');
        setMetodoPago('EFECTIVO');
        setFacturacion(false);
        // Se conserva el último nombre de facturación capturado
        obtenerUltimoNombreFacturacion(API_URL).then(setNombreFacturacion);
        setModalAbierto(true);
    };

    const handleSeleccionarCitaPago = (idCitaStr) => {
        setCitaSeleccionada(idCitaStr);
        const encontrada = citasSinPago.find((c) => String(c.idCita) === String(idCitaStr));
        if (encontrada) {
            setMontoManual(String(encontrada.servicio?.precio ?? encontrada.servicio?.costo ?? ''));
        }
    };

    const registrarPago = async () => {
        if (!citaActiva) {
            setError('Selecciona una cita para registrar el pago.');
            return;
        }
        if (facturacion && !esNombreFacturacionValido(nombreFacturacion)) {
            setError('Para solicitar factura captura solo el nombre (sin RFC ni números).');
            return;
        }

        setGuardando(true);
        setError('');
        try {
            const respuesta = await fetch(`${API_URL}/pagos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    idCita: citaActiva.idCita,
                    monto: Number(montoManual || citaActiva.servicio?.precio || citaActiva.servicio?.costo || 0),
                    metodo: metodoPago,
                    metodoPago,
                    facturacion,
                    nombreFacturacion: facturacion ? nombreFacturacion.trim().toUpperCase() : null
                })
            });
            const datos = await respuesta.json();
            if (!respuesta.ok) throw new Error(datos.error || 'No se pudo registrar el pago.');
            setModalAbierto(false);
            setExito('Pago registrado correctamente.');
            await cargar();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo registrar el pago.');
        } finally {
            setGuardando(false);
        }
    };

    const registrarMulta = async () => {
        if (!citaMulta || Number(montoMulta) <= 0) {
            setError('Selecciona una cita e indica un monto válido para la multa.');
            return;
        }
        setGuardandoMulta(true);
        setError('');
        try {
            const res = await fetch(`${API_URL}/multas`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    idCita: Number(citaMulta),
                    monto: Number(montoMulta)
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'No se pudo registrar la multa.');
            setModalMulta(false);
            setExito('Multa registrada correctamente.');
            await cargar();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo registrar la multa.');
        } finally {
            setGuardandoMulta(false);
        }
    };

    return (
        <PageCard
            title="Control de pagos"
            secondary={
                <Stack direction="row" spacing={1}>
                    <Button variant="contained" onClick={abrirRegistro}>
                        Agregar pago
                    </Button>
                    <Button
                        variant="outlined"
                        color="warning"
                        onClick={() => {
                            setError('');
                            setCitaMulta('');
                            setMontoMulta('200');
                            setModalMulta(true);
                        }}
                    >
                        Agregar multa
                    </Button>
                    <Button variant="outlined" onClick={() => navigate('/')}>
                        Inicio
                    </Button>
                </Stack>
            }
        >
            {error && (
                <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
                    {error}
                </Alert>
            )}
            {exito && (
                <Alert severity="success" sx={{ mb: 2 }} onClose={() => setExito('')}>
                    {exito}
                </Alert>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', mb: 2 }}>
                <TextField
                    size="small"
                    fullWidth
                    label="Buscar paciente, servicio, método o facturación"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                />
                <Paper variant="outlined" sx={{ p: 1.5, minWidth: 180 }}>
                    <Typography variant="caption" color="text.secondary">
                        Total filtrado
                    </Typography>
                    <Typography variant="h5" fontWeight={800}>
                        ${total.toFixed(2)}
                    </Typography>
                </Paper>
            </Stack>
            <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Fecha</TableCell>
                            <TableCell>Paciente</TableCell>
                            <TableCell>Terapeuta</TableCell>
                            <TableCell>Servicio</TableCell>
                            <TableCell>Método</TableCell>
                            <TableCell>Facturación</TableCell>
                            <TableCell align="right">Monto</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {filtrados.map((p) => (
                            // Los cobros de MULTA se pintan en naranja (ver COLOR_MULTA en utils/colores.js)
                            <TableRow key={p.idPago} sx={estiloFilaMulta(p)}>
                                <TableCell>{String(p.fecha).slice(0, 10)}</TableCell>
                                <TableCell>{nombre(citaDePago(p)?.paciente)}</TableCell>
                                <TableCell>{nombre(citaDePago(p)?.slotdisponibilidad?.terapeuta)}</TableCell>
                                <TableCell>
                                    {p.esMulta ? (
                                        <Chip
                                            size="small"
                                            label="MULTA"
                                            title={`Multa por la cita del ${String(citaDePago(p)?.slotdisponibilidad?.fecha || '').slice(0, 10)}`}
                                            sx={{ bgcolor: COLOR_MULTA.borde, color: '#fff', fontWeight: 700 }}
                                        />
                                    ) : (
                                        p.cita?.servicio?.nombre || '—'
                                    )}
                                </TableCell>
                                <TableCell>
                                    <Chip size="small" label={metodoLegible(p.metodo)} />
                                </TableCell>
                                <TableCell>
                                    {p.requiereFactura || p.facturacion ? `${p.nombreFacturacion || p.facturacionDetalle?.nombreFacturar || 'Sí'}` : 'No requiere'}
                                </TableCell>
                                <TableCell align="right">
                                    <strong>${Number(p.monto || 0).toFixed(2)}</strong>
                                </TableCell>
                            </TableRow>
                        ))}
                        {!filtrados.length && (
                            <TableRow>
                                <TableCell colSpan={7} align="center">
                                    No hay pagos que coincidan con la búsqueda.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Modal Agregar Pago */}
            <Dialog open={modalAbierto} onClose={() => !guardando && setModalAbierto(false)} fullWidth maxWidth="sm">
                <DialogTitle>Registrar pago</DialogTitle>
                <DialogContent>
                    <Stack spacing={2} sx={{ pt: 1 }}>
                        {error && <Alert severity="error">{error}</Alert>}
                        <FormControl fullWidth required>
                            <InputLabel id="cita-pago-label">Cita</InputLabel>
                            <Select
                                labelId="cita-pago-label"
                                label="Cita"
                                value={citaSeleccionada}
                                onChange={(e) => handleSeleccionarCitaPago(e.target.value)}
                            >
                                {citasSinPago.map((cita) => (
                                    <MenuItem key={cita.idCita} value={String(cita.idCita)}>
                                        {`${nombre(cita.paciente)} · ${cita.servicio?.nombre || 'Servicio'} · ${String(cita.slotdisponibilidad?.fecha || '').slice(0, 10)} (${cita.estado}) · $${Number(cita.servicio?.precio ?? cita.servicio?.costo ?? 0).toFixed(2)}`}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        <TextField
                            fullWidth
                            type="number"
                            label="Monto a pagar"
                            inputProps={{ min: 0.01, step: 0.01 }}
                            value={montoManual}
                            onChange={(e) => setMontoManual(e.target.value)}
                        />
                        <FormControl fullWidth>
                            <InputLabel id="metodo-pago-label">Método de pago</InputLabel>
                            <Select
                                labelId="metodo-pago-label"
                                label="Método de pago"
                                value={metodoPago}
                                onChange={(e) => setMetodoPago(e.target.value)}
                            >
                                {METODOS_PAGO.map((m) => (
                                    <MenuItem key={m} value={m}>
                                        {m}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        <FormControlLabel
                            control={<Switch checked={facturacion} onChange={(e) => setFacturacion(e.target.checked)} />}
                            label="¿Solicita factura?"
                        />
                        {facturacion && (
                            <>
                                <TextField
                                    required
                                    fullWidth
                                    label="Nombre de facturación"
                                    value={nombreFacturacion}
                                    helperText="Solo el nombre, sin RFC ni otros datos"
                                    inputProps={{ maxLength: 300 }}
                                    onChange={(e) => setNombreFacturacion(e.target.value.toUpperCase())}
                                />
                            </>
                        )}
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setModalAbierto(false)} disabled={guardando}>
                        Cancelar
                    </Button>
                    <Button variant="contained" onClick={registrarPago} disabled={guardando}>
                        {guardando ? 'Guardando…' : 'Guardar pago'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Modal Agregar Multa */}
            <Dialog open={modalMulta} onClose={() => !guardandoMulta && setModalMulta(false)} fullWidth maxWidth="sm">
                <DialogTitle>Agregar multa</DialogTitle>
                <DialogContent>
                    <Stack spacing={2} sx={{ pt: 1 }}>
                        <FormControl fullWidth required>
                            <InputLabel>Cita relacionada</InputLabel>
                            <Select label="Cita relacionada" value={citaMulta} onChange={(e) => setCitaMulta(e.target.value)}>
                                {citas.map((cita) => (
                                    <MenuItem key={cita.idCita} value={String(cita.idCita)}>
                                        {`${nombre(cita.paciente)} · ${String(cita.slotdisponibilidad?.fecha || '').slice(0, 10)} · ${cita.estado}`}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        <TextField
                            fullWidth
                            required
                            type="number"
                            label="Monto de la multa"
                            inputProps={{ min: 1, step: 0.01 }}
                            value={montoMulta}
                            onChange={(e) => setMontoMulta(e.target.value)}
                        />
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setModalMulta(false)} disabled={guardandoMulta}>
                        Cancelar
                    </Button>
                    <Button variant="contained" color="warning" onClick={registrarMulta} disabled={guardandoMulta}>
                        {guardandoMulta ? 'Guardando…' : 'Registrar multa'}
                    </Button>
                </DialogActions>
            </Dialog>
        </PageCard>
    );
}