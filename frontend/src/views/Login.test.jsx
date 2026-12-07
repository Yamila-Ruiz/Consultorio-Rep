import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Login from './Login.jsx';

/** Monta el Login dentro de un router con una ruta "/" de destino. */
const montar = () =>
    render(
        <MemoryRouter initialEntries={['/login']}>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/" element={<p>PANEL PRINCIPAL</p>} />
            </Routes>
        </MemoryRouter>
    );

/** Simula la respuesta del backend a POST /auth/login. */
const respuesta = (ok, cuerpo) => vi.fn().mockResolvedValue({ ok, json: () => Promise.resolve(cuerpo) });

const ingresar = async (usuario, contrasena) => {
    if (usuario) await userEvent.type(screen.getByLabelText('Nombre de usuario'), usuario);
    if (contrasena) await userEvent.type(screen.getByLabelText('Contraseña'), contrasena);
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
};

describe('<Login />', () => {
    it('pide usuario y contraseña antes de llamar al servidor', async () => {
        const fetch = respuesta(true, {});
        vi.stubGlobal('fetch', fetch);
        montar();
        await ingresar('', '');
        expect(screen.getByText('Debes ingresar usuario y contraseña')).toBeInTheDocument();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('inicia sesión, guarda el usuario y entra al panel', async () => {
        const fetch = respuesta(true, { usuario: { idUsuario: 1, nombreUsuario: 'recep.laura', rol: 'RECEPCIONISTA', perfil: {} } });
        vi.stubGlobal('fetch', fetch);
        montar();
        await ingresar(' recep.laura ', 'Clave12');

        expect(await screen.findByText('PANEL PRINCIPAL')).toBeInTheDocument();
        const [url, opciones] = fetch.mock.calls[0];
        expect(url).toMatch(/\/auth\/login$/);
        expect(JSON.parse(opciones.body)).toEqual({ nombreUsuario: 'recep.laura', contrasena: 'Clave12' });
        expect(JSON.parse(localStorage.getItem('usuario'))).toMatchObject({ nombreUsuario: 'recep.laura', rol: 'recepcionista' });
    });

    it('muestra el error del servidor con credenciales incorrectas', async () => {
        vi.stubGlobal('fetch', respuesta(false, { error: 'Usuario o contraseña incorrectos' }));
        montar();
        await ingresar('recep.laura', 'mala');
        expect(await screen.findByText('Usuario o contraseña incorrectos')).toBeInTheDocument();
        expect(localStorage.getItem('usuario')).toBeNull();
    });

    it('avisa si el servidor no responde', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
        vi.spyOn(console, 'error').mockImplementation(() => {});
        montar();
        await ingresar('recep.laura', 'Clave12');
        expect(await screen.findByText(/No se pudo conectar con el servidor/)).toBeInTheDocument();
    });

    it('permite mostrar u ocultar la contraseña', async () => {
        montar();
        const campo = screen.getByLabelText('Contraseña');
        expect(campo).toHaveAttribute('type', 'password');
        await userEvent.click(screen.getByRole('button', { name: /mostrar u ocultar contraseña/ }));
        expect(campo).toHaveAttribute('type', 'text');
    });
});
