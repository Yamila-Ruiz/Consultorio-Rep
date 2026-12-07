import { useEffect, useState } from 'react';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    MenuItem,
    Stack,
    Switch,
    TextField,
    Typography
} from '@mui/material';
import { API_URL } from '../utils/session.js';
import {
    esNombreFacturacionValido,
    limpiarSoloNombre,
    METODOS_PAGO,
    nombreCompleto,
    obtenerUltimoNombreFacturacion
} from '../utils/formato.js';

/**
 * Modal de cobro de una cita concreta (botón "Registrar pago" de la agenda del Inicio de Recepción).
 *
 * El monto lo fija el backend con el costo del servicio de la cita; aquí solo se muestra.
 * Si se solicita factura, el nombre es obligatorio (solo el nombre, sin RFC) y se precarga con el
 * último nombre de facturación capturado.
 *
 * @param {{ open: boolean, cita: object|null, onClose: () => void, onGuardado: () => void }} props
 */
export default function RegistrarPagoDialog({ open, cita, onClose, onGuardado }) {
    const [metodo, setMetodo] = useState('EFECTIVO');
    const [facturacion, setFacturacion] = useState(false);
    const [nombreFacturacion, setNombreFacturacion] = useState('');
    const [error, setError] = useState('');
    const [guardando, setGuardando] = useState(false);

    // Reinicia el formulario cada vez que se abre y precarga el último nombre de facturación
    useEffect(() => {
        if (!open) return;
        setMetodo('EFECTIVO');
        setFacturacion(false);
        setError('');
        obtenerUltimoNombreFacturacion(API_URL).then(setNombreFacturacion);
    }, [open, cita?.idCita]);

    const guardar = async () => {
        if (facturacion && !esNombreFacturacionValido(nombreFacturacion)) {
            setError('El nombre de facturación solo admite letras, acentos y espacios (sin RFC, números ni caracteres especiales).');
            return;
        }
        setGuardando(true);
        setError('');
        try {
            const res = await fetch(`${API_URL}/pagos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    idCita: cita.idCita,
                    metodoPago: metodo,
                    facturacion,
                    nombreFacturacion: facturacion ? nombreFacturacion.trim() : null
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'No se pudo registrar el pago.');
            onGuardado?.();
            onClose();
        } catch (e) {
            setError(e.message);
        } finally {
            setGuardando(false);
        }
    };

    return (
        <Dialog open={open} onClose={() => !guardando && onClose()} fullWidth maxWidth="xs">
            <DialogTitle>Registrar pago</DialogTitle>
            <DialogContent dividers>
                {cita && (
                    <Stack spacing={2}>
                        {error && <Alert severity="error">{error}</Alert>}
                        <Typography variant="body2">
                            <strong>{nombreCompleto(cita.paciente)}</strong> · {cita.servicio?.nombre}
                        </Typography>
                        <Typography variant="h3">${Number(cita.servicio?.costo ?? cita.servicio?.precio ?? 0).toFixed(2)}</Typography>
                        <TextField select fullWidth label="Método de pago" value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                            {METODOS_PAGO.map((m) => (
                                <MenuItem key={m} value={m}>
                                    {m}
                                </MenuItem>
                            ))}
                        </TextField>
                        <FormControlLabel
                            control={<Switch checked={facturacion} onChange={(e) => setFacturacion(e.target.checked)} />}
                            label="¿Solicita factura?"
                        />
                        {facturacion && (
                            <TextField
                                required
                                fullWidth
                                label="Nombre de facturación"
                                inputProps={{ maxLength: 300 }}
                                value={nombreFacturacion}
                                onChange={(e) => setNombreFacturacion(limpiarSoloNombre(e.target.value))}
                            />
                        )}
                    </Stack>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={guardando}>
                    Cancelar
                </Button>
                <Button variant="contained" onClick={guardar} disabled={guardando || !cita}>
                    {guardando ? 'Guardando…' : 'Cobrar'}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
