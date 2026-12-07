-- Fecha en que se dio de baja un paciente, terapeuta o servicio.
-- NULL = activo (o dado de baja antes de que existiera esta columna). Al reactivar se vuelve a NULL.
ALTER TABLE paciente ADD COLUMN fechaBaja DATE NULL;
ALTER TABLE terapeuta ADD COLUMN fechaBaja DATE NULL;
ALTER TABLE servicio ADD COLUMN fechaBaja DATE NULL;
