-- 002_v21.sql: LEARNISH v2.1 (docs/plan/MEJORAS.md §2.2).
-- Solo añade columnas con valor por defecto, tablas e índices. No reconstruye ninguna tabla.

-- ---------- Perfil (R3, R5, R9, R11, R14, R15, R19, R20) ----------
ALTER TABLE profile ADD COLUMN reading_size      TEXT    NOT NULL DEFAULT 'm'      CHECK (reading_size IN ('s','m','l','xl'));
ALTER TABLE profile ADD COLUMN contrast          TEXT    NOT NULL DEFAULT 'system' CHECK (contrast IN ('system','more'));
ALTER TABLE profile ADD COLUMN sounds            INTEGER NOT NULL DEFAULT 0        CHECK (sounds IN (0,1));
ALTER TABLE profile ADD COLUMN reminder_enabled  INTEGER NOT NULL DEFAULT 0        CHECK (reminder_enabled IN (0,1));
ALTER TABLE profile ADD COLUMN reminder_time     TEXT    NOT NULL DEFAULT '19:00'  CHECK (reminder_time GLOB '[0-2][0-9]:[0-5][0-9]' AND reminder_time <= '23:59');
ALTER TABLE profile ADD COLUMN speech_consent_at INTEGER;
ALTER TABLE profile ADD COLUMN tour_done_at      INTEGER;
ALTER TABLE profile ADD COLUMN target_scale      INTEGER NOT NULL DEFAULT 160      CHECK (target_scale IN (160,173,180));
ALTER TABLE profile ADD COLUMN weekly_seen_week  TEXT;

-- ---------- Clave de Anthropic cifrada en reposo (R16) ----------
ALTER TABLE app_secret ADD COLUMN cipher TEXT NOT NULL DEFAULT 'plain' CHECK (cipher IN ('plain','dpapi','aes-gcm'));
ALTER TABLE app_secret ADD COLUMN last4  TEXT;
UPDATE app_secret SET last4 = substr(value, -4) WHERE last4 IS NULL;

-- ---------- Evidencia de Reading 5 y 7 (R8) ----------
ALTER TABLE content_question ADD COLUMN evidence TEXT;   -- cita literal; NULL salvo rue.p5 y rue.p7
DELETE FROM content_meta;                                -- obliga a reproyectar content/ en este arranque

-- ---------- Búsqueda tolerante a erratas (R20) ----------
CREATE VIRTUAL TABLE content_search_terms USING fts5vocab('content_search', 'row');

-- ---------- Protectores de racha (R11) ----------
CREATE TABLE streak_freeze (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT    NOT NULL CHECK (kind IN ('earned','used')),
  day_key     TEXT    NOT NULL,      -- earned: día en que se ganó · used: día sin estudio que protege
  created_at  INTEGER NOT NULL,
  UNIQUE (kind, day_key)
);

-- ---------- Retos semanales (R20) ----------
CREATE TABLE weekly_challenge (
  week_start    TEXT    NOT NULL,    -- lunes 'YYYY-MM-DD'
  slot          INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 3),
  kind          TEXT    NOT NULL,
  target        INTEGER NOT NULL CHECK (target > 0),
  params_json   TEXT    NOT NULL DEFAULT '{}',
  xp            INTEGER NOT NULL CHECK (xp >= 0),
  created_at    INTEGER NOT NULL,
  completed_at  INTEGER,
  PRIMARY KEY (week_start, slot)
);

-- ---------- IA: registro común de llamadas (R10, R18, R19) ----------
CREATE TABLE ai_call (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  feature             TEXT    NOT NULL CHECK (feature IN ('explain','generate','generate_repair','speaking')),
  ref_type            TEXT,                    -- 'attempt' | 'generated_task' | 'speaking_task'
  ref_id              TEXT,
  day_key             TEXT    NOT NULL,
  model               TEXT    NOT NULL,
  status              TEXT    NOT NULL CHECK (status IN ('pending','ok','error')),
  error_code          TEXT,
  input_tokens        INTEGER,
  output_tokens       INTEGER,
  cache_read_tokens   INTEGER,
  cache_write_tokens  INTEGER,
  requested_at        INTEGER NOT NULL,
  finished_at         INTEGER
);
CREATE INDEX ix_ai_call_day ON ai_call(day_key, feature);

-- ---------- IA: explicaciones de errores (R10) ----------
CREATE TABLE ai_explanation (
  question_id   TEXT    NOT NULL,
  response_key  TEXT    NOT NULL,    -- 'choice:2' | 'text:<normalize(texto)>'
  key_hash      TEXT    NOT NULL,    -- 16 hex de sha256(key_json || explanation_es)
  model         TEXT    NOT NULL,
  payload_json  TEXT    NOT NULL,    -- { whyWrongEs, whyRightEs, tipEs }
  created_at    INTEGER NOT NULL,
  PRIMARY KEY (question_id, response_key)
);

-- ---------- IA: ítems generados (R18) ----------
CREATE TABLE generated_task (
  id             TEXT PRIMARY KEY,             -- '<slug>-ai-NNNN', p. ej. 'rue-p2-ai-0007'
  type           TEXT    NOT NULL CHECK (type IN ('rue.p1','rue.p2','rue.p3','rue.p4','rue.p5')),
  title          TEXT    NOT NULL,
  difficulty     INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  tags_json      TEXT    NOT NULL DEFAULT '[]',
  topic          TEXT,
  status         TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','flagged')),
  flag_note      TEXT,
  source_json    TEXT    NOT NULL,             -- JSON de autor completo tal como lo validó el validador
  public_json    TEXT    NOT NULL,             -- publicPayload proyectado (sin claves ni evidencias)
  warnings_json  TEXT    NOT NULL DEFAULT '[]',
  model          TEXT    NOT NULL,
  created_at     INTEGER NOT NULL,
  flagged_at     INTEGER
);
CREATE INDEX ix_generated_task_created ON generated_task(created_at);

CREATE TABLE generated_question (
  id              TEXT PRIMARY KEY,            -- '<taskId>.<n>'
  task_id         TEXT    NOT NULL REFERENCES generated_task(id) ON DELETE CASCADE,
  n               INTEGER NOT NULL,
  component       TEXT    NOT NULL CHECK (component IN ('reading','use-of-english')),
  format          TEXT    NOT NULL CHECK (format IN ('choice','text','kwt')),
  marks           INTEGER NOT NULL CHECK (marks IN (1,2)),
  key_json        TEXT    NOT NULL,
  explanation_es  TEXT    NOT NULL,
  evidence        TEXT,
  tags_json       TEXT    NOT NULL DEFAULT '[]',
  review_mode     TEXT    NOT NULL CHECK (review_mode IN ('item','task')),
  context_json    TEXT
);
CREATE INDEX ix_generated_question_task ON generated_question(task_id, n);

-- ---------- Speaking: transcripción y feedback de IA (R19) ----------
ALTER TABLE speaking_recording ADD COLUMN transcript      TEXT;
ALTER TABLE speaking_recording ADD COLUMN transcript_json TEXT;   -- { lang, engine, edited, confidence, wordCount, savedAt }

CREATE TABLE speaking_ai_feedback (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id             TEXT    NOT NULL,
  recording_ids_json  TEXT    NOT NULL,      -- [12, 13]
  transcripts_json    TEXT    NOT NULL,      -- [{ recordingId, promptIndex, text, wordCount }] tal como se enviaron
  feedback_json       TEXT    NOT NULL,
  model               TEXT    NOT NULL,
  created_at          INTEGER NOT NULL,
  day_key             TEXT    NOT NULL
);
CREATE INDEX ix_speaking_ai_feedback_task ON speaking_ai_feedback(task_id, created_at);
