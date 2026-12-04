import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { CssBaseline, ThemeProvider } from '@mui/material';
import MainLayout from './layout/MainLayout.jsx';
import theme from './theme.js';
import { getStoredUser } from './utils/session.js';

const Login = lazy(() => import('./views/Login.jsx'));
const Inicio = lazy(() => import('./views/inicio/index.jsx'));
const InicioAdmin = lazy(() => import('./views/admin/InicioAdmin.jsx'));
const InicioTerapeuta = lazy(() => import('./views/terapeuta/InicioTerapeuta.jsx'));
const Citas = lazy(() => import('./views/modulos/Citas.jsx'));
const Pacientes = lazy(() => import('./views/modulos/Pacientes.jsx'));
const Servicios = lazy(() => import('./views/modulos/Servicios.jsx'));
const Pagos = lazy(() => import('./views/modulos/Pagos.jsx'));
const Multas = lazy(() => import('./views/modulos/Multas.jsx'));
const Facturacion = lazy(() => import('./views/modulos/Facturacion.jsx'));
const Terapeutas = lazy(() => import('./views/modulos/Terapeutas.jsx'));
const Recepcionistas = lazy(() => import('./views/modulos/Recepcionistas.jsx'));
const Reportes = lazy(() => import('./views/modulos/Reportes.jsx'));
const Asistencias = lazy(() => import('./views/modulos/Asistencias.jsx'));

const normalizarRol = (rol) => String(rol || '').toLowerCase();

function RutaProtegida() {
    return getStoredUser() ? <Outlet /> : <Navigate to="/pages/login" replace />;
}

function RutaPorRoles({ permitidos }) {
    const rol = normalizarRol(getStoredUser()?.rol);
    return permitidos.includes(rol) ? <Outlet /> : <Navigate to="/" replace />;
}

function InicioPorRol() {
    const rol = normalizarRol(getStoredUser()?.rol);
    if (rol === 'administrador') return <InicioAdmin />;
    if (rol === 'terapeuta') return <InicioTerapeuta />;
    return <Inicio />;
}

export default function App() {
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            <BrowserRouter>
                <Suspense fallback={null}>
                    <Routes>
                        <Route path="/pages/login" element={<Login />} />
                        <Route path="/" element={<RutaProtegida />}>
                            <Route element={<MainLayout />}>
                                <Route index element={<InicioPorRol />} />

                                {/* Compartidas entre Administrador, Recepcionista y Terapeuta */}
                                <Route element={<RutaPorRoles permitidos={['administrador', 'recepcionista', 'terapeuta']} />}>
                                    <Route path="pacientes" element={<Pacientes />} />
                                    <Route path="asistencias" element={<Asistencias />} />
                                </Route>

                                {/* Administrador y Recepcionista */}
                                <Route element={<RutaPorRoles permitidos={['administrador', 'recepcionista']} />}>
                                    <Route path="terapeutas" element={<Terapeutas />} />
                                    <Route path="servicios" element={<Servicios />} />
                                </Route>

                                {/* Exclusivas de Administrador */}
                                <Route element={<RutaPorRoles permitidos={['administrador']} />}>
                                    <Route path="reportes" element={<Reportes />} />
                                    <Route path="recepcionistas" element={<Recepcionistas />} />
                                </Route>

                                {/* Exclusivas de Recepcionista */}
                                <Route element={<RutaPorRoles permitidos={['recepcionista']} />}>
                                    <Route path="citas" element={<Citas />} />
                                    <Route path="pagos" element={<Pagos />} />
                                    <Route path="multas" element={<Multas />} />
                                    <Route path="facturacion" element={<Facturacion />} />
                                </Route>
                            </Route>
                        </Route>
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </Suspense>
            </BrowserRouter>
        </ThemeProvider>
    );
}