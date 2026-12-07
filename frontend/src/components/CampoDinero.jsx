import { InputAdornment, TextField } from '@mui/material';
import { errorMonto, formatearMonto, limpiarMonto } from '../utils/formato.js';

/**
 * Campo para capturar cantidades de dinero en todo el sistema (precio de servicio, pagos, multas).
 *
 * - Muestra el prefijo `$` y acepta solo dígitos y un punto decimal.
 * - Respeta el modelo de la base de datos `DECIMAL(10,2)`: máximo 8 dígitos enteros y 2 decimales.
 * - Al salir del campo da formato de 2 decimales ("350" → "350.00").
 * - Si el monto capturado es inválido se marca en rojo con el motivo.
 *
 * @param {{ value: string, onChange: (valor: string) => void, label: string, required?: boolean, helperText?: string }} props
 *   `onChange` recibe el texto ya limpio (no el evento). El resto de props se pasan al `TextField`.
 */
export default function CampoDinero({ value, onChange, label, required = true, helperText, ...resto }) {
    const error = value !== '' && value != null ? errorMonto(value, { requerido: required }) : '';
    return (
        <TextField
            fullWidth
            required={required}
            label={label}
            value={value ?? ''}
            onChange={(e) => onChange(limpiarMonto(e.target.value))}
            onBlur={() => !error && value && onChange(formatearMonto(value))}
            error={Boolean(error)}
            helperText={error || helperText || 'Máximo 8 dígitos enteros y 2 decimales.'}
            slotProps={{
                input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
                // Sin maxLength: el largo lo controla limpiarMonto (8 enteros + 2 decimales)
                htmlInput: { inputMode: 'decimal' }
            }}
            {...resto}
        />
    );
}
