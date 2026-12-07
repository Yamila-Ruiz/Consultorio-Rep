import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CampoDinero from './CampoDinero.jsx';

/** Envuelve el campo con estado real, como lo usan Servicios y Pagos. */
function Formulario({ inicial = '', onCambio = () => {} }) {
    const [monto, setMonto] = useState(inicial);
    return (
        <CampoDinero
            label="Costo"
            value={monto}
            onChange={(v) => {
                setMonto(v);
                onCambio(v);
            }}
        />
    );
}

describe('<CampoDinero />', () => {
    it('muestra el prefijo $ y la ayuda del formato', () => {
        render(<Formulario />);
        expect(screen.getByText('$')).toBeInTheDocument();
        expect(screen.getByText(/Máximo 8 dígitos enteros y 2 decimales/)).toBeInTheDocument();
    });

    it('ignora letras y símbolos y limita a 2 decimales', async () => {
        const onCambio = vi.fn();
        render(<Formulario onCambio={onCambio} />);
        const campo = screen.getByRole('textbox', { name: /Costo/ });
        await userEvent.type(campo, 'a1b2,5.678');
        expect(campo).toHaveValue('125.67');
        expect(onCambio).toHaveBeenLastCalledWith('125.67');
    });

    it('no acepta más de 8 dígitos enteros', async () => {
        render(<Formulario />);
        const campo = screen.getByRole('textbox', { name: /Costo/ });
        await userEvent.type(campo, '1234567899');
        expect(campo).toHaveValue('12345678');
    });

    it('da formato de 2 decimales al salir del campo', async () => {
        render(<Formulario />);
        const campo = screen.getByRole('textbox', { name: /Costo/ });
        await userEvent.type(campo, '350');
        await userEvent.tab();
        expect(campo).toHaveValue('350.00');
    });

    it('marca en rojo un monto de cero', async () => {
        render(<Formulario />);
        const campo = screen.getByRole('textbox', { name: /Costo/ });
        await userEvent.type(campo, '0');
        expect(campo).toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByText(/mayor a \$0\.00/)).toBeInTheDocument();
    });
});
