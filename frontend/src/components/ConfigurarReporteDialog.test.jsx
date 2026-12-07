import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfigurarReporteDialog from './ConfigurarReporteDialog.jsx';
import { generarReportePdf } from '../utils/reportePdf.js';
import { ATAJOS } from '../views/modulos/ReporteCitas.jsx';

// Se sustituye la generación real (fetch + ventana de impresión) para probar solo la ventana de configuración
vi.mock('../utils/reportePdf.js', () => ({ generarReportePdf: vi.fn() }));

const botonGenerar = () => screen.getByRole('button', { name: /Generar PDF/ });
const cambiarFecha = (etiqueta, valor) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });

describe('<ConfigurarReporteDialog />', () => {
    beforeEach(() => vi.mocked(generarReportePdf).mockReset());

    it('inicia con el periodo "Este mes" y todas las secciones elegidas', () => {
        render(<ConfigurarReporteDialog open onClose={() => {}} />);
        const { desde, hasta } = ATAJOS[0].rango();
        expect(screen.getByLabelText('Desde')).toHaveValue(desde);
        expect(screen.getByLabelText('Hasta')).toHaveValue(hasta);
        expect(screen.getByRole('checkbox', { name: /^Ingresos/ })).toBeChecked();
        expect(screen.getByRole('checkbox', { name: /^Citas/ })).toBeChecked();
        expect(screen.getByRole('checkbox', { name: /^Carga de trabajo/ })).toBeChecked();
        expect(botonGenerar()).toBeEnabled();
    });

    it('no permite generar si "Hasta" no es posterior a "Desde"', () => {
        render(<ConfigurarReporteDialog open onClose={() => {}} />);
        cambiarFecha('Desde', '2026-12-10');
        cambiarFecha('Hasta', '2026-12-10');
        expect(screen.getByText('La fecha "Hasta" debe ser posterior a la fecha "Desde".')).toBeInTheDocument();
        expect(botonGenerar()).toBeDisabled();
    });

    it('no permite generar sin ninguna sección ni detalle', async () => {
        render(<ConfigurarReporteDialog open onClose={() => {}} />);
        for (const nombre of [/^Ingresos/, /^Citas/, /^Carga de trabajo/]) {
            await userEvent.click(screen.getByRole('checkbox', { name: nombre }));
        }
        expect(botonGenerar()).toBeDisabled();

        await userEvent.click(screen.getByRole('checkbox', { name: /Todas las citas del periodo/ }));
        expect(botonGenerar()).toBeEnabled();
    });

    it('oculta la agrupación de la gráfica si no se incluyen los ingresos', async () => {
        render(<ConfigurarReporteDialog open onClose={() => {}} />);
        expect(screen.getByText('Gráfica de ingresos por:')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('checkbox', { name: /^Ingresos/ }));
        expect(screen.queryByText('Gráfica de ingresos por:')).not.toBeInTheDocument();
    });

    it('genera el reporte con la configuración elegida y cierra la ventana', async () => {
        vi.mocked(generarReportePdf).mockResolvedValue();
        const onClose = vi.fn();
        render(<ConfigurarReporteDialog open onClose={onClose} />);

        cambiarFecha('Desde', '2026-01-01');
        cambiarFecha('Hasta', '2026-06-30');
        await userEvent.click(screen.getByRole('checkbox', { name: /^Carga de trabajo/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Meses' }));
        await userEvent.click(screen.getByRole('checkbox', { name: /Todos los pagos registrados/ }));
        await userEvent.click(botonGenerar());

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(generarReportePdf).toHaveBeenCalledWith({
            desde: '2026-01-01',
            hasta: '2026-06-30',
            agrupacion: 'MES',
            secciones: { ingresos: true, citas: true, carga: false },
            detallePagos: true,
            detalleCitas: false
        });
    });
});
