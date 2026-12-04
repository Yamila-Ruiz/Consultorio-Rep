-- =====================================================================
-- Migración 2026-12-02
-- 1) cita.fechaAtencion: fecha/hora exacta en que la cita cambió a ATENDIDA
--    (registro de asistencia). NULL para citas no atendidas.
-- 2) facturacion.nombreFacturar: deja SOLO el nombre (quita el " - RFC"
--    que venía concatenado en los datos semilla).
-- =====================================================================
ALTER TABLE cita ADD COLUMN fechaAtencion DATETIME NULL;

-- Para asistencias ya registradas se toma la fecha y hora de inicio del bloque de la cita
UPDATE cita c
JOIN slotdisponibilidad s ON s.idSlot = c.idSlot
SET c.fechaAtencion = DATE_ADD(TIMESTAMP(s.fecha, s.inicio), INTERVAL 6 HOUR) -- hora local → UTC
WHERE c.estado = 'ATENDIDA' AND c.fechaAtencion IS NULL;

UPDATE facturacion
SET nombreFacturar = TRIM(SUBSTRING_INDEX(nombreFacturar, ' - ', 1))
WHERE nombreFacturar LIKE '% - %';
