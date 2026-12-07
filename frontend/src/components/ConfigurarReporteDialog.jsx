import { useState } from 'react';
import {
    Alert,
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    FormControlLabel,
    FormGroup,
    Stack,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Typography
} from '@mui/material';
import { IconFileTypePdf } from '@tabler/icons-react';
import { errorPeriodo, sumarDiasISO } from '../utils/formato.js';
import { generarReportePdf } from '../utils/reportePdf.js';
import { ATAJOS } from '../views/modulos/ReporteCitas.jsx';

/** Secciones del reporte que se pueden incluir. */
const SECCIONES = [
    { clave: 'ingresos', etiqueta: 'Ingresos', detalle: 'Total, servicio más frecuente, multas y gráfica' },
    { clave: 'citas', etiqueta: 'Citas', detalle: 'Total de citas y porcentaje de cada terapeuta (gráfica)' },
    { clave: 'carga', etiqueta: 'Carga de trabajo', detalle: 'Terapeuta con más pacientes, con más citas y % de asistencia' }
];

/**
 * Ventana "Configurar reporte": permite elegir el periodo, las secciones (una o varias), si se agrega el detalle
 * de TODOS los pagos y/o TODAS las citas del periodo, y la agrupación de la gráfica de ingresos.
 * Al confirmar genera el reporte con el formato del consultorio y abre el diálogo para guardarlo como PDF.
 *
 * @param {{ open: boolean, onClose: () => void }} props
 */
export default function ConfigurarReporteDialog({ open, onClose }) {
    const [periodo, setPeriodo] = useState(() => ATAJOS[0].rango());
    const [secciones, setSecciones] = useState({ ingresos: true, citas: true, carga: true });
    const [detallePagos, setDetallePagos] = useState(false);
    const [detalleCitas, setDetalleCitas] = useState(false);
    const [agrupacion, setAgrupacion] = useState('SEMANA');
    const [generando, setGenerando] = useState(false);
    const [error, setError] = useState('');

    const problemaPeriodo =
        !periodo.desde || !periodo.hasta ? 'Indica las fechas del periodo.' : errorPeriodo(periodo.desde, periodo.hasta);
    const nadaElegido = !Object.values(secciones).some(Boolean) && !detallePagos && !detalleCitas;

    const generar = async () => {
        setError('');
        if (problemaPeriodo) return setError(problemaPeriodo);
        if (nadaElegido) return setError('Elige al menos una sección o un detalle para el reporte.');
        setGenerando(true);
        try {
            await generarReportePdf({ ...periodo, agrupacion, secciones, detallePagos, detalleCitas });
            onClose();
        } catch (e) {
            setError(e.message || 'No se pudo generar el reporte.');
        } finally {
            setGenerando(false);
        }
    };

    return (
        <Dialog open={open} onClose={generando ? undefined : onClose} maxWidth="sm" fullWidth>
            <DialogTitle>Configurar reporte</DialogTitle>
            <DialogContent dividers>
                <Stack spacing={2.5}>
                    {/* Periodo */}
                    <Stack spacing={1.25}>
                        <Typography variant="subtitle1" fontWeight={700}>
                            Periodo
                        </Typography>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                            <TextField
                                size="small"
                                type="date"
                                label="Desde"
                                value={periodo.desde}
                                onChange={(e) => setPeriodo((p) => ({ ...p, desde: e.target.value }))}
                                slotProps={{
                                    inputLabel: { shrink: true },
                                    htmlInput: { max: sumarDiasISO(periodo.hasta, -1) || undefined }
                                }}
                            />
                            <TextField
                                size="small"
                                type="date"
                                label="Hasta"
                                value={periodo.hasta}
                                onChange={(e) => setPeriodo((p) => ({ ...p, hasta: e.target.value }))}
                                error={Boolean(periodo.desde && periodo.hasta && problemaPeriodo)}
                                helperText={periodo.desde && periodo.hasta ? problemaPeriodo : ''}
                                slotProps={{
                                    inputLabel: { shrink: true },
                                    htmlInput: { min: sumarDiasISO(periodo.desde, 1) || undefined }
                                }}
                            />
                        </Stack>
                        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
                            {ATAJOS.map((a) => {
                                const r = a.rango();
                                const activo = r.desde === periodo.desde && r.hasta === periodo.hasta;
                                return (
                                    <Button
                                        key={a.etiqueta}
                                        size="small"
                                        variant={activo ? 'contained' : 'outlined'}
                                        onClick={() => setPeriodo(r)}
                                    >
                                        {a.etiqueta}
                                    </Button>
                                );
                            })}
                        </Stack>
                    </Stack>

                    <Divider />

                    {/* Secciones */}
                    <Stack spacing={0.5}>
                        <Typography variant="subtitle1" fontWeight={700}>
                            Secciones del reporte
                        </Typography>
                        <FormGroup>
                            {SECCIONES.map((s) => (
                                <FormControlLabel
                                    key={s.clave}
                                    control={
                                        <Checkbox
                                            checked={secciones[s.clave]}
                                            onChange={(e) => setSecciones((prev) => ({ ...prev, [s.clave]: e.target.checked }))}
                                        />
                                    }
                                    label={
                                        <span>
                                            {s.etiqueta}
                                            <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                                {s.detalle}
                                            </Typography>
                                        </span>
                                    }
                                />
                            ))}
                        </FormGroup>
                        {secciones.ingresos && (
                            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', pl: 4, pt: 0.5 }}>
                                <Typography variant="body2">Gráfica de ingresos por:</Typography>
                                <ToggleButtonGroup
                                    size="small"
                                    exclusive
                                    color="primary"
                                    value={agrupacion}
                                    onChange={(_e, v) => v && setAgrupacion(v)}
                                >
                                    <ToggleButton value="SEMANA">Semanas</ToggleButton>
                                    <ToggleButton value="MES">Meses</ToggleButton>
                                    <ToggleButton value="AÑO">Años</ToggleButton>
                                </ToggleButtonGroup>
                            </Stack>
                        )}
                    </Stack>

                    <Divider />

                    {/* Detalle */}
                    <Stack spacing={0.5}>
                        <Typography variant="subtitle1" fontWeight={700}>
                            Detalle (tablas al final del reporte)
                        </Typography>
                        <FormGroup>
                            <FormControlLabel
                                control={<Checkbox checked={detallePagos} onChange={(e) => setDetallePagos(e.target.checked)} />}
                                label="Todos los pagos registrados del periodo"
                            />
                            <FormControlLabel
                                control={<Checkbox checked={detalleCitas} onChange={(e) => setDetalleCitas(e.target.checked)} />}
                                label="Todas las citas del periodo"
                            />
                        </FormGroup>
                    </Stack>

                    <Alert severity="info">
                        Al generar se abrirá la ventana de impresión: elige <strong>Guardar como PDF</strong> como destino.
                    </Alert>
                    {error && <Alert severity="error">{error}</Alert>}
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={generando}>
                    Cancelar
                </Button>
                <Button
                    variant="contained"
                    startIcon={<IconFileTypePdf size={18} />}
                    onClick={generar}
                    disabled={generando || Boolean(problemaPeriodo) || nadaElegido}
                >
                    {generando ? 'Generando…' : 'Generar PDF'}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
