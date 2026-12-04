/**
 * @file colores.js
 * @description Paleta determinista por terapeuta: el mismo `idTerapeuta` siempre recibe el mismo color
 * en Inicio (agenda del día) y en el calendario de Citas.
 */

// 🎨 Cambia aquí los colores asignados a los terapeutas (fondo suave / borde-texto).
const PALETA = [
    { fondo: '#e3f2fd', borde: '#1e88e5' },
    { fondo: '#ede7f6', borde: '#5e35b1' },
    { fondo: '#e8f5e9', borde: '#43a047' },
    { fondo: '#fff3e0', borde: '#fb8c00' },
    { fondo: '#fce4ec', borde: '#d81b60' },
    { fondo: '#e0f7fa', borde: '#00acc1' },
    { fondo: '#f9fbe7', borde: '#9e9d24' },
    { fondo: '#efebe9', borde: '#6d4c41' }
];

/**
 * @param {number|string} idTerapeuta
 * @returns {{ fondo: string, borde: string }}
 */
export const colorTerapeuta = (idTerapeuta) => PALETA[Math.abs(Number(idTerapeuta) || 0) % PALETA.length];
