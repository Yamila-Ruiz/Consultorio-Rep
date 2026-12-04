import { useState } from 'react';
import { Link as RouterLink, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
    Alert,
    AppBar,
    Avatar,
    Box,
    Breadcrumbs,
    Button,
    Card,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    Drawer,
    IconButton,
    Link,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Menu,
    MenuItem,
    Stack,
    TextField,
    Toolbar,
    Typography,
    useMediaQuery
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { API_URL, clearSession, getStoredUser } from '../utils/session.js';
import { cumplePoliticaPassword } from '../utils/formato.js';
import {
    IconAlertTriangle,
    IconCalendar,
    IconCash,
    IconChartBar,
    IconClipboardCheck,
    IconChevronDown,
    IconChevronRight,
    IconFileInvoice,
    IconHeartbeat,
    IconHome,
    IconKey,
    IconLogout,
    IconMenu2,
    IconUser,
    IconUserCheck,
    IconUsers,
    IconUserShield
} from '@tabler/icons-react';
import HomeIcon from '@mui/icons-material/Home';

const drawerWidth = 260;
const miniDrawerWidth = 72;

const menuPorRol = {
    administrador: [
        { title: 'Inicio', url: '/', icon: IconHome },
        { title: 'Reportes', url: '/reportes', icon: IconChartBar },
        { title: 'Terapeutas', url: '/terapeutas', icon: IconUserCheck },
        { title: 'Recepcionistas', url: '/recepcionistas', icon: IconUserShield },
        { title: 'Pacientes', url: '/pacientes', icon: IconUsers },
        { title: 'Servicios', url: '/servicios', icon: IconHeartbeat }
    ],
    recepcionista: [
        { title: 'Inicio', url: '/', icon: IconHome },
        { title: 'Citas', url: '/citas', icon: IconCalendar },
        { title: 'Pacientes', url: '/pacientes', icon: IconUsers },
        { title: 'Asistencias', url: '/asistencias', icon: IconClipboardCheck },
        { title: 'Servicios', url: '/servicios', icon: IconHeartbeat },
        { title: 'Pagos', url: '/pagos', icon: IconCash },
        { title: 'Multas', url: '/multas', icon: IconAlertTriangle },
        { title: 'Facturación', url: '/facturacion', icon: IconFileInvoice },
        { title: 'Terapeutas', url: '/terapeutas', icon: IconUserCheck }
    ],
    terapeuta: [
        { title: 'Inicio', url: '/', icon: IconHome },
        { title: 'Pacientes', url: '/pacientes', icon: IconUsers },
        { title: 'Asistencias', url: '/asistencias', icon: IconClipboardCheck }
    ]
};

function NavigationContent({ expanded, onNavigate, items }) {
    return (
        <Box component="nav" aria-label="Consultorio" sx={{ pt: 2, px: expanded ? 2 : 1 }}>
            {expanded && (
                <Typography
                    variant="caption"
                    sx={{ display: 'block', px: 0.75, pt: 1.25, pb: 1.5, color: 'text.primary', fontSize: '0.875rem', fontWeight: 500 }}
                >
                    Consultorio
                </Typography>
            )}
            <List disablePadding>
                {items.map(({ title, url, icon: Icon }) => (
                    <ListItemButton
                        key={url}
                        component={NavLink}
                        to={url}
                        end={url === '/'}
                        onClick={onNavigate}
                        sx={{
                            mb: 0.5,
                            py: 1.25,
                            justifyContent: expanded ? 'initial' : 'center',
                            px: expanded ? 2 : 1,
                            '&:hover': { color: 'secondary.main', backgroundColor: 'secondary.light' },
                            '&.active': {
                                color: 'secondary.dark',
                                backgroundColor: 'secondary.light',
                                '& .MuiListItemIcon-root': { color: 'secondary.dark' },
                                '& .MuiListItemText-primary': { fontWeight: 500 }
                            }
                        }}
                    >
                        <ListItemIcon
                            sx={{
                                minWidth: expanded ? 36 : 0,
                                justifyContent: 'center',
                                color: 'inherit'
                            }}
                        >
                            <Icon size={20} stroke={1.5} />
                        </ListItemIcon>
                        {expanded && <ListItemText primary={title} primaryTypographyProps={{ variant: 'body1' }} />}
                    </ListItemButton>
                ))}
            </List>
            <Divider sx={{ mt: 0.25, mb: 1.25 }} />
        </Box>
    );
}

function PageBreadcrumbs({ title }) {
    return (
        <Card sx={{ mb: 3, bgcolor: 'background.default' }}>
            <Box sx={{ p: 1.25, px: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                    <Typography variant="h4" sx={{ fontWeight: 500 }}>
                        {title}
                    </Typography>
                    <Breadcrumbs
                        aria-label="breadcrumb"
                        separator={<IconChevronRight stroke={1.5} size={16} />}
                        sx={{ '& .MuiBreadcrumbs-separator': { width: 16, mx: 0.75 } }}
                    >
                        <Link component={RouterLink} to="/" variant="h6" sx={{ display: 'flex', color: 'text.secondary' }}>
                            <HomeIcon sx={{ width: 16, height: 16, color: 'secondary.main' }} />
                        </Link>
                        <Typography variant="h6" sx={{ color: 'text.secondary' }}>
                            {title}
                        </Typography>
                    </Breadcrumbs>
                </Box>
            </Box>
        </Card>
    );
}

function Footer() {
    return (
        <Box sx={{ pt: 3, mt: 'auto' }}>
            <Typography variant="caption">© Consultorio Eli Ruiz &amp; Cía.</Typography>
        </Box>
    );
}

/**
 * Política de contraseñas (misma regla que el backend): al menos 1 MAYÚSCULA y 2 números.
 * Sensible a mayúsculas/minúsculas: el texto nunca se transforma.
 */
const validarSeguridadPassword = cumplePoliticaPassword;

export default function MainLayout() {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const usuario = getStoredUser();
    const rol = String(usuario?.rol || '').toLowerCase();
    const visibleMenuItems = menuPorRol[rol] || menuPorRol.recepcionista;

    const [expanded, setExpanded] = useState(true);
    const [mobileOpen, setMobileOpen] = useState(false);

    // Estados para menú Perfil (Terapeuta y Recepcionista)
    const [anchorPerfil, setAnchorPerfil] = useState(null);
    const [openCambiarPass, setOpenCambiarPass] = useState(false);
    const [passActual, setPassActual] = useState('');
    const [passNueva, setPassNueva] = useState('');
    const [passConfirmar, setPassConfirmar] = useState('');
    const [errorPass, setErrorPass] = useState('');
    const [exitoPass, setExitoPass] = useState('');

    // Segundo cuadro de confirmación antes de guardar la contraseña
    const [openConfirmarDoble, setOpenConfirmarDoble] = useState(false);
    const [passReingreso, setPassReingreso] = useState('');
    const [errorDoble, setErrorDoble] = useState('');
    const [guardandoPass, setGuardandoPass] = useState(false);

    const currentPage = visibleMenuItems.find((item) => item.url === pathname)?.title || 'Inicio';
    const esTerapeutaORecep = rol === 'terapeuta' || rol === 'recepcionista';

    /**
     * Etiqueta del menú Perfil: ROL + nombre con el que se registró, en MAYÚSCULAS (ej. "RECEPCIONISTA LAURA").
     * El usuario de acceso (`recep.laura`) NO se muestra aquí. Se calcula también en el cliente para
     * sesiones abiertas antes de que el backend enviara `etiquetaPerfil`.
     */
    const nombreUsuarioMostrar =
        usuario?.etiquetaPerfil ||
        `${rol.toUpperCase()} ${String(usuario?.perfil?.nombre || '').toUpperCase()}`.replace(/\s+/g, ' ').trim() ||
        'PERFIL';

    const closeMobileDrawer = () => setMobileOpen(false);
    const toggleDrawer = () => {
        if (isMobile) setMobileOpen((open) => !open);
        else setExpanded((open) => !open);
    };

    const handleLogout = () => {
        setAnchorPerfil(null);
        clearSession();
        navigate('/pages/login', { replace: true });
    };

    const abrirDialogoPassword = () => {
        setAnchorPerfil(null);
        setPassActual('');
        setPassNueva('');
        setPassConfirmar('');
        setPassReingreso('');
        setErrorPass('');
        setExitoPass('');
        setErrorDoble('');
        setOpenCambiarPass(true);
    };

    const handleValidarPrimerPaso = (e) => {
        e.preventDefault();
        setErrorPass('');
        setExitoPass('');

        if (!passActual || !passNueva || !passConfirmar) {
            setErrorPass('Todos los campos son obligatorios.');
            return;
        }

        if (!validarSeguridadPassword(passNueva)) {
            setErrorPass('La nueva contraseña debe contener al menos 1 letra MAYÚSCULA y 2 números.');
            return;
        }

        if (passNueva !== passConfirmar) {
            setErrorPass('La contraseña nueva y su confirmación no coinciden (distingue mayúsculas y minúsculas).');
            return;
        }

        if (passActual === passNueva) {
            setErrorPass('La nueva contraseña debe ser diferente a la contraseña actual.');
            return;
        }

        // Abre el segundo cuadro pidiendo nuevamente la nueva contraseña para comparar
        setPassReingreso('');
        setErrorDoble('');
        setOpenConfirmarDoble(true);
    };

    const handleConfirmarYGuardarPassword = async (e) => {
        e.preventDefault();
        setErrorDoble('');

        if (passReingreso !== passNueva) {
            setErrorDoble('La contraseña ingresada no coincide con la nueva contraseña. Inténtalo de nuevo.');
            return;
        }

        setGuardandoPass(true);
        try {
            const res = await fetch(`${API_URL}/auth/cambiar-contrasena`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                // Se envían las tres capturas: el backend vuelve a validar que la doble confirmación coincida
                body: JSON.stringify({
                    idUsuario: usuario?.idUsuario,
                    contrasenaActual: passActual,
                    contrasenaNueva: passNueva,
                    confirmarContrasena: passConfirmar,
                    confirmacionFinal: passReingreso
                })
            });
            const data = await res.json();

            if (!res.ok) {
                setOpenConfirmarDoble(false);
                setErrorPass(data.error || 'No se pudo actualizar la contraseña. Verifica tu contraseña actual.');
                return;
            }

            setOpenConfirmarDoble(false);
            setExitoPass('Contraseña actualizada correctamente.');
            setTimeout(() => {
                setOpenCambiarPass(false);
            }, 1200);
        } catch {
            setErrorDoble('Error de conexión con el servidor.');
        } finally {
            setGuardandoPass(false);
        }
    };

    const drawer = (
        <Box sx={{ height: '100%', overflowY: 'auto', bgcolor: 'background.paper' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', height: 88, px: 2, gap: 1.25 }}>
                <Avatar variant="rounded" sx={{ width: 32, height: 32, bgcolor: 'primary.light', color: 'primary.main' }}>
                    <IconHeartbeat size={20} stroke={1.5} />
                </Avatar>
                <Typography variant="subtitle1" sx={{ color: 'text.primary', fontWeight: 600 }}>
                    Consultorio
                </Typography>
            </Box>
            <NavigationContent expanded={isMobile || expanded} onNavigate={closeMobileDrawer} items={visibleMenuItems} />
        </Box>
    );

    return (
        <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'grey.100' }}>
            <AppBar
                position="fixed"
                color="inherit"
                elevation={0}
                sx={{
                    bgcolor: 'background.paper',
                    zIndex: theme.zIndex.drawer + 1,
                    height: 88,
                    justifyContent: 'center'
                }}
            >
                <Toolbar sx={{ minHeight: '48px !important', px: 2, gap: 1.5 }}>
                    <IconButton
                        aria-label="Abrir o contraer menú"
                        onClick={toggleDrawer}
                        sx={{
                            width: 34,
                            height: 34,
                            p: 0,
                            borderRadius: '8px',
                            color: 'secondary.dark',
                            bgcolor: 'secondary.light',
                            '&:hover': { color: 'secondary.light', bgcolor: 'secondary.dark' }
                        }}
                    >
                        <IconMenu2 size={20} stroke={1.5} />
                    </IconButton>
                    <Typography
                        variant="h3"
                        onClick={() => navigate('/')}
                        sx={{ cursor: 'pointer', fontWeight: 700, color: 'primary.main', whiteSpace: 'nowrap', fontSize: { xs: '1rem', sm: '1.25rem' } }}
                    >
                        Consultorio Eli Ruiz &amp; Cía.
                    </Typography>
                    <Box sx={{ flexGrow: 1 }} />

                    {esTerapeutaORecep ? (
                        <>
                            <Button
                                variant="outlined"
                                color="secondary"
                                size="small"
                                startIcon={<IconUser size={18} />}
                                endIcon={<IconChevronDown size={16} />}
                                onClick={(e) => setAnchorPerfil(e.currentTarget)}
                                sx={{ fontWeight: 600, borderRadius: '8px' }}
                            >
                                {nombreUsuarioMostrar}
                            </Button>
                            <Menu
                                anchorEl={anchorPerfil}
                                open={Boolean(anchorPerfil)}
                                onClose={() => setAnchorPerfil(null)}
                                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                            >
                                <MenuItem disabled>
                                    <Typography variant="caption" color="text.secondary">
                                        PERFIL: {nombreUsuarioMostrar}
                                    </Typography>
                                </MenuItem>
                                <Divider />
                                <MenuItem onClick={abrirDialogoPassword}>
                                    <ListItemIcon>
                                        <IconKey size={18} />
                                    </ListItemIcon>
                                    Cambiar Contraseña
                                </MenuItem>
                                <MenuItem onClick={handleLogout} sx={{ color: 'error.main' }}>
                                    <ListItemIcon sx={{ color: 'error.main' }}>
                                        <IconLogout size={18} />
                                    </ListItemIcon>
                                    Cerrar sesión
                                </MenuItem>
                            </Menu>
                        </>
                    ) : (
                        <Button
                            variant="outlined"
                            color="primary"
                            size="small"
                            startIcon={<IconLogout size={18} />}
                            onClick={handleLogout}
                            sx={{ fontWeight: 600, borderRadius: '8px', textTransform: 'uppercase' }}
                        >
                            Cerrar sesión
                        </Button>
                    )}
                </Toolbar>
            </AppBar>

            {isMobile ? (
                <Drawer
                    variant="temporary"
                    anchor="left"
                    open={mobileOpen}
                    onClose={closeMobileDrawer}
                    ModalProps={{ keepMounted: true }}
                    PaperProps={{ sx: { width: drawerWidth, borderRight: 'none', bgcolor: 'background.paper' } }}
                >
                    {drawer}
                </Drawer>
            ) : (
                <Drawer
                    variant="permanent"
                    open
                    sx={{
                        width: expanded ? drawerWidth : miniDrawerWidth,
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                        '& .MuiDrawer-paper': {
                            width: expanded ? drawerWidth : miniDrawerWidth,
                            overflowX: 'hidden',
                            borderRight: 'none',
                            transition: theme.transitions.create('width', {
                                easing: theme.transitions.easing.sharp,
                                duration: theme.transitions.duration[expanded ? 'enteringScreen' : 'leavingScreen'] + 200
                            })
                        }
                    }}
                >
                    {drawer}
                </Drawer>
            )}

            <Box
                component="main"
                sx={{
                    minWidth: 0,
                    width: '100%',
                    minHeight: 'calc(100vh - 88px)',
                    flexGrow: 1,
                    p: { xs: 2, md: 2.5 },
                    mt: '88px',
                    mr: { xs: 1.25, md: 2.5 },
                    ml: isMobile ? { xs: 1.25, sm: 2.5 } : 0,
                    borderRadius: 8,
                    borderBottomLeftRadius: 0,
                    borderBottomRightRadius: 0,
                    bgcolor: 'grey.100'
                }}
            >
                <Box sx={{ minHeight: 'calc(100vh - 128px)', display: 'flex', flexDirection: 'column' }}>
                    <PageBreadcrumbs title={currentPage} />
                    <Outlet />
                    <Footer />
                </Box>
            </Box>

            {/* Modal 1: Formulario de Cambio de Contraseña */}
            <Dialog open={openCambiarPass} onClose={() => setOpenCambiarPass(false)} maxWidth="xs" fullWidth>
                <Box component="form" onSubmit={handleValidarPrimerPaso}>
                    <DialogTitle>Cambiar Contraseña</DialogTitle>
                    <DialogContent dividers>
                        <Stack spacing={2} sx={{ mt: 0.5 }}>
                            {errorPass && <Alert severity="error">{errorPass}</Alert>}
                            {exitoPass && <Alert severity="success">{exitoPass}</Alert>}
                            <Typography variant="caption" color="text.secondary">
                                Distingue mayúsculas y minúsculas. Debe incluir al menos <strong>1 letra MAYÚSCULA</strong> y{' '}
                                <strong>2 números</strong>.
                            </Typography>
                            <TextField
                                fullWidth
                                required
                                type="password"
                                label="CONTRASEÑA ACTUAL"
                                value={passActual}
                                onChange={(e) => setPassActual(e.target.value)}
                            />
                            <TextField
                                fullWidth
                                required
                                type="password"
                                label="CONTRASEÑA NUEVA"
                                value={passNueva}
                                onChange={(e) => setPassNueva(e.target.value)}
                            />
                            <TextField
                                fullWidth
                                required
                                type="password"
                                label="CONFIRMAR CONTRASEÑA"
                                value={passConfirmar}
                                onChange={(e) => setPassConfirmar(e.target.value)}
                            />
                        </Stack>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setOpenCambiarPass(false)}>Cancelar</Button>
                        <Button type="submit" variant="contained">
                            Aceptar
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            {/* Modal 2: Verificación adicional de la nueva contraseña */}
            <Dialog open={openConfirmarDoble} onClose={() => !guardandoPass && setOpenConfirmarDoble(false)} maxWidth="xs" fullWidth>
                <Box component="form" onSubmit={handleConfirmarYGuardarPassword}>
                    <DialogTitle>Confirmar nueva contraseña</DialogTitle>
                    <DialogContent dividers>
                        <Stack spacing={2} sx={{ mt: 0.5 }}>
                            {errorDoble && <Alert severity="error">{errorDoble}</Alert>}
                            <Typography variant="body2">
                                Por seguridad, ingresa nuevamente tu <strong>nueva contraseña</strong> para confirmar el cambio:
                            </Typography>
                            <TextField
                                fullWidth
                                required
                                autoFocus
                                type="password"
                                label="NUEVA CONTRASEÑA"
                                value={passReingreso}
                                onChange={(e) => setPassReingreso(e.target.value)}
                            />
                        </Stack>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setOpenConfirmarDoble(false)} disabled={guardandoPass}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="contained" disabled={guardandoPass}>
                            {guardandoPass ? 'Guardando...' : 'Confirmar cambio'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>
        </Box>
    );
}