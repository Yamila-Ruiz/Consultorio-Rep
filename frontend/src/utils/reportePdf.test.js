import { describe, expect, it, vi } from 'vitest';
import { agruparIngresos, fechaLarga, generarReportePdf, grupoDeFecha } from './reportePdf.js';

describe('agrupación de ingresos', () => {
    it('fechaLarga escribe la fecha en el formato del reporte', () => {
        expect(fechaLarga('2026-12-06')).toBe('06 DE DICIEMBRE DE 2026');
    });

    it('grupoDeFecha agrupa por semana (inicia en lunes), mes y año', () => {
        // 2026-12-06 es domingo: pertenece a la semana del lunes 30 de noviembre
        expect(grupoDeFecha('2026-12-06', 'SEMANA')).toMatchObject({
            clave: '2026-11-30',
            texto: 'LA SEMANA DEL 30 DE NOVIEMBRE AL 6 DE DICIEMBRE'
        });
        expect(grupoDeFecha('2026-12-07', 'SEMANA').clave).toBe('2026-12-07');
        expect(grupoDeFecha('2026-12-06', 'MES')).toMatchObject({ clave: '2026-12', etiqueta: 'DIC 2026' });
        expect(grupoDeFecha('2026-12-06', 'AÑO')).toMatchObject({ clave: '2026', texto: 'EL AÑO 2026' });
    });

    it('suma servicios y multas por grupo e incluye los meses sin ingresos', () => {
        const pagos = [
            { fecha: '2026-01-15T00:00:00.000Z', monto: '500.00', esMulta: false },
            { fecha: '2026-01-20T00:00:00.000Z', monto: '250.50', esMulta: false },
            { fecha: '2026-03-02T00:00:00.000Z', monto: '200.00', esMulta: true }
        ];
        const barras = agruparIngresos(pagos, '2026-01-01', '2026-03-31', 'MES');
        expect(barras.map((b) => b.clave)).toEqual(['2026-01', '2026-02', '2026-03']);
        expect(barras.map((b) => b.segmentos.map((s) => s.valor))).toEqual([
            [750.5, 0],
            [0, 0],
            [0, 200]
        ]);
    });

    it('sin periodo ni pagos no genera barras', () => {
        expect(agruparIngresos([], '', '', 'MES')).toEqual([]);
    });
});

describe('generarReportePdf', () => {
    /** Respuestas simuladas del backend según la ruta consultada. */
    const simularAPI = () => {
        const datos = {
            '/pagos': [
                {
                    idPago: 1,
                    fecha: '2026-11-10',
                    monto: '500.00',
                    metodo: 'EFECTIVO',
                    esMulta: false,
                    cita: { servicio: { nombre: 'Terapia' } }
                },
                { idPago: 2, fecha: '2026-11-12', monto: '200.00', metodo: 'TRANSFERENCIA', esMulta: true },
                { idPago: 3, fecha: '2026-10-01', monto: '999.00', metodo: 'EFECTIVO', esMulta: false }
            ],
            '/reportes/citas': {
                total: 2,
                porEstado: { ATENDIDA: 1, INASISTENCIA: 1, CANCELADA: 0 },
                terapeutas: [
                    {
                        idTerapeuta: 1,
                        nombre: 'ANA',
                        aPaterno: 'LOPEZ',
                        aMaterno: 'DIAZ',
                        total: 2,
                        porEstado: { ATENDIDA: 1, INASISTENCIA: 1 }
                    }
                ],
                pacientes: [{ idPaciente: 1, nombre: 'LUIS', idTerapeuta: 1, atendidas: 1, inasistencias: 1 }]
            }
        };
        const fetch = vi.fn(async (url) => {
            const ruta = Object.keys(datos).find((r) => new URL(url).pathname.endsWith(r));
            return { ok: Boolean(ruta), json: async () => (ruta ? datos[ruta] : { error: 'Ruta no encontrada' }) };
        });
        vi.stubGlobal('fetch', fetch);
        return fetch;
    };

    /** Captura el HTML que se manda a imprimir en el iframe oculto, sin abrir el diálogo real. */
    const capturarImpresion = () => {
        const impreso = { html: '', titulo: '' };
        const appendOriginal = document.body.appendChild.bind(document.body);
        vi.spyOn(document.body, 'appendChild').mockImplementation((nodo) => {
            const resultado = appendOriginal(nodo);
            if (nodo.tagName === 'IFRAME') {
                // jsdom no descarga imágenes: se da el logo por cargado para que se imprima de inmediato
                Object.defineProperty(nodo.contentWindow.HTMLImageElement.prototype, 'complete', { get: () => true });
                nodo.contentWindow.focus = () => {};
                nodo.contentWindow.print = () => {
                    impreso.html = nodo.contentWindow.document.documentElement.outerHTML;
                    impreso.titulo = document.title;
                };
            }
            return resultado;
        });
        return impreso;
    };

    it('consulta solo los datos necesarios y arma el reporte del periodo', async () => {
        const fetch = simularAPI();
        const impreso = capturarImpresion();
        document.title = 'Consultorio';

        await generarReportePdf({
            desde: '2026-11-01',
            hasta: '2026-11-30',
            agrupacion: 'SEMANA',
            secciones: { ingresos: true, citas: true, carga: false },
            detallePagos: false,
            detalleCitas: false
        });

        const rutas = fetch.mock.calls.map(([u]) => new URL(u).pathname + new URL(u).search);
        expect(rutas.some((r) => r.endsWith('/pagos'))).toBe(true);
        expect(rutas.some((r) => r.includes('/reportes/citas?desde=2026-11-01&hasta=2026-11-30'))).toBe(true);
        expect(rutas.some((r) => r.endsWith('/citas'))).toBe(false);

        expect(impreso.titulo).toBe('Reporte_Consultorio_2026-11-01_al_2026-11-30');
        expect(impreso.html).toContain('PERIODO: DEL 01 DE NOVIEMBRE DE 2026 AL 30 DE NOVIEMBRE DE 2026');
        // Solo cuenta los pagos dentro del periodo (el de octubre queda fuera)
        expect(impreso.html).toContain('SE REGISTRARON 2 PAGOS, LA MAYORÍA DE TERAPIA');
        expect(impreso.html).toContain('$700.00');
        expect(impreso.html).toContain('CORRESPONDE A 1 MULTA COBRADA');
        expect(impreso.html).toContain('SE REGISTRARON 2 CITAS EN EL PERIODO');
        // Pie de página: solo el aviso del consultorio y el número de página
        expect(impreso.html).toContain("@bottom-left { content: '© Consultorio Eli Ruiz & Cía.'");
        expect(impreso.html).toContain('counter(page)');
        expect(impreso.html).not.toContain('counter(pages)');
        // Al terminar se restaura el título y se elimina el iframe
        expect(document.title).toBe('Consultorio');
        expect(document.querySelector('iframe')).toBeNull();
    });

    it('propaga el error si el backend falla', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({ ok: false, json: async () => ({ error: 'La fecha "Hasta" debe ser posterior a la fecha "Desde".' }) }))
        );
        await expect(
            generarReportePdf({
                desde: '2026-11-30',
                hasta: '2026-11-01',
                agrupacion: 'MES',
                secciones: { ingresos: false, citas: true, carga: false },
                detallePagos: false,
                detalleCitas: false
            })
        ).rejects.toThrow(/posterior/);
    });
});
