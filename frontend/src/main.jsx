/**
 * @file main.jsx
 * @description Punto de entrada de Vite: monta la aplicación React.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Estilos base de la versión anterior (fuente, fondo #eef2f6, box-sizing, alto mínimo)
import './index.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <App />
    </StrictMode>
);
