import { describe, expect, it, vi } from 'vitest';
import { filaEditable } from './tablas.js';

/** Simula el evento de doble clic sobre un elemento dentro de la fila. */
const dobleClicEn = (elemento) => ({ target: elemento });

describe('filaEditable', () => {
    it('abre la edición con doble clic sobre una celda', () => {
        const onEditar = vi.fn();
        const props = filaEditable(onEditar);
        props.onDoubleClick(dobleClicEn(document.createElement('td')));
        expect(onEditar).toHaveBeenCalledTimes(1);
        expect(props).toMatchObject({ hover: true, title: 'Doble clic para modificar', sx: { cursor: 'pointer' } });
    });

    it('ignora el doble clic sobre botones o campos dentro de la fila', () => {
        const onEditar = vi.fn();
        const props = filaEditable(onEditar);
        const boton = document.createElement('button');
        const icono = document.createElement('span');
        boton.appendChild(icono);
        props.onDoubleClick(dobleClicEn(icono));
        props.onDoubleClick(dobleClicEn(document.createElement('input')));
        expect(onEditar).not.toHaveBeenCalled();
    });

    it('deja la fila normal cuando el rol no puede editar', () => {
        const props = filaEditable(null, { opacity: 0.5 });
        expect(props).toEqual({ sx: { opacity: 0.5 } });
    });
});
