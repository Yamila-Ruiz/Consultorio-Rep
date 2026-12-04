import { useEffect, useMemo, useState } from 'react';
import { Alert, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import PageCard from '../../components/PageCard.jsx';
import { API_URL } from '../../utils/session.js';
import { metodoLegible, nombreCompleto } from '../../utils/formato.js';

/**
 * Módulo FACTURACIÓN (Recepción): consulta y búsqueda de los pagos que solicitaron factura
 * (`pago.facturacion = true`, nombre fiscal en la tabla `facturacion`).
 */
export default function Facturacion() {
    const [pagos, setPagos] = useState([]);
    const [busqueda, setBusqueda] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        fetch(`${API_URL}/pagos`)
            .then((r) => r.json())
            .then((data) => setPagos(Array.isArray(data) ? data.filter((p) => p.facturacion) : []))
            .catch(() => setError('No se pudieron cargar los pagos con facturación.'));
    }, []);

    const filtrados = useMemo(() => {
        const q = busqueda.toLowerCase();
        return pagos.filter((p) =>
            `${p.nombreFacturacion || ''} ${nombreCompleto(p.cita?.paciente)} ${String(p.fecha).slice(0, 10)}`.toLowerCase().includes(q)
        );
    }, [pagos, busqueda]);

    return (
        <PageCard title="Facturación">
            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}
            <TextField
                fullWidth
                size="small"
                label="Buscar por nombre fiscal, paciente o fecha"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                sx={{ mb: 2 }}
            />
            <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Pago</TableCell>
                            <TableCell>Fecha</TableCell>
                            <TableCell>Nombre a facturar</TableCell>
                            <TableCell>Paciente</TableCell>
                            <TableCell>Servicio</TableCell>
                            <TableCell>Método</TableCell>
                            <TableCell align="right">Monto</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {filtrados.map((p) => (
                            <TableRow key={p.idPago}>
                                <TableCell>{p.idPago}</TableCell>
                                <TableCell>{String(p.fecha).slice(0, 10)}</TableCell>
                                <TableCell>{p.nombreFacturacion || '—'}</TableCell>
                                <TableCell>{nombreCompleto(p.cita?.paciente)}</TableCell>
                                <TableCell>{p.cita?.servicio?.nombre}</TableCell>
                                <TableCell>{metodoLegible(p.metodo)}</TableCell>
                                <TableCell align="right">${Number(p.monto).toFixed(2)}</TableCell>
                            </TableRow>
                        ))}
                        {!filtrados.length && (
                            <TableRow>
                                <TableCell colSpan={7} align="center">
                                    No hay pagos con facturación.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
        </PageCard>
    );
}
