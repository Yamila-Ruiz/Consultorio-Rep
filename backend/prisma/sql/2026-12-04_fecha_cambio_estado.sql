-- Las citas anteriores conservan NULL si no se registró su hora de cambio.
ALTER TABLE cita ADD COLUMN fechaCambioEstado DATETIME NULL;
