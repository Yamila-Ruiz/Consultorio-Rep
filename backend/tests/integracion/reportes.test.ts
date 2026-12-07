import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
    app,
    crearPaciente,
    crearServicio,
    crearSlot,
    crearTerapeuta,
    fechaRelativa,
    fechaUTC,
    limpiarBD,
    prisma,
    request
} from '../helpers';

/**
 * Reportes estadísticos: validación del periodo ("Hasta" posterior a "Desde"), suma de ingresos
 * (incluidos los cobros de multa) y conteo de citas por terapeuta y estado.
 */
describe('API /api/reportes', () => {
    const desde = fechaRelativa(-10);
    const hasta = fechaRelativa(10);
    let ana: number;
    let beto: number;

    beforeAll(async () => {
        await limpiarBD();
        ana = (await crearTerapeuta('ANA')).idTerapeuta;
        beto = (await crearTerapeuta('BETO')).idTerapeuta;
        const servicio = await crearServicio(500);
        const pacienteAna = await crearPaciente(ana, 'LUIS');
        const otroAna = await crearPaciente(ana, 'MARTA');
        const pacienteBeto = await crearPaciente(beto, 'PEDRO');

        // Citas creadas directamente (con fechas pasadas, que la API no permite agendar)
        const cita = async (idTerapeuta: number, idPaciente: number, dias: number, estado: 'ATENDIDA' | 'INASISTENCIA' | 'CANCELADA') => {
            const slot = await crearSlot(idTerapeuta, dias);
            return prisma.cita.create({ data: { idPaciente, idServicio: servicio.idServicio, idSlot: slot.idSlot, estado } });
        };
        const c1 = await cita(ana, pacienteAna.idPaciente, -3, 'ATENDIDA');
        await cita(ana, otroAna.idPaciente, -2, 'ATENDIDA');
        const c3 = await cita(ana, pacienteAna.idPaciente, -1, 'INASISTENCIA');
        await cita(beto, pacienteBeto.idPaciente, -2, 'CANCELADA');
        await cita(ana, pacienteAna.idPaciente, -30, 'ATENDIDA'); // fuera del periodo

        // Ingresos: un pago de cita ($500) y un cobro de multa ($200), ambos de hoy
        await prisma.pago.create({ data: { fecha: fechaUTC(fechaRelativa(0)), metodo: 'EFECTIVO', monto: 500, idCita: c1.idCita } });
        const pagoMulta = await prisma.pago.create({ data: { fecha: fechaUTC(fechaRelativa(0)), metodo: 'TRANSFERENCIA', monto: 200 } });
        await prisma.multa.create({
            data: {
                idCita: c3.idCita,
                monto: 200,
                estado: 'PAGADA',
                fechaGeneracion: fechaUTC(fechaRelativa(-1)),
                idPago: pagoMulta.idPago
            }
        });
    });
    afterAll(() => prisma.$disconnect());

    describe('validación del periodo', () => {
        it.each(['/api/reportes/ingresos', '/api/reportes/citas'])('%s rechaza "Hasta" igual o anterior a "Desde"', async (ruta) => {
            const igual = await request(app).get(`${ruta}?desde=${desde}&hasta=${desde}`);
            const anterior = await request(app).get(`${ruta}?desde=${hasta}&hasta=${desde}`);
            expect(igual.status).toBe(400);
            expect(anterior.status).toBe(400);
            expect(igual.body.error).toMatch(/posterior/);
        });

        it.each(['/api/reportes/ingresos', '/api/reportes/citas'])('%s rechaza fechas inválidas', async (ruta) => {
            const res = await request(app).get(`${ruta}?desde=2026-02-31&hasta=${hasta}`);
            expect(res.status).toBe(400);
        });
    });

    it('suma los ingresos del periodo e identifica los cobros de multa', async () => {
        const res = await request(app).get(`/api/reportes/ingresos?desde=${desde}&hasta=${hasta}`);
        expect(res.status).toBe(200);
        expect(res.body.total).toBe(700);
        expect(res.body.cantidad).toBe(2);
        expect(res.body.pagos.filter((p: { esMulta: boolean }) => p.esMulta)).toHaveLength(1);
    });

    it('permite consultar los ingresos de un solo día con ?fecha=', async () => {
        const hoy = await request(app).get(`/api/reportes/ingresos?fecha=${fechaRelativa(0)}`);
        const ayer = await request(app).get(`/api/reportes/ingresos?fecha=${fechaRelativa(-1)}`);
        expect(hoy.body.total).toBe(700);
        expect(ayer.body.total).toBe(0);
    });

    it('cuenta las citas del periodo por terapeuta y por estado', async () => {
        const res = await request(app).get(`/api/reportes/citas?desde=${desde}&hasta=${hasta}`);
        expect(res.status).toBe(200);
        expect(res.body.total).toBe(4);
        expect(res.body.porEstado).toMatchObject({ ATENDIDA: 2, INASISTENCIA: 1, CANCELADA: 1 });

        const porId = Object.fromEntries(res.body.terapeutas.map((t: { idTerapeuta: number }) => [t.idTerapeuta, t]));
        expect(porId[ana].total).toBe(3);
        expect(porId[beto].total).toBe(1);
    });

    it('lista los pacientes activos con sus asistencias e inasistencias del periodo', async () => {
        const res = await request(app).get(`/api/reportes/citas?desde=${desde}&hasta=${hasta}`);
        const luis = res.body.pacientes.find((p: { nombre: string }) => p.nombre === 'LUIS');
        expect(luis).toMatchObject({ idTerapeuta: ana, atendidas: 1, inasistencias: 1 });
        expect(res.body.pacientes.filter((p: { idTerapeuta: number }) => p.idTerapeuta === ana)).toHaveLength(2);
    });

    it('devuelve el resumen del tablero', async () => {
        const res = await request(app).get('/api/reportes/resumen');
        expect(res.status).toBe(200);
        expect(res.body.pacientesActivos).toBe(3);
    });
});
