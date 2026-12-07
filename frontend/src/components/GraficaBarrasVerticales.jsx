import { Box, Stack, Tooltip, Typography } from '@mui/material';

/**
 * Gráfica de BARRAS VERTICALES (apiladas opcionalmente) dibujada con MUI, sin librerías externas,
 * con el mismo estilo que las gráficas del módulo Reportes.
 *
 * - Cada barra puede tener varios segmentos apilados (p. ej. servicios + multas); el total se rotula arriba.
 * - Tooltip con el desglose por segmento.
 * - Si hay muchas barras, la gráfica se desplaza horizontalmente (cada barra conserva un ancho mínimo).
 *
 * @param {{
 *   datos: Array<{ clave: string, etiqueta: string, segmentos: Array<{ nombre: string, valor: number, color: string }> }>,
 *   formato?: (valor: number) => string,
 *   alto?: number,
 *   leyenda?: Array<{ nombre: string, color: string }>,
 *   vacio?: string
 * }} props
 */
export default function GraficaBarrasVerticales({
    datos,
    formato = (v) => String(v),
    alto = 220,
    leyenda = [],
    vacio = 'Sin datos para graficar.'
}) {
    const totales = datos.map((d) => d.segmentos.reduce((s, x) => s + Number(x.valor || 0), 0));
    const maximo = Math.max(0, ...totales);

    if (!datos.length || !maximo) {
        return (
            <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                {vacio}
            </Typography>
        );
    }

    return (
        <Box>
            {leyenda.length > 0 && (
                <Stack direction="row" spacing={2} sx={{ mb: 1.5, flexWrap: 'wrap' }}>
                    {leyenda.map((l) => (
                        <Stack key={l.nombre} direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                            <Box sx={{ width: 12, height: 12, borderRadius: 0.5, bgcolor: l.color }} />
                            <Typography variant="caption" sx={{ textTransform: 'uppercase' }}>
                                {l.nombre}
                            </Typography>
                        </Stack>
                    ))}
                </Stack>
            )}
            <Box sx={{ overflowX: 'auto', pb: 1 }}>
                <Stack
                    direction="row"
                    spacing={1}
                    sx={{
                        alignItems: 'flex-end',
                        minWidth: datos.length * 56,
                        height: alto,
                        borderBottom: 1,
                        borderColor: 'divider',
                        // Líneas guía al 25 %, 50 % y 75 % de la altura
                        backgroundImage: 'linear-gradient(to top, transparent calc(100% - 1px), rgba(0,0,0,0.06) 1px)',
                        backgroundSize: '100% 25%',
                        px: 1
                    }}
                >
                    {datos.map((d, i) => (
                        <Tooltip
                            key={d.clave}
                            arrow
                            placement="top"
                            title={
                                <Box sx={{ textTransform: 'uppercase' }}>
                                    <Typography variant="caption" sx={{ display: 'block', fontWeight: 700 }}>
                                        {d.etiqueta}
                                    </Typography>
                                    {d.segmentos.map((s) => (
                                        <Typography key={s.nombre} variant="caption" sx={{ display: 'block' }}>
                                            {`${s.nombre}: ${formato(s.valor)}`}
                                        </Typography>
                                    ))}
                                    {d.segmentos.length > 1 && (
                                        <Typography variant="caption" sx={{ display: 'block', fontWeight: 700 }}>
                                            {`Total: ${formato(totales[i])}`}
                                        </Typography>
                                    )}
                                </Box>
                            }
                        >
                            <Stack sx={{ flex: 1, minWidth: 44, height: '100%', justifyContent: 'flex-end', alignItems: 'center' }}>
                                <Typography variant="caption" fontWeight={700} sx={{ mb: 0.5, whiteSpace: 'nowrap' }}>
                                    {totales[i] ? formato(totales[i]) : ''}
                                </Typography>
                                <Stack
                                    sx={{
                                        width: '70%',
                                        maxWidth: 56,
                                        height: `${(totales[i] / maximo) * 85}%`,
                                        minHeight: totales[i] ? 3 : 0,
                                        borderRadius: '4px 4px 0 0',
                                        overflow: 'hidden',
                                        flexDirection: 'column-reverse'
                                    }}
                                >
                                    {d.segmentos.map((s) =>
                                        s.valor ? <Box key={s.nombre} sx={{ flexGrow: s.valor, flexBasis: 0, bgcolor: s.color }} /> : null
                                    )}
                                </Stack>
                            </Stack>
                        </Tooltip>
                    ))}
                </Stack>
                <Stack direction="row" spacing={1} sx={{ minWidth: datos.length * 56, px: 1, mt: 0.75 }}>
                    {datos.map((d) => (
                        <Typography
                            key={d.clave}
                            variant="caption"
                            color="text.secondary"
                            title={d.etiqueta}
                            sx={{
                                flex: 1,
                                minWidth: 44,
                                textAlign: 'center',
                                lineHeight: 1.2,
                                textTransform: 'uppercase',
                                wordBreak: 'break-word'
                            }}
                        >
                            {d.etiqueta}
                        </Typography>
                    ))}
                </Stack>
            </Box>
        </Box>
    );
}
