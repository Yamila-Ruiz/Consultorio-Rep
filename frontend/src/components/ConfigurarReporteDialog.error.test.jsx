import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfigurarReporteDialog from './ConfigurarReporteDialog.jsx';

/**
 * Integración ventana → generador real del reporte: si el backend responde con error,
 * la ventana muestra el mensaje y no se cierra (no se abre la impresión).
 */
describe('<ConfigurarReporteDialog /> con error del servidor', () => {
    it('muestra el error del backend y no cierra la ventana', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({ ok: false, json: async () => ({ error: 'No se pudieron obtener los datos del reporte.' }) }))
        );
        const onClose = vi.fn();
        render(<ConfigurarReporteDialog open onClose={onClose} />);

        await userEvent.click(screen.getByRole('button', { name: /Generar PDF/ }));

        expect(await screen.findByText('No se pudieron obtener los datos del reporte.')).toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: /Generar PDF/ })).toBeEnabled();
    });
});
