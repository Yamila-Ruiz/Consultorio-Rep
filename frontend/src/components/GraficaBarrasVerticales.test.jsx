import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import GraficaBarrasVerticales from './GraficaBarrasVerticales.jsx';
import { formatoMoneda } from '../utils/formato.js';

const datos = [
    {
        clave: '2026-11',
        etiqueta: 'NOV 2026',
        segmentos: [
            { nombre: 'Servicios', valor: 1000, color: '#257de0' },
            { nombre: 'Multas', valor: 200, color: '#ef6c00' }
        ]
    },
    {
        clave: '2026-12',
        etiqueta: 'DIC 2026',
        segmentos: [
            { nombre: 'Servicios', valor: 500, color: '#257de0' },
            { nombre: 'Multas', valor: 0, color: '#ef6c00' }
        ]
    }
];

describe('<GraficaBarrasVerticales />', () => {
    it('dibuja una barra por grupo con su etiqueta y el total apilado', () => {
        render(<GraficaBarrasVerticales datos={datos} formato={formatoMoneda} />);
        expect(screen.getByText('NOV 2026')).toBeInTheDocument();
        expect(screen.getByText('DIC 2026')).toBeInTheDocument();
        expect(screen.getByText('$1,200.00')).toBeInTheDocument();
        expect(screen.getByText('$500.00')).toBeInTheDocument();
    });

    it('muestra la leyenda de los segmentos', () => {
        render(
            <GraficaBarrasVerticales
                datos={datos}
                leyenda={[
                    { nombre: 'Servicios', color: '#257de0' },
                    { nombre: 'Multas', color: '#ef6c00' }
                ]}
            />
        );
        expect(screen.getByText('Servicios')).toBeInTheDocument();
        expect(screen.getByText('Multas')).toBeInTheDocument();
    });

    it('muestra el mensaje de vacío cuando no hay datos o todo vale cero', () => {
        const { rerender } = render(<GraficaBarrasVerticales datos={[]} vacio="Sin ingresos en el periodo." />);
        expect(screen.getByText('Sin ingresos en el periodo.')).toBeInTheDocument();
        rerender(
            <GraficaBarrasVerticales
                datos={[{ clave: 'x', etiqueta: 'X', segmentos: [{ nombre: 'Servicios', valor: 0, color: '#000' }] }]}
                vacio="Sin ingresos en el periodo."
            />
        );
        expect(screen.getByText('Sin ingresos en el periodo.')).toBeInTheDocument();
    });
});
