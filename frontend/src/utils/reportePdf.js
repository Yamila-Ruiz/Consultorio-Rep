/**
 * @file reportePdf.js
 * @description Generador del REPORTE en PDF del módulo Reportes (Administrador).
 *
 * Para que sea ligero no usa librerías: arma un documento HTML con el formato de la plantilla del consultorio
 * (logo, fecha, "REPORTE / Consultorio Eli Ruiz & Cía", secciones con encabezado azul claro) y abre el diálogo
 * de impresión del navegador, donde se elige "Guardar como PDF". Las gráficas se dibujan con HTML/CSS igual
 * que en el sistema y los textos se redactan con los datos del periodo elegido.
 *
 * Secciones disponibles (se eligen en la ventana "Configurar reporte"):
 *  - INGRESOS: número de pagos, servicio más frecuente, total, multas y gráfica por semana / mes / año.
 *  - CITAS: total de citas del periodo y porcentaje de cada terapeuta (gráfica).
 *  - CARGA DE TRABAJO: terapeuta con más pacientes activos, con más citas y % de asistencia.
 *  - Detalle opcional: tabla con TODOS los pagos y/o TODAS las citas del periodo.
 */
import { API_URL } from './session.js';
import { citaDePago, fechaLocalISO, formatoMoneda, horaDeSlot, metodoLegible, nombreCompleto } from './formato.js';

const COLOR_SERVICIOS = '#257de0';
const COLOR_MULTAS = '#ef6c00';
const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
const MESES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

/** Fecha `YYYY-MM-DD` → Date local (mediodía, para evitar saltos por zona horaria). */
const aFecha = (iso) => new Date(`${iso}T12:00:00`);

/** "06 DE DICIEMBRE DE 2026". */
export const fechaLarga = (iso) => {
    const d = aFecha(iso);
    return `${String(d.getDate()).padStart(2, '0')} DE ${MESES[d.getMonth()]} DE ${d.getFullYear()}`;
};

/** Escapa texto para insertarlo en el HTML del reporte. */
const esc = (v) =>
    String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

const porcentaje = (parte, total) => (total ? Math.round((parte / total) * 100) : 0);

/**
 * Grupo (semana, mes o año) al que pertenece una fecha `YYYY-MM-DD`.
 * Las semanas inician en LUNES. Devuelve la clave, la etiqueta corta de la gráfica y la descripción para el texto.
 */
export const grupoDeFecha = (iso, agrupacion) => {
    const d = aFecha(iso);
    if (agrupacion === 'AÑO') return { clave: iso.slice(0, 4), etiqueta: iso.slice(0, 4), texto: `EL AÑO ${iso.slice(0, 4)}` };
    if (agrupacion === 'MES') {
        return {
            clave: iso.slice(0, 7),
            etiqueta: `${MESES_CORTOS[d.getMonth()]} ${d.getFullYear()}`,
            texto: `EL MES DE ${MESES[d.getMonth()]} DE ${d.getFullYear()}`
        };
    }
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const lunes = fechaLocalISO(d);
    const domingo = new Date(d);
    domingo.setDate(d.getDate() + 6);
    return {
        clave: lunes,
        etiqueta: `SEM ${lunes.slice(8, 10)} ${MESES_CORTOS[d.getMonth()]}`,
        texto: `LA SEMANA DEL ${d.getDate()} DE ${MESES[d.getMonth()]} AL ${domingo.getDate()} DE ${MESES[domingo.getMonth()]}`
    };
};

/**
 * Agrupa los pagos en barras (servicios y multas apiladas) para la gráfica de ingresos.
 * Incluye los grupos sin ingresos del periodo para que se vean los huecos.
 * @returns {Array<{ clave, etiqueta, texto, segmentos: Array<{ nombre, valor, color }> }>}
 */
export const agruparIngresos = (pagos, desde, hasta, agrupacion) => {
    const fechas = pagos.map((p) => String(p.fecha).slice(0, 10)).sort();
    const inicio = desde || fechas[0];
    const fin = hasta || fechas[fechas.length - 1];
    if (!inicio || !fin) return [];
    const grupos = new Map();
    for (const d = aFecha(inicio); fechaLocalISO(d) <= fin; d.setDate(d.getDate() + 1)) {
        const g = grupoDeFecha(fechaLocalISO(d), agrupacion);
        if (!grupos.has(g.clave)) grupos.set(g.clave, { ...g, servicios: 0, multas: 0 });
    }
    pagos.forEach((p) => {
        const g = grupos.get(grupoDeFecha(String(p.fecha).slice(0, 10), agrupacion).clave);
        if (g) g[p.esMulta ? 'multas' : 'servicios'] += Number(p.monto || 0);
    });
    return [...grupos.values()].map((g) => ({
        clave: g.clave,
        etiqueta: g.etiqueta,
        texto: g.texto,
        segmentos: [
            { nombre: 'Servicios', valor: Math.round(g.servicios * 100) / 100, color: COLOR_SERVICIOS },
            { nombre: 'Multas', valor: Math.round(g.multas * 100) / 100, color: COLOR_MULTAS }
        ]
    }));
};

/* ----------------------------------------------------------------------------------------------
 * Piezas HTML del reporte
 * -------------------------------------------------------------------------------------------- */

/** Gráfica de barras verticales (ingresos por semana / mes / año). */
const htmlBarrasVerticales = (barras, agrupacion) => {
    const totales = barras.map((b) => b.segmentos.reduce((s, x) => s + x.valor, 0));
    const max = Math.max(0, ...totales);
    if (!max) return '';
    const titulo = agrupacion === 'AÑO' ? 'AÑO' : agrupacion === 'MES' ? 'MES' : 'SEMANA';
    const chica = barras.length > 10;
    return `
    <div class="grafica">
        <div class="grafica-titulo">INGRESOS POR ${titulo}</div>
        <div class="leyenda"><span style="background:${COLOR_SERVICIOS}"></span>SERVICIOS <span style="background:${COLOR_MULTAS}"></span>MULTAS</div>
        <div class="barras-v">
            ${barras
                .map((b, i) => {
                    const alto = (totales[i] / max) * 85;
                    const segmentos = b.segmentos
                        .filter((s) => s.valor)
                        .map((s) => `<div style="flex:${s.valor};background:${s.color}"></div>`)
                        .join('');
                    return `<div class="col">
                        <div class="valor${chica ? ' chica' : ''}">${totales[i] ? esc(formatoMoneda(totales[i])) : ''}</div>
                        <div class="barra" style="height:${alto}%">${segmentos}</div>
                    </div>`;
                })
                .join('')}
        </div>
        <div class="etiquetas-v">${barras.map((b) => `<div class="${chica ? 'chica' : ''}">${esc(b.etiqueta)}</div>`).join('')}</div>
    </div>`;
};

/** Gráfica de barras horizontales: citas de cada terapeuta como porcentaje del total (riel = 100 %). */
const htmlBarrasCitas = (terapeutas, total) => `
    <div class="grafica">
        <div class="grafica-titulo">CITAS POR TERAPEUTA</div>
        <div class="nota">TOTAL DEL PERIODO: ${total} CITAS = 100 %</div>
        ${terapeutas
            .map(
                (t) => `<div class="fila-h">
                    <div class="nombre">${esc(nombreCompleto(t))}</div>
                    <div class="riel"><div style="width:${porcentaje(t.total, total)}%"></div></div>
                    <div class="dato"><b>${t.total}</b> ${t.total === 1 ? 'CITA' : 'CITAS'} · <b>${porcentaje(t.total, total)} %</b></div>
                </div>`
            )
            .join('')}
    </div>`;

/** Sección con el encabezado azul claro de la plantilla. */
const htmlSeccion = (titulo, contenido) => `
    <section class="seccion">
        <div class="seccion-titulo">${esc(titulo)}</div>
        <div class="seccion-cuerpo">${contenido}</div>
    </section>`;

/** Tabla de detalle. */
const htmlTabla = (encabezados, filas, alineaDerecha = []) => `
    <table>
        <thead><tr>${encabezados.map((h, i) => `<th class="${alineaDerecha.includes(i) ? 'der' : ''}">${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${
            filas.length
                ? filas
                      .map(
                          (f) =>
                              `<tr class="${f.multa ? 'multa' : ''}">${f.celdas
                                  .map((c, i) => `<td class="${alineaDerecha.includes(i) ? 'der' : ''}">${esc(c)}</td>`)
                                  .join('')}</tr>`
                      )
                      .join('')
                : `<tr><td colspan="${encabezados.length}" class="vacio">SIN REGISTROS EN EL PERIODO.</td></tr>`
        }</tbody>
    </table>`;

const ESTILOS = `
    /*
     * Márgenes de página propios: al definirlos, Chrome/Edge NO imprimen su encabezado y pie automáticos
     * (fecha y hora, título, URL y "1/2"). En su lugar va el pie del consultorio y solo el número de página.
     */
    @page {
        size: letter;
        margin: 14mm 12mm 16mm;
        @top-left { content: ''; }
        @top-center { content: ''; }
        @top-right { content: ''; }
        @bottom-left { content: '© Consultorio Eli Ruiz & Cía.'; font-family: 'Segoe UI', Arial, sans-serif; font-size: 8.5pt; color: #0b7ea3; }
        @bottom-center { content: ''; }
        @bottom-right { content: counter(page); font-family: 'Segoe UI', Arial, sans-serif; font-size: 9pt; font-weight: 600; color: #0b7ea3; }
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; color: #0b7ea3; font-size: 11pt; }
    .encabezado { display: grid; grid-template-columns: 120px 1fr; align-items: end; margin-bottom: 10px; }
    .encabezado img { width: 110px; }
    .fecha { text-align: right; font-weight: 600; letter-spacing: 1px; border-bottom: 2px solid #0b7ea3; padding-bottom: 4px; margin-bottom: 36px; }
    .titulo { text-align: center; margin: -10px 0 14px; }
    .titulo .rep { font-size: 20pt; font-weight: 600; letter-spacing: 1px; }
    .titulo .nom { font-size: 38pt; font-weight: 800; line-height: 1; letter-spacing: -1px; }
    .periodo { text-align: center; font-weight: 600; margin-bottom: 14px; }
    .seccion { border: 1.5px solid #0b7ea3; margin-bottom: 14px; break-inside: avoid; }
    .seccion.detalle { break-inside: auto; }
    .seccion-titulo { display: inline-block; min-width: 190px; background: #bfe6f5; border-right: 1.5px solid #0b7ea3; border-bottom: 1.5px solid #0b7ea3; padding: 4px 14px; font-size: 17pt; font-weight: 600; }
    .seccion-cuerpo { padding: 10px 18px 14px; }
    p { margin: 6px 0; font-size: 12.5pt; font-weight: 500; text-transform: uppercase; line-height: 1.35; }
    .grande { text-align: center; font-size: 20pt; font-weight: 800; margin: 4px 0 8px; }
    .grafica { color: #333; margin: 12px auto 0; width: 92%; font-size: 8.5pt; }
    .grafica-titulo { font-weight: 700; margin-bottom: 4px; }
    .nota { color: #666; margin-bottom: 8px; }
    .leyenda { margin-bottom: 6px; }
    .leyenda span { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin: 0 4px 0 10px; vertical-align: -1px; }
    .leyenda span:first-child { margin-left: 0; }
    .barras-v { display: flex; align-items: flex-end; gap: 6px; height: 170px; border-bottom: 1px solid #ccc; padding: 0 6px;
        background-image: linear-gradient(to top, transparent calc(100% - 1px), #eee 1px); background-size: 100% 25%; }
    .col { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
    .barra { width: 70%; max-width: 46px; min-height: 2px; display: flex; flex-direction: column-reverse; border-radius: 3px 3px 0 0; overflow: hidden; }
    .valor { font-weight: 700; margin-bottom: 2px; white-space: nowrap; }
    .etiquetas-v { display: flex; gap: 6px; padding: 3px 6px 0; }
    .etiquetas-v div { flex: 1; text-align: center; color: #555; }
    .chica { font-size: 6.5pt; }
    .fila-h { display: flex; align-items: center; gap: 10px; margin: 5px 0; }
    .fila-h .nombre { width: 190px; flex-shrink: 0; }
    .fila-h .riel { flex: 1; height: 11px; background: #eef1f4; border-radius: 0 3px 3px 0; }
    .fila-h .riel div { height: 100%; background: ${COLOR_SERVICIOS}; border-radius: 0 3px 3px 0; min-width: 2px; }
    .fila-h .dato { width: 120px; flex-shrink: 0; white-space: nowrap; }
    table { width: 100%; border-collapse: collapse; color: #222; font-size: 8.5pt; }
    th { background: #bfe6f5; color: #0b7ea3; text-align: left; padding: 4px 6px; border-bottom: 1.5px solid #0b7ea3; }
    td { padding: 3px 6px; border-bottom: 1px solid #e3e3e3; }
    tr { break-inside: avoid; }
    tr.multa td { background: #fff3e0; }
    .der { text-align: right; }
    .vacio { text-align: center; color: #777; padding: 10px; }
    tfoot td { font-weight: 700; border-top: 1.5px solid #0b7ea3; }
`;

/* ----------------------------------------------------------------------------------------------
 * Datos y textos
 * -------------------------------------------------------------------------------------------- */

const obtenerJSON = async (ruta) => {
    const res = await fetch(`${API_URL}${ruta}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'No se pudieron obtener los datos del reporte.');
    return data;
};

/** Valor más frecuente de una lista (o '' si está vacía). */
const masFrecuente = (valores) => {
    const conteo = new Map();
    valores.forEach((v) => v && conteo.set(v, (conteo.get(v) || 0) + 1));
    return [...conteo.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
};

const seccionIngresos = (pagos, opciones) => {
    const { desde, hasta, agrupacion } = opciones;
    if (!pagos.length) return htmlSeccion('INGRESOS', '<p>NO SE REGISTRARON PAGOS EN EL PERIODO SELECCIONADO.</p>');
    const total = pagos.reduce((s, p) => s + Number(p.monto || 0), 0);
    const multas = pagos.filter((p) => p.esMulta);
    const totalMultas = multas.reduce((s, p) => s + Number(p.monto || 0), 0);
    const servicio = masFrecuente(pagos.filter((p) => !p.esMulta).map((p) => p.cita?.servicio?.nombre?.toUpperCase()));
    const barras = agruparIngresos(pagos, desde, hasta, agrupacion);
    const mejor = barras.reduce(
        (a, b) => (b.segmentos[0].valor + b.segmentos[1].valor > a.segmentos[0].valor + a.segmentos[1].valor ? b : a),
        barras[0]
    );
    const totalMejor = mejor.segmentos[0].valor + mejor.segmentos[1].valor;

    return htmlSeccion(
        'INGRESOS',
        `<p>DEL ${fechaLarga(desde)} AL ${fechaLarga(hasta)} SE ${pagos.length === 1 ? 'REGISTRÓ 1 PAGO' : `REGISTRARON ${pagos.length} PAGOS`}${
            servicio ? `, LA MAYORÍA DE ${esc(servicio)}` : ''
        }, CON UN TOTAL DE</p>
        <div class="grande">${formatoMoneda(total)}</div>
        ${
            multas.length
                ? `<p>DE ESTE TOTAL, ${formatoMoneda(totalMultas)} ${multas.length === 1 ? 'CORRESPONDE A 1 MULTA COBRADA' : `CORRESPONDEN A ${multas.length} MULTAS COBRADAS`}.</p>`
                : ''
        }
        <p>EL MAYOR INGRESO SE OBTUVO EN ${esc(mejor.texto)} CON ${formatoMoneda(totalMejor)}, TAL COMO SE MUESTRA EN LA GRÁFICA SIGUIENTE.</p>
        ${htmlBarrasVerticales(barras, agrupacion)}`
    );
};

const seccionCitas = (reporte) => {
    if (!reporte.total) return htmlSeccion('CITAS', '<p>NO SE REGISTRARON CITAS EN EL PERIODO SELECCIONADO.</p>');
    const lider = reporte.terapeutas[0];
    const { ATENDIDA = 0, INASISTENCIA = 0, CANCELADA = 0 } = reporte.porEstado;
    return htmlSeccion(
        'CITAS',
        `<p>SE ${reporte.total === 1 ? 'REGISTRÓ 1 CITA' : `REGISTRARON ${reporte.total} CITAS`} EN EL PERIODO, SIENDO EL TERAPEUTA ${esc(
            nombreCompleto(lider)
        )} QUIEN TIENE EL ${porcentaje(lider.total, reporte.total)}% DE ELLAS.</p>
        <p>${ATENDIDA} ATENDIDAS, ${INASISTENCIA} ${INASISTENCIA === 1 ? 'INASISTENCIA' : 'INASISTENCIAS'} Y ${CANCELADA} ${
            CANCELADA === 1 ? 'CANCELADA' : 'CANCELADAS'
        }.</p>
        ${htmlBarrasCitas(
            reporte.terapeutas.filter((t) => t.total > 0),
            reporte.total
        )}`
    );
};

const seccionCarga = (reporte) => {
    const asignados = new Map();
    reporte.pacientes.forEach((p) => asignados.set(p.idTerapeuta, (asignados.get(p.idTerapeuta) || 0) + 1));
    const maximo = (valorDe) => {
        const valor = Math.max(0, ...reporte.terapeutas.map(valorDe));
        const nombres = valor ? reporte.terapeutas.filter((t) => valorDe(t) === valor).map(nombreCompleto) : [];
        // "A", "A Y B", "A, B Y C"; `empate` cambia la redacción a plural ("LOS TERAPEUTAS … SON …")
        const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} Y ${nombres[nombres.length - 1]}` : nombres[0] || '';
        return { valor, nombres: lista, empate: nombres.length > 1 };
    };
    /** Inicio de la frase según haya uno o varios terapeutas empatados. */
    const sujeto = (m, que) =>
        m.empate
            ? `LOS TERAPEUTAS CON MAYOR CANTIDAD DE ${que} SON ${esc(m.nombres)}, CON`
            : `EL TERAPEUTA CON MAYOR CANTIDAD DE ${que} ES ${esc(m.nombres)} CON`;
    const cadaUno = (m) => (m.empate ? ' CADA UNO' : '');
    const pacientes = maximo((t) => asignados.get(t.idTerapeuta) || 0);
    const citas = maximo((t) => t.total);
    const { ATENDIDA = 0, INASISTENCIA = 0 } = reporte.porEstado;
    const resueltas = ATENDIDA + INASISTENCIA;

    return htmlSeccion(
        'CARGA DE TRABAJO',
        `<p>${
            pacientes.valor
                ? `${sujeto(pacientes, 'PACIENTES ACTIVOS')} ${pacientes.valor} ${pacientes.valor === 1 ? 'PACIENTE' : 'PACIENTES'}${cadaUno(pacientes)}.`
                : 'NINGÚN TERAPEUTA TIENE PACIENTES ACTIVOS ASIGNADOS.'
        }</p>
        <p>${
            citas.valor
                ? `${sujeto(citas, 'CITAS REGISTRADAS EN EL PERIODO')} ${citas.valor} ${citas.valor === 1 ? 'CITA' : 'CITAS'}${cadaUno(citas)} (${porcentaje(citas.valor, reporte.total)}% DEL TOTAL).`
                : 'NO HAY CITAS REGISTRADAS EN EL PERIODO.'
        }</p>
        ${
            resueltas
                ? `<p>EL PORCENTAJE DE ASISTENCIA DEL PERIODO FUE DE ${porcentaje(ATENDIDA, resueltas)}% (${ATENDIDA} ATENDIDAS Y ${INASISTENCIA} ${
                      INASISTENCIA === 1 ? 'INASISTENCIA' : 'INASISTENCIAS'
                  }).</p>`
                : ''
        }`
    );
};

const seccionDetallePagos = (pagos) => {
    const filas = [...pagos]
        .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
        .map((p) => {
            const c = citaDePago(p) || {};
            return {
                multa: p.esMulta,
                celdas: [
                    String(p.fecha).slice(0, 10),
                    nombreCompleto(c.paciente) || '—',
                    nombreCompleto(c.slotdisponibilidad?.terapeuta) || '—',
                    p.esMulta ? 'MULTA' : (c.servicio?.nombre || '—').toUpperCase(),
                    metodoLegible(p.metodo),
                    formatoMoneda(p.monto)
                ]
            };
        });
    const total = pagos.reduce((s, p) => s + Number(p.monto || 0), 0);
    const tabla = htmlTabla(['FECHA', 'PACIENTE', 'TERAPEUTA', 'SERVICIO', 'MÉTODO', 'MONTO'], filas, [5]).replace(
        '</tbody>',
        `</tbody><tfoot><tr><td colspan="5">TOTAL (${pagos.length} ${pagos.length === 1 ? 'PAGO' : 'PAGOS'})</td><td class="der">${formatoMoneda(total)}</td></tr></tfoot>`
    );
    return htmlSeccion('PAGOS REGISTRADOS', tabla).replace('class="seccion"', 'class="seccion detalle"');
};

const seccionDetalleCitas = (citas) => {
    const filas = [...citas]
        .sort(
            (a, b) =>
                String(a.slotdisponibilidad.fecha).localeCompare(String(b.slotdisponibilidad.fecha)) ||
                horaDeSlot(a.slotdisponibilidad.inicio).localeCompare(horaDeSlot(b.slotdisponibilidad.inicio))
        )
        .map((c) => ({
            celdas: [
                String(c.slotdisponibilidad.fecha).slice(0, 10),
                horaDeSlot(c.slotdisponibilidad.inicio),
                nombreCompleto(c.paciente),
                nombreCompleto(c.slotdisponibilidad.terapeuta),
                (c.servicio?.nombre || '—').toUpperCase(),
                c.estado
            ]
        }));
    return htmlSeccion('CITAS REGISTRADAS', htmlTabla(['FECHA', 'HORA', 'PACIENTE', 'TERAPEUTA', 'SERVICIO', 'ESTADO'], filas)).replace(
        'class="seccion"',
        'class="seccion detalle"'
    );
};

/** Imprime un documento HTML en un iframe oculto (el usuario elige "Guardar como PDF"). */
const imprimirHTML = (html, nombreArchivo) =>
    new Promise((resolve) => {
        const iframe = document.createElement('iframe');
        iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(html);
        doc.close();
        const tituloOriginal = document.title;
        const imprimir = () => {
            // El nombre sugerido del PDF sale del título de la página
            document.title = nombreArchivo;
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
            setTimeout(() => {
                document.title = tituloOriginal;
                iframe.remove();
                resolve();
            }, 1000);
        };
        const logo = doc.querySelector('img');
        if (logo && !logo.complete) {
            logo.onload = imprimir;
            logo.onerror = imprimir;
        } else imprimir();
    });

/**
 * Genera el reporte con la configuración elegida y abre el diálogo para guardarlo como PDF.
 * @param {{ desde: string, hasta: string, agrupacion: 'SEMANA'|'MES'|'AÑO',
 *           secciones: { ingresos: boolean, citas: boolean, carga: boolean },
 *           detallePagos: boolean, detalleCitas: boolean }} opciones
 */
export async function generarReportePdf(opciones) {
    const { desde, hasta, secciones, detallePagos, detalleCitas } = opciones;
    const enPeriodo = (iso) => iso >= desde && iso <= hasta;

    const necesitaPagos = secciones.ingresos || detallePagos;
    const necesitaReporte = secciones.citas || secciones.carga;
    const [pagosTodos, reporteCitas, citasTodas] = await Promise.all([
        necesitaPagos ? obtenerJSON('/pagos') : [],
        necesitaReporte ? obtenerJSON(`/reportes/citas?desde=${desde}&hasta=${hasta}`) : null,
        detalleCitas ? obtenerJSON('/citas') : []
    ]);
    const pagos = pagosTodos.filter((p) => enPeriodo(String(p.fecha).slice(0, 10)));
    const citas = citasTodas.filter((c) => c.slotdisponibilidad?.fecha && enPeriodo(String(c.slotdisponibilidad.fecha).slice(0, 10)));

    const cuerpo = [
        secciones.ingresos && seccionIngresos(pagos, opciones),
        secciones.citas && seccionCitas(reporteCitas),
        secciones.carga && seccionCarga(reporteCitas),
        detallePagos && seccionDetallePagos(pagos),
        detalleCitas && seccionDetalleCitas(citas)
    ]
        .filter(Boolean)
        .join('');

    const hoy = fechaLocalISO();
    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Reporte</title><style>${ESTILOS}</style></head><body>
        <div class="encabezado">
            <img src="${window.location.origin}/logo_reporte.png" alt="Logo" />
            <div class="fecha">A ${fechaLarga(hoy)}</div>
        </div>
        <div class="titulo"><div class="rep">REPORTE</div><div class="nom">Consultorio Eli Ruiz &amp; Cía</div></div>
        <div class="periodo">PERIODO: DEL ${fechaLarga(desde)} AL ${fechaLarga(hasta)}</div>
        ${cuerpo}
    </body></html>`;

    await imprimirHTML(html, `Reporte_Consultorio_${desde}_al_${hasta}`);
}
