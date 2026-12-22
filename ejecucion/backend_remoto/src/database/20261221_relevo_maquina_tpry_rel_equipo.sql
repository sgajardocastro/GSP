-- Migración Aditiva: Relevo de Máquina + Operador (SPEC-022 §14)
-- Ejecutar con usuario propietario (postgres) en sch_leangsp (DEV) antes o durante el despliegue.

ALTER TABLE tpry_rel_equipo
  ADD COLUMN IF NOT EXISTS id_rel_equipo_origen INT NULL REFERENCES tpry_rel_equipo(id_rel_equipo) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS motivo_asignacion VARCHAR(40) NOT NULL DEFAULT 'TITULAR',
  ADD COLUMN IF NOT EXISTS es_relevo_maquina BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_tpry_rel_equipo_origen
  ON tpry_rel_equipo(id_rel_equipo_origen)
  WHERE id_rel_equipo_origen IS NOT NULL;
