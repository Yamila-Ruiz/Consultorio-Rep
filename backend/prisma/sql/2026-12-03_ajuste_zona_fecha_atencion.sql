-- =====================================================================
-- Migración 2026-12-03
-- Prisma guarda los DATETIME en UTC. El relleno del 2026-12-02 escribió la
-- hora LOCAL del bloque (TIMESTAMP(fecha, inicio)); se convierte a UTC
-- sumando 6 h (México centro, UTC-6, sin horario de verano desde 2022).
-- Solo afecta a las filas rellenadas (coinciden exactamente con el bloque).
-- =====================================================================
UPDATE cita c
JOIN slotdisponibilidad s ON s.idSlot = c.idSlot
SET c.fechaAtencion = DATE_ADD(c.fechaAtencion, INTERVAL 6 HOUR)
WHERE c.estado = 'ATENDIDA' AND CAST(c.fechaAtencion AS CHAR) = CAST(TIMESTAMP(s.fecha, s.inicio) AS CHAR);
