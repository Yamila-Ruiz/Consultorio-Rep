/**
 * @file theme.js
 * @description Tema MUI del consultorio (paleta azul/morada).
 * Las vistas usan tonos como `primary.800` y `secondary.light`, por eso se definen las escalas completas.
 */
import { createTheme } from '@mui/material/styles';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';

const theme = createTheme({
    palette: {
        // 🎨 Color principal (botones, encabezados). Cambia aquí el azul del sistema.
        primary: { light: '#e3f2fd', main: '#2196f3', dark: '#1e88e5', 200: '#90caf9', 800: '#1565c0', contrastText: '#fff' },
        // 🎨 Color secundario (menú activo, indicadores). Cambia aquí el morado del sistema.
        secondary: { light: '#ede7f6', main: '#673ab7', dark: '#5e35b1', 200: '#b39ddb', 800: '#4527a0', contrastText: '#fff' },
        background: { default: '#f8fafc', paper: '#ffffff' },
        grey: { 50: '#f8fafc', 100: '#eef2f6' },
        text: { primary: '#364152', secondary: '#697586' }
    },
    shape: { borderRadius: 8 },
    typography: {
        fontFamily: 'Roboto, sans-serif',
        h2: { fontSize: '1.5rem', fontWeight: 700 },
        h3: { fontSize: '1.25rem', fontWeight: 600 },
        h4: { fontSize: '1rem', fontWeight: 600 },
        h5: { fontSize: '0.875rem', fontWeight: 500 },
        h6: { fontSize: '0.75rem', fontWeight: 500 }
    },
    components: {
        /**
         * TODO EL SISTEMA EN MAYÚSCULAS (solo presentación con CSS, los datos no cambian).
         * Excepciones:
         *  - input / textarea: el usuario ve exactamente lo que escribe; indispensable para contraseñas,
         *    que distinguen mayúsculas y minúsculas.
         *  - `.texto-original`: textos que deben verse tal cual, p. ej. el usuario de acceso `recep.laura`.
         */
        MuiCssBaseline: {
            styleOverrides: {
                body: { textTransform: 'uppercase' },
                'input, textarea': { textTransform: 'none' },
                '.texto-original': { textTransform: 'none' }
            }
        },
        MuiButton: { styleOverrides: { root: { textTransform: 'uppercase', borderRadius: 8 } } },
        MuiCard: { styleOverrides: { root: { borderRadius: 12, boxShadow: 'none' } } }
    }
});

export default theme;
