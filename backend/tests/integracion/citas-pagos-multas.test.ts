import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, crearPaciente, crearServicio, crearSlot, crearTerapeuta, fechaRelativa, limpiarBD, prisma, request } from '../helpers';

/**
 * Flujo completo de la agenda: agendar → confirmar → asistencia → cobro,
 * inasistencia → multa automática → cobro de la multa, cancelación → horario liberado.
 */
describe('Flujo de citas, pagos y multas', () => {
    let idTerapeuta: number;
    let idPaciente: number;
    let idServicio: number;

    beforeAll(async () => {
        await limpiarBD();
        idTerapeuta = (await crearTerapeuta()).idTerapeuta;
        idPaciente = (await crearPaciente(idTerapeuta)).idPaciente;
        idServicio = (await crearServicio(500)).idServicio;
    });
    afterAll(() => prisma.$disconnect());

    const agendar = (idSlot: number, paciente = idPaciente) =>
        request(app).post('/api/citas').send({ idPaciente: paciente, idServicio, idSlot, esPrimeraSesion: false });
    const cambiarEstado = (idCita: number, estado: string) => request(app).put(`/api/citas/${idCita}/estado`).send({ estado });

    describe('agendar', () => {
        it('agenda en un horario libre del terapeuta y lo marca ocupado', async () => {
            const slot = await crearSlot(idTerapeuta, 1);
            const res = await agendar(slot.idSlot);
            expect(res.status).toBe(201);
            expect(res.body.estado).toBe('AGENDADA');
            const enBD = await prisma.slotdisponibilidad.findUniqueOrThrow({ where: { idSlot: slot.idSlot } });
            expect(enBD.estado).toBe(false);
        });

        it('no permite dos citas del mismo paciente el mismo día', async () => {
            const otroSlot = await crearSlot(idTerapeuta, 1, 18);
            const res = await agendar(otroSlot.idSlot);
            expect(res.status).toBe(409);
            expect(res.body.error).toMatch(/ya tiene una cita/);
        });

        it('no permite ocupar un horario ya agendado', async () => {
            const otroPaciente = await crearPaciente(idTerapeuta, 'MARTA');
            const ocupado = await prisma.slotdisponibilidad.findFirstOrThrow({ where: { estado: false } });
            const res = await agendar(ocupado.idSlot, otroPaciente.idPaciente);
            expect(res.status).toBe(409);
        });

        it('solo agenda a partir del día siguiente', async () => {
            const hoy = await crearSlot(idTerapeuta, 0);
            const res = await agendar(hoy.idSlot);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(/día siguiente/);
        });

        it('exige que el horario sea del terapeuta asignado al paciente', async () => {
            const otro = await crearTerapeuta('CARLA');
            const slotAjeno = await crearSlot(otro.idTerapeuta, 2);
            const res = await agendar(slotAjeno.idSlot);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(/terapeuta asignado/);
        });

        it('valida los datos obligatorios', async () => {
            const res = await request(app).post('/api/citas').send({ idPaciente });
            expect(res.status).toBe(400);
        });
    });

    describe('estados, asistencia y cobro', () => {
        let idCita: number;

        beforeAll(async () => {
            const slot = await crearSlot(idTerapeuta, 3);
            idCita = (await agendar(slot.idSlot)).body.idCita;
        });

        it('solo registra asistencia de una cita CONFIRMADA', async () => {
            const res = await cambiarEstado(idCita, 'ATENDIDA');
            expect(res.status).toBe(409);
            expect(res.body.error).toMatch(/CONFIRMADA/);
        });

        it('confirma y registra la asistencia con su fecha y hora', async () => {
            expect((await cambiarEstado(idCita, 'CONFIRMADA')).status).toBe(200);
            const res = await cambiarEstado(idCita, 'ATENDIDA');
            expect(res.status).toBe(200);
            expect(res.body.estado).toBe('ATENDIDA');
            expect(res.body.fechaAtencion).toBeTruthy();
        });

        it('no permite cambiar una cita en estado final', async () => {
            expect((await cambiarEstado(idCita, 'CANCELADA')).status).toBe(409);
        });

        it('rechaza un estado inexistente', async () => {
            expect((await cambiarEstado(idCita, 'PERDIDA')).status).toBe(400);
        });

        it('cobra la cita con el costo del servicio y no permite cobrarla dos veces', async () => {
            const pago = await request(app).post('/api/pagos').send({ idCita, metodoPago: 'TARJETA DE DEBITO' });
            expect(pago.status).toBe(201);
            expect(Number(pago.body.monto)).toBe(500);
            expect(pago.body.metodo).toBe('TARJETA DE DEBITO');

            const duplicado = await request(app).post('/api/pagos').send({ idCita, metodoPago: 'EFECTIVO' });
            expect(duplicado.status).toBe(409);
        });

        it('rechaza un método de pago inválido', async () => {
            const res = await request(app).post('/api/pagos').send({ idCita, metodoPago: 'CHEQUE' });
            expect(res.status).toBe(400);
        });
    });

    describe('inasistencia y multas', () => {
        let idCita: number;

        beforeAll(async () => {
            const slot = await crearSlot(idTerapeuta, 4);
            idCita = (await agendar(slot.idSlot)).body.idCita;
        });

        it('una INASISTENCIA desde AGENDADA genera una multa PENDIENTE de $200', async () => {
            const res = await cambiarEstado(idCita, 'INASISTENCIA');
            expect(res.status).toBe(200);
            expect(res.body.multaGenerada).toBe(true);

            const multas = await prisma.multa.findMany({ where: { idCita } });
            expect(multas).toHaveLength(1);
            expect(multas[0].estado).toBe('PENDIENTE');
            expect(Number(multas[0].monto)).toBe(200);
        });

        it('no se puede cobrar como pago normal una cita con inasistencia', async () => {
            const res = await request(app).post('/api/pagos').send({ idCita, metodoPago: 'EFECTIVO' });
            expect(res.status).toBe(400);
        });

        it('no permite registrar una segunda multa para la misma cita', async () => {
            const res = await request(app).post('/api/multas').send({ idCita });
            expect(res.status).toBe(409);
        });

        it('cobra la multa y la registra también en pagos', async () => {
            const multa = await prisma.multa.findFirstOrThrow({ where: { idCita } });
            const res = await request(app).put(`/api/multas/${multa.idMulta}/pagar`).send({ metodoPago: 'TRANSFERENCIA' });
            expect(res.status).toBe(200);
            expect(res.body.estado).toBe('PAGADA');

            const pago = await prisma.pago.findUniqueOrThrow({ where: { idPago: res.body.idPago } });
            expect(pago.idCita).toBeNull();
            expect(Number(pago.monto)).toBe(200);

            const otraVez = await request(app).put(`/api/multas/${multa.idMulta}/pagar`).send({ metodoPago: 'EFECTIVO' });
            expect(otraVez.status).toBe(409);
        });

        it('valida el monto de una multa capturada manualmente', async () => {
            const slot = await crearSlot(idTerapeuta, 5);
            const cita = (await agendar(slot.idSlot)).body.idCita;
            const invalida = await request(app).post('/api/multas').send({ idCita: cita, monto: '12.345' });
            expect(invalida.status).toBe(400);
            const valida = await request(app).post('/api/multas').send({ idCita: cita, monto: '150.00' });
            expect(valida.status).toBe(201);
            expect(Number(valida.body.monto)).toBe(150);
        });
    });

    describe('cancelación y reagendamiento', () => {
        it('cancelar libera el horario para otro paciente', async () => {
            const slot = await crearSlot(idTerapeuta, 6);
            const { idCita } = (await agendar(slot.idSlot)).body;
            expect((await cambiarEstado(idCita, 'CANCELADA')).status).toBe(200);

            const libre = await prisma.slotdisponibilidad.findUniqueOrThrow({ where: { idSlot: slot.idSlot } });
            expect(libre.estado).toBe(true);
            const disponibles = await request(app).get(
                `/api/slots?idTerapeuta=${idTerapeuta}&fecha=${fechaRelativa(6)}&soloDisponibles=true`
            );
            expect(disponibles.body.map((s: { idSlot: number }) => s.idSlot)).toContain(slot.idSlot);
        });

        it('reagendar mueve la cita al nuevo horario y libera el anterior', async () => {
            const original = await crearSlot(idTerapeuta, 7);
            const nuevo = await crearSlot(idTerapeuta, 8);
            const { idCita } = (await agendar(original.idSlot)).body;

            const res = await request(app).put(`/api/citas/${idCita}/reagendar`).send({ idSlot: nuevo.idSlot });
            expect(res.status).toBe(200);
            expect(res.body).toMatchObject({ estado: 'REAGENDADA', idSlot: nuevo.idSlot });

            const anterior = await prisma.slotdisponibilidad.findUniqueOrThrow({ where: { idSlot: original.idSlot } });
            const destino = await prisma.slotdisponibilidad.findUniqueOrThrow({ where: { idSlot: nuevo.idSlot } });
            expect(anterior.estado).toBe(true);
            expect(destino.estado).toBe(false);
        });
    });
});
