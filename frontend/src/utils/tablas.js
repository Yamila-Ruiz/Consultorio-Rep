/**
 * @file tablas.js
 * @description Utilidades compartidas para las tablas de catálogos.
 */

/**
 * Props para una fila de tabla que se puede MODIFICAR con doble clic (abre el mismo formulario que el
 * botón "Modificar" de la fila). Si no se recibe `onEditar` (el rol no puede editar) la fila queda normal.
 *
 * Uso: `<TableRow key={id} {...filaEditable(() => abrirEditar(registro))}>`
 *
 * @param {(() => void) | null | undefined} onEditar Acción de edición, o null si no se permite.
 * @param {object} [sx] Estilos adicionales de la fila (p. ej. la opacidad de los registros inactivos).
 */
export const filaEditable = (onEditar, sx = {}) =>
    onEditar
        ? {
              hover: true,
              title: 'Doble clic para modificar',
              onDoubleClick: (e) => {
                  // No interferir con doble clics sobre botones o campos dentro de la fila
                  if (e.target.closest('button, a, input, textarea, [role="button"]')) return;
                  window.getSelection?.()?.removeAllRanges();
                  onEditar();
              },
              sx: { cursor: 'pointer', ...sx }
          }
        : { sx };
