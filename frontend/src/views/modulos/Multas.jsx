import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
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
    Typography
} from '@mui/material';
import PageCard from '../../components/PageCard.jsx';
import { API_URL } from '../../utils/session.js';
import { METODOS_PAGO, nombreCompleto } from '../../utils/formato.js';

const COLOR_ESTADO = { PENDIENTE: 'warning', PAGADA: 'success', CANCELADA: 'default' };

/**
 * Módulo MULTAS (Recepción).
 * - Filtro por estado: TODAS | PENDIENTE | PAGADA | CANCELADA.
 * - Sumatoria de multas PENDIENTES (independiente del filtro, es el adeudo real).
 * - Acciones sobre pendientes: cobrar (cuadro de diálogo con los métodos de pago en lista) o cancelar.
 */
export default function Multas() {
    const [multas, setMultas] = useState([]);
    const [filtro, setFiltro] = useState('TODAS');
    const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });
    // Multa seleccionada para cobrar y método elegido en el cuadro de diálogo
    const [multaCobro, setMultaCobro] = useState(null);
    const [metodoPago, setMetodoPago] = useState('EFECTIVO');

    const cargar = useCallback(async () => {
        try {
            const res = await fetch(`${API_URL}/multas`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setMultas(Array.isArray(data) ? data : []);
        } catch {
            setMensaje({ tipo: 'error', texto: 'No se pudieron cargar las multas.' });
        }
    }, []);

    useEffect(() => {
        cargar();
    }, [cargar]);

    const visibles = useMemo(() => (filtro === 'TODAS' ? multas : multas.filter((m) => m.estado === filtro)), [multas, filtro]);
    const totalPendiente = useMemo(
        () => multas.filter((m) => m.estado === 'PENDIENTE').reduce((s, m) => s + Number(m.monto || 0), 0),
        [multas]
    );

    /** Abre el cuadro de diálogo de cobro de la multa. */
    const abrirCobro = (multa) => {
        setMetodoPago('EFECTIVO');
        setMultaCobro(multa);
    };

    /**
     * Ejecuta una acción sobre la multa.
     * @param {object} multa
     * @param {'pagar'|'cancelar'} accion
     * @param {string} [metodo] Método de pago elegido de la lista (solo para 'pagar').
     */
    const accionar = async (multa, accion, metodo) => {
        if (accion === 'cancelar' && !window.confirm('¿Cancelar esta multa?')) return;
        try {
            const res = await fetch(`${API_URL}/multas/${multa.idMulta}/${accion}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ metodoPago: metodo })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setMensaje({ tipo: 'success', texto: accion === 'pagar' ? `Multa cobrada (${metodo}).` : 'Multa cancelada.' });
            setMultaCobro(null);
            cargar();
        } catch (e) {
            setMensaje({ tipo: 'error', texto: e.message || 'No se pudo actualizar la multa.' });
        }
    };

    return (
        <PageCard title="Multas">
            {mensaje.texto && (
                <Alert severity={mensaje.tipo} sx={{ mb: 2 }} onClose={() => setMensaje({ tipo: '', texto: '' })}>
                    {mensaje.texto}
                </Alert>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', mb: 2 }}>
                <TextField select size="small" label="Estado" value={filtro} onChange={(e) => setFiltro(e.target.value)} sx={{ minWidth: 200 }}>
                    {['TODAS', 'PENDIENTE', 'PAGADA', 'CANCELADA'].map((e) => (
                        <MenuItem key={e} value={e}>
                            {e}
                        </MenuItem>
                    ))}
                </TextField>
                <Paper variant="outlined" sx={{ px: 2, py: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                        Total pendiente
                    </Typography>
                    <Typography variant="h3" color="warning.main">
                        ${totalPendiente.toFixed(2)}
                    </Typography>
                </Paper>
            </Stack>
            <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Generada</TableCell>
                            <TableCell>Paciente</TableCell>
                            <TableCell>Terapeuta</TableCell>
                            <TableCell>Fecha cita</TableCell>
                            <TableCell>Estado</TableCell>
                            <TableCell align="right">Monto</TableCell>
                            <TableCell align="center">Acciones</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {visibles.map((m) => (
                            <TableRow key={m.idMulta}>
                                <TableCell>{String(m.fechaGeneracion).slice(0, 10)}</TableCell>
                                <TableCell>{nombreCompleto(m.cita?.paciente)}</TableCell>
                                <TableCell>{nombreCompleto(m.cita?.slotdisponibilidad?.terapeuta)}</TableCell>
                                <TableCell>{String(m.cita?.slotdisponibilidad?.fecha || '').slice(0, 10)}</TableCell>
                                <TableCell>
                                    <Chip size="small" label={m.estado} color={COLOR_ESTADO[m.estado]} />
                                </TableCell>
                                <TableCell align="right">${Number(m.monto).toFixed(2)}</TableCell>
                                <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                                    {m.estado === 'PENDIENTE' && (
                                        <>
                                            <Button size="small" onClick={() => abrirCobro(m)}>
                                                Cobrar
                                            </Button>
                                            <Button size="small" color="error" onClick={() => accionar(m, 'cancelar')}>
                                                Cancelar
                                            </Button>
                                        </>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                        {!visibles.length && (
                            <TableRow>
                                <TableCell colSpan={7} align="center">
                                    No hay multas con ese estado.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Cobro de multa: método de pago seleccionable de una lista */}
            <Dialog open={Boolean(multaCobro)} onClose={() => setMultaCobro(null)} fullWidth maxWidth="xs">
                <DialogTitle>Cobrar multa</DialogTitle>
                <DialogContent dividers>
                    {multaCobro && (
                        <Stack spacing={2}>
                            <Typography variant="body2">
                                <strong>{nombreCompleto(multaCobro.cita?.paciente)}</strong> · cita del{' '}
                                {String(multaCobro.cita?.slotdisponibilidad?.fecha || '').slice(0, 10)}
                            </Typography>
                            <Typography variant="h3">${Number(multaCobro.monto).toFixed(2)}</Typography>
                            <TextField select fullWidth label="Método de pago" value={metodoPago} onChange={(e) => setMetodoPago(e.target.value)}>
                                {METODOS_PAGO.map((metodo) => (
                                    <MenuItem key={metodo} value={metodo}>
                                        {metodo}
                                    </MenuItem>
                                ))}
                            </TextField>
                        </Stack>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setMultaCobro(null)}>Cancelar</Button>
                    <Button variant="contained" onClick={() => accionar(multaCobro, 'pagar', metodoPago)}>
                        Cobrar
                    </Button>
                </DialogActions>
            </Dialog>
        </PageCard>
    );
}
