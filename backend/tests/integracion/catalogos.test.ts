import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, crearTerapeuta, limpiarBD, nacimientoConEdad, prisma, request } from '../helpers';

describe('API /api/servicios', () => {
    beforeAll(limpiarBD);
    afterAll(() => prisma.$disconnect());

    it('registra un servicio activo por defecto, en mayúsculas y con costo decimal', async () => {
        const res = await request(app)
            .post('/api/servicios')
            .send({ nombre: 'Terapia de lenguaje', descripcion: 'Sesión individual', costo: '450.50' });
        expect(res.status).toBe(201);
        expect(res.body).toMatchObject({ nombre: 'TERAPIA DE LENGUAJE', descripcion: 'SESIÓN INDIVIDUAL', activo: true });
        expect(Number(res.body.costo)).toBe(450.5);
    });

    it.each([
        ['nombre con números', { nombre: 'Terapia 60' }, /nombre del servicio/],
        ['descripción con caracteres especiales', { descripcion: 'Sesión #1' }, /descripción/],
        ['costo en cero', { costo: '0' }, /mayor a \$0\.00/],
        ['costo con tres decimales', { costo: '10.555' }, /2 decimales/],
        ['costo con más de 8 enteros', { costo: '123456789' }, /8 dígitos/]
    ])('rechaza un servicio con %s', async (_caso, cambio, mensaje) => {
        const res = await request(app)
            .post('/api/servicios')
            .send({ nombre: 'Valoración', descripcion: 'Primera vez', costo: '300', ...cambio });
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(mensaje);
    });

    it('lista los servicios con el alias precio', async () => {
        const res = await request(app).get('/api/servicios');
        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(1);
        expect(res.body[0].precio).toBe(res.body[0].costo);
    });

    it('actualiza y da de baja un servicio', async () => {
        const [servicio] = (await request(app).get('/api/servicios')).body;
        const editado = await request(app).put(`/api/servicios/${servicio.idServicio}`).send({ costo: '500' });
        expect(editado.status).toBe(200);
        expect(Number(editado.body.costo)).toBe(500);

        const baja = await request(app).delete(`/api/servicios/${servicio.idServicio}`);
        expect(baja.status).toBe(200);
        const enBD = await prisma.servicio.findUniqueOrThrow({ where: { idServicio: servicio.idServicio } });
        expect(enBD.activo).toBe(false);
    });
});

describe('API /api/pacientes', () => {
    let idTerapeuta: number;
    const paciente = () => ({
        nombre: 'Sofía',
        aPaterno: 'Martínez',
        aMaterno: 'Cruz',
        fechaNacimiento: nacimientoConEdad(7),
        contactoTelefonico: '3121112233',
        idTerapeuta
    });

    beforeAll(async () => {
        await limpiarBD();
        idTerapeuta = (await crearTerapeuta()).idTerapeuta;
    });

    it('registra un paciente de 3 a 17 años asignado a su terapeuta', async () => {
        const res = await request(app).post('/api/pacientes').set('x-rol', 'RECEPCIONISTA').send(paciente());
        expect(res.status).toBe(201);
        expect(res.body).toMatchObject({ nombre: 'SOFÍA', activo: true, idTerapeuta });
    });

    it.each([
        ['menor de 3 años', { fechaNacimiento: nacimientoConEdad(2) }, /entre 3 y 17 años/],
        ['mayor de 17 años', { fechaNacimiento: nacimientoConEdad(18) }, /entre 3 y 17 años/],
        ['nombre con números', { nombre: 'Sofía2' }, /solo admiten letras/],
        ['teléfono inválido', { contactoTelefonico: '123' }, /10 dígitos/]
    ])('rechaza un paciente %s', async (_caso, cambio, mensaje) => {
        const res = await request(app)
            .post('/api/pacientes')
            .send({ ...paciente(), ...cambio });
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(mensaje);
    });

    it('no permite que un terapeuta registre pacientes', async () => {
        const res = await request(app).post('/api/pacientes').set('x-rol', 'TERAPEUTA').send(paciente());
        expect(res.status).toBe(403);
    });

    it('no asigna pacientes a un terapeuta dado de baja', async () => {
        const inactivo = await crearTerapeuta('BETO');
        await prisma.terapeuta.update({ where: { idTerapeuta: inactivo.idTerapeuta }, data: { activo: false } });
        const res = await request(app)
            .post('/api/pacientes')
            .send({ ...paciente(), idTerapeuta: inactivo.idTerapeuta });
        expect(res.status).toBe(400);
    });
});
