-- El cobro de una MULTA se registra como un pago más (tabla pago), ligado desde multa.idPago.
-- Un pago de multa no corresponde a una cita propia, por eso pago.idCita pasa a admitir NULL
-- (la restricción UNIQUE se conserva: una cita sigue teniendo como máximo un pago de cita).
ALTER TABLE pago MODIFY COLUMN idCita INT NULL;

-- Multas ya cobradas antes de este cambio: se crea su pago y se ligan.
ALTER TABLE pago ADD COLUMN idMultaTmp INT NULL;

INSERT INTO pago (fecha, metodo, facturacion, monto, idCita, idMultaTmp)
SELECT COALESCE(m.fechaPago, m.fechaGeneracion),
       CASE WHEN m.metodoPago IN ('EFECTIVO', 'TARJETA DE DEBITO', 'TARJETA DE CREDITO', 'TRANSFERENCIA') THEN m.metodoPago ELSE 'EFECTIVO' END,
       0, m.monto, NULL, m.idMulta
FROM multa m
WHERE m.estado = 'PAGADA' AND m.idPago IS NULL;

UPDATE multa m JOIN pago p ON p.idMultaTmp = m.idMulta SET m.idPago = p.idPago;

ALTER TABLE pago DROP COLUMN idMultaTmp;
