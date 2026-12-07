import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, limpiarBD, prisma, request } from '../helpers';

const TERAPEUTA = {
    rol: 'TERAPEUTA',
    nombre: 'María José',
    aPaterno: 'Núñez',
    aMaterno: 'Ruiz',
    contactoTelefonico: '(312)555-0101',
    especialidad: 'Psicología infantil',
    contrasena: 'Clave12'
};

describe('API /api/auth', () => {
    beforeAll(limpiarBD);
    afterAll(() => prisma.$disconnect());

    it('registra un terapeuta, normaliza sus datos y guarda la contraseña como hash', async () => {
        const res = await request(app).post('/api/auth/register').send(TERAPEUTA);
        expect(res.status).toBe(201);
        expect(res.body.nombreUsuario).toBe('ter.maria');

        const usuario = await prisma.usuario.findUnique({ where: { nombreUsuario: 'ter.maria' }, include: { terapeuta: true } });
        expect(usuario?.contrasena).toMatch(/^[a-f0-9]{64}$/);
        expect(usuario?.terapeuta).toMatchObject({ nombre: 'MARÍA JOSÉ', aPaterno: 'NÚÑEZ', contactoTelefonico: '3125550101' });
    });

    it('genera un nombre de usuario distinto si ya existe', async () => {
        const res = await request(app).post('/api/auth/register').send(TERAPEUTA);
        expect(res.status).toBe(201);
        expect(res.body.nombreUsuario).toBe('ter.maria.nunez');
    });

    it.each([
        ['nombre con números', { nombre: 'Ana2' }, /solo admiten letras/],
        ['apellido con caracteres especiales', { aPaterno: 'López!' }, /solo admiten letras/],
        ['teléfono incompleto', { contactoTelefonico: '31255' }, /10 dígitos/],
        ['especialidad con números', { especialidad: 'Terapia 1' }, /especialidad solo admite/],
        ['contraseña sin mayúscula', { contrasena: 'clave12' }, /MAYÚSCULA/],
        ['rol inválido', { rol: 'ADMINISTRADOR' }, /Rol inválido/]
    ])('rechaza el registro con %s', async (_caso, cambio, mensaje) => {
        const res = await request(app)
            .post('/api/auth/register')
            .send({ ...TERAPEUTA, ...cambio });
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(mensaje);
    });

    it('inicia sesión con credenciales correctas y devuelve el perfil', async () => {
        const res = await request(app).post('/api/auth/login').send({ nombreUsuario: 'TER.MARIA', contrasena: 'Clave12' });
        expect(res.status).toBe(200);
        expect(res.body.usuario).toMatchObject({ rol: 'terapeuta', etiquetaPerfil: 'TERAPEUTA MARÍA JOSÉ' });
    });

    it('rechaza una contraseña incorrecta sin revelar si el usuario existe', async () => {
        const mala = await request(app).post('/api/auth/login').send({ nombreUsuario: 'ter.maria', contrasena: 'clave12' });
        const inexistente = await request(app).post('/api/auth/login').send({ nombreUsuario: 'nadie', contrasena: 'Clave12' });
        expect(mala.status).toBe(401);
        expect(inexistente.status).toBe(401);
        expect(mala.body.error).toBe(inexistente.body.error);
    });

    it('bloquea el acceso de un terapeuta dado de baja', async () => {
        await prisma.terapeuta.updateMany({ where: { usuario: { nombreUsuario: 'ter.maria' } }, data: { activo: false } });
        const res = await request(app).post('/api/auth/login').send({ nombreUsuario: 'ter.maria', contrasena: 'Clave12' });
        expect(res.status).toBe(403);
    });

    it('cambia la contraseña solo si la actual es correcta', async () => {
        const usuario = await prisma.usuario.findUniqueOrThrow({ where: { nombreUsuario: 'ter.maria.nunez' } });
        const base = {
            idUsuario: usuario.idUsuario,
            contrasenaNueva: 'Nueva34',
            confirmarContrasena: 'Nueva34',
            confirmacionFinal: 'Nueva34'
        };

        const noCoinciden = await request(app)
            .put('/api/auth/cambiar-contrasena')
            .send({ ...base, contrasenaActual: 'Clave12', confirmacionFinal: 'Nueva35' });
        expect(noCoinciden.status).toBe(400);
        expect(noCoinciden.body.error).toMatch(/no coinciden/);

        const incorrecta = await request(app)
            .put('/api/auth/cambiar-contrasena')
            .send({ ...base, contrasenaActual: 'Otra99' });
        expect(incorrecta.status).toBe(401);

        const correcta = await request(app)
            .put('/api/auth/cambiar-contrasena')
            .send({ ...base, contrasenaActual: 'Clave12' });
        expect(correcta.status).toBe(200);

        const login = await request(app).post('/api/auth/login').send({ nombreUsuario: 'ter.maria.nunez', contrasena: 'Nueva34' });
        expect(login.status).toBe(200);
    });
});
