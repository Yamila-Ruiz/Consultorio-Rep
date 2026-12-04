/**
 * @file session.js
 * @description Acceso centralizado a la sesión guardada en `localStorage` y helpers HTTP.
 */

/** URL base del API (configurable con VITE_API_URL). */
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

/**
 * Devuelve el usuario en sesión o `null` si no existe o el JSON está corrupto.
 * @returns {{ idUsuario:number, nombreUsuario:string, rol:string, perfil:object } | null}
 */
export const getStoredUser = () => {
    try {
        const crudo = localStorage.getItem('usuario');
        return crudo ? JSON.parse(crudo) : null;
    } catch {
        localStorage.removeItem('usuario');
        return null;
    }
};

/** Rol actual en minúsculas: 'administrador' | 'recepcionista' | 'terapeuta' | ''. */
export const getRolActual = () => String(getStoredUser()?.rol || '').toLowerCase();

/**
 * Encabezados JSON + `x-rol`. El backend usa `x-rol` para aplicar reglas por rol
 * (p. ej. solo el Administrador puede modificar `fechaRegistro` de un paciente).
 * @returns {Record<string,string>}
 */
export const apiHeaders = () => ({
    'Content-Type': 'application/json',
    'x-rol': getRolActual().toUpperCase()
});

/** Elimina la sesión local. */
export const clearSession = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
};
