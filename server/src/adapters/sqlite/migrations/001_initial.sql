-- ============ Banderas y perfil ============
CREATE TABLE app_kv (
  key   TEXT PRIMARY KEY,                -- 'last_backup_day', 'legacy_bridge_done_at', ...
  value TEXT NOT NULL
);

CREATE TABLE profile (
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  name             TEXT    NOT NULL DEFAULT '',
  exam_date        TEXT,                                            -- 'YYYY-MM-DD' o NULL
  daily_goal_xp    INTEGER NOT NULL DEFAULT 50 CHECK (daily_goal_xp BETWEEN 10 AND 200 AND daily_goal_xp % 10 = 0),
  theme            TEXT    NOT NULL DEFAULT 'system' CHECK (theme IN ('system','light','dark')),
  motion           TEXT    NOT NULL DEFAULT 'system' CHECK (motion IN ('system','reduce','full')),
  confetti         INTEGER NOT NULL DEFAULT 1 CHECK (confetti IN (0,1)),         -- §0.2
  album_seen_at    INTEGER,                                         -- §0.2; NULL = álbum nunca abierto
  onboarding_done  INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_done IN (0,1)),
  ai_consent_at    INTEGER,                                         -- NULL = sin consentimiento
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);

CREATE TABLE app_secret (                                           -- nunca sale del servidor
  name            TEXT PRIMARY KEY CHECK (name IN ('anthropic_api_key')),
  value           TEXT    NOT NULL,
  updated_at      INTEGER NOT NULL,
  last_tested_at  INTEGER,
  last_test_ok    INTEGER CHECK (last_test_ok IN (0,1))
);

-- ============ Proyección del contenido (desechable) ============
CREATE TABLE content_meta (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  hash         TEXT    NOT NULL,
  loaded_at    INTEGER NOT NULL,
  counts_json  TEXT    NOT NULL
);

CREATE TABLE content_task (
  id            TEXT PRIMARY KEY,
  type          TEXT    NOT NULL,
  paper         TEXT    NOT NULL CHECK (paper IN ('rue','writing','listening','speaking')),
  part          INTEGER,
  pool          TEXT    NOT NULL CHECK (pool IN ('practice','mock','minitest')),
  title         TEXT    NOT NULL,
  difficulty    INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  tags_json     TEXT    NOT NULL DEFAULT '[]',
  topic_id      TEXT,
  public_json   TEXT    NOT NULL,          -- lo que ve el cliente (sin claves)
  private_json  TEXT    NOT NULL,          -- p. ej. modelAnswer de Writing
  sort_order    INTEGER NOT NULL
);
CREATE INDEX ix_content_task_type ON content_task(type, pool, sort_order);

CREATE TABLE content_question (
  id              TEXT PRIMARY KEY,                                  -- '<taskId>.<n>'
  task_id         TEXT    NOT NULL REFERENCES content_task(id) ON DELETE CASCADE,
  n               INTEGER NOT NULL,
  component       TEXT    NOT NULL CHECK (component IN ('reading','use-of-english','listening')),
  format          TEXT    NOT NULL CHECK (format IN ('choice','text','kwt')),
  marks           INTEGER NOT NULL CHECK (marks IN (1,2)),
  key_json        TEXT    NOT NULL,
  explanation_es  TEXT    NOT NULL,
  tags_json       TEXT    NOT NULL DEFAULT '[]',
  review_mode     TEXT    NOT NULL CHECK (review_mode IN ('item','task')),
  context_json    TEXT                                               -- contexto público para repaso suelto
);
CREATE INDEX ix_content_question_task ON content_question(task_id, n);

CREATE TABLE content_theory (
  id            TEXT PRIMARY KEY,
  kind          TEXT    NOT NULL CHECK (kind IN ('grammar','guide')),
  title         TEXT    NOT NULL,
  payload_json  TEXT    NOT NULL,
  sort_order    INTEGER NOT NULL
);

CREATE TABLE content_deck (
  id            TEXT PRIMARY KEY,                                    -- 'collocations' | 'phrasal-verbs' | 'word-formation'
  title         TEXT    NOT NULL,
  payload_json  TEXT    NOT NULL,
  sort_order    INTEGER NOT NULL
);

CREATE TABLE content_vocab_card (
  id            TEXT PRIMARY KEY,
  deck          TEXT    NOT NULL REFERENCES content_deck(id) ON DELETE CASCADE,
  payload_json  TEXT    NOT NULL,
  sort_order    INTEGER NOT NULL
);

CREATE TABLE content_exam (
  id            TEXT PRIMARY KEY,
  title         TEXT    NOT NULL,
  payload_json  TEXT    NOT NULL,
  sort_order    INTEGER NOT NULL
);

CREATE VIRTUAL TABLE content_search USING fts5(
  kind UNINDEXED,                         -- 'theory' | 'task' | 'vocab'
  ref_id UNINDEXED,
  title,
  body,
  tags,
  tokenize = 'unicode61 remove_diacritics 2'
);

-- ============ Práctica e intentos ============
CREATE TABLE practice_session (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id          TEXT    NOT NULL,
  mode             TEXT    NOT NULL CHECK (mode IN ('practice','review','minitest','mock')),
  exam_session_id  INTEGER REFERENCES exam_session(id) ON DELETE SET NULL,
  question_count   INTEGER NOT NULL,
  answered_count   INTEGER NOT NULL DEFAULT 0,
  score            REAL,
  max_score        INTEGER,
  started_at       INTEGER NOT NULL,
  finished_at      INTEGER
);
CREATE INDEX ix_session_task ON practice_session(task_id, started_at);

CREATE TABLE question_attempt (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id        INTEGER NOT NULL REFERENCES practice_session(id) ON DELETE CASCADE,
  question_id       TEXT    NOT NULL,
  task_id           TEXT    NOT NULL,
  task_type         TEXT    NOT NULL,
  component         TEXT    NOT NULL,
  mode              TEXT    NOT NULL,
  response_json     TEXT    NOT NULL,
  score             INTEGER NOT NULL CHECK (score >= 0),
  max_score         INTEGER NOT NULL CHECK (max_score IN (1,2)),
  is_correct        INTEGER NOT NULL CHECK (is_correct IN (0,1)),          -- score = max_score
  is_first_attempt  INTEGER NOT NULL CHECK (is_first_attempt IN (0,1)),
  accepted_by_user  INTEGER NOT NULL DEFAULT 0 CHECK (accepted_by_user IN (0,1)),
  answered_at       INTEGER NOT NULL,
  day_key           TEXT    NOT NULL,
  UNIQUE (session_id, question_id)
);
-- La regla "solo el primer intento cuenta" también la garantiza la base de datos:
CREATE UNIQUE INDEX ux_attempt_first ON question_attempt(question_id) WHERE is_first_attempt = 1;
CREATE INDEX ix_attempt_first_type ON question_attempt(is_first_attempt, task_type);
CREATE INDEX ix_attempt_day ON question_attempt(day_key);

CREATE TABLE user_accepted_answer (            -- respuestas que el usuario marcó como válidas
  question_id  TEXT    NOT NULL,
  answer_norm  TEXT    NOT NULL,
  created_at   INTEGER NOT NULL,
  PRIMARY KEY (question_id, answer_norm)
);

CREATE TABLE content_flag (                    -- "creo que esta clave está mal"
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id      TEXT    NOT NULL,
  question_id  TEXT,
  response     TEXT,
  note         TEXT    NOT NULL DEFAULT '',
  created_at   INTEGER NOT NULL
);

CREATE TABLE theory_progress (
  topic_id  TEXT PRIMARY KEY,
  read_at   INTEGER NOT NULL
);

-- ============ Días, XP e insignias ============
CREATE TABLE study_day (
  day_key         TEXT PRIMARY KEY,
  xp              INTEGER NOT NULL DEFAULT 0,
  first_score     REAL    NOT NULL DEFAULT 0,     -- suma de puntos de primeros intentos objetivos
  first_max       INTEGER NOT NULL DEFAULT 0,
  review_count    INTEGER NOT NULL DEFAULT 0,
  activity_count  INTEGER NOT NULL DEFAULT 0,
  tasks_completed INTEGER NOT NULL DEFAULT 0,     -- tareas terminadas, entregas y autoevaluaciones
  vocab_reviews   INTEGER NOT NULL DEFAULT 0,
  minutes         REAL    NOT NULL DEFAULT 0,     -- tiempo de estudio estimado (§6.14)
  goal_met        INTEGER NOT NULL DEFAULT 0 CHECK (goal_met IN (0,1)),
  legacy          INTEGER NOT NULL DEFAULT 0 CHECK (legacy IN (0,1))
);

CREATE TABLE xp_event (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  occurred_at      INTEGER NOT NULL,
  day_key          TEXT    NOT NULL,
  source           TEXT    NOT NULL,
  amount           INTEGER NOT NULL CHECK (amount >= 0),
  ref_type         TEXT,
  ref_id           TEXT,
  idempotency_key  TEXT UNIQUE
);
CREATE INDEX ix_xp_day ON xp_event(day_key);

CREATE TABLE badge_unlock (
  badge_id      TEXT PRIMARY KEY,
  unlocked_at   INTEGER NOT NULL,
  context_json  TEXT    NOT NULL DEFAULT '{}'
);

-- ============ Repaso espaciado ============
CREATE TABLE srs_card (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  kind              TEXT    NOT NULL CHECK (kind IN ('error','vocab')),
  ref_id            TEXT    NOT NULL,             -- question_id o id de tarjeta de vocabulario
  box               INTEGER NOT NULL CHECK (box BETWEEN 1 AND 6),
  due_day           TEXT    NOT NULL,
  retired           INTEGER NOT NULL DEFAULT 0 CHECK (retired IN (0,1)),
  lapses            INTEGER NOT NULL DEFAULT 0,
  reviews           INTEGER NOT NULL DEFAULT 0,
  created_at        INTEGER NOT NULL,
  created_day       TEXT    NOT NULL,
  last_reviewed_at  INTEGER,
  UNIQUE (kind, ref_id)
);
CREATE INDEX ix_srs_due ON srs_card(kind, retired, due_day);

CREATE TABLE srs_review (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id      INTEGER NOT NULL REFERENCES srs_card(id) ON DELETE CASCADE,
  kind         TEXT    NOT NULL,
  grade        TEXT    NOT NULL CHECK (grade IN ('again','hard','good','easy')),
  box_before   INTEGER NOT NULL,
  box_after    INTEGER NOT NULL,
  reviewed_at  INTEGER NOT NULL,
  day_key      TEXT    NOT NULL
);
CREATE INDEX ix_srs_review_day ON srs_review(kind, day_key);

-- ============ Plan diario ============
CREATE TABLE daily_plan (
  day_key       TEXT PRIMARY KEY,
  generated_at  INTEGER NOT NULL,
  plan_json     TEXT    NOT NULL                  -- DailyPlan sin progreso (§6.9)
);

-- ============ Simulacros ============
CREATE TABLE exam_session (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id        TEXT    NOT NULL,
  status         TEXT    NOT NULL CHECK (status IN ('in_progress','completed','abandoned')),
  allow_pause    INTEGER NOT NULL DEFAULT 0 CHECK (allow_pause IN (0,1)),
  current_paper  TEXT    CHECK (current_paper IN ('rue','writing','listening','speaking')),
  papers_json    TEXT    NOT NULL,     -- {rue:{status,timer:{remainingMs,endsAt,lastTickAt}}, writing:{...,part2TaskId}, ...}
  started_at     INTEGER NOT NULL,
  finished_at    INTEGER,
  overall_scale  INTEGER,
  grade          TEXT
);
CREATE UNIQUE INDEX ux_exam_in_progress ON exam_session(exam_id) WHERE status = 'in_progress';

CREATE TABLE exam_answer (                     -- respuestas editables mientras el paper está abierto
  exam_session_id  INTEGER NOT NULL REFERENCES exam_session(id) ON DELETE CASCADE,
  question_id      TEXT    NOT NULL,
  response_json    TEXT    NOT NULL,
  updated_at       INTEGER NOT NULL,
  PRIMARY KEY (exam_session_id, question_id)
);

CREATE TABLE exam_paper_result (
  exam_session_id    INTEGER NOT NULL REFERENCES exam_session(id) ON DELETE CASCADE,
  paper              TEXT    NOT NULL CHECK (paper IN ('rue','writing','listening','speaking')),
  status             TEXT    NOT NULL CHECK (status IN ('scored','awaiting_self_assessment')),
  components_json    TEXT    NOT NULL,     -- {"reading":{"raw":30,"max":42,"scale":169}, "use-of-english":{...}}
  breakdown_json     TEXT    NOT NULL,     -- [{part, type, score, max}]
  completed_at       INTEGER NOT NULL,
  PRIMARY KEY (exam_session_id, paper)
);

-- ============ Writing ============
CREATE TABLE writing_submission (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id              TEXT    NOT NULL,
  genre                TEXT    NOT NULL CHECK (genre IN ('essay','article','email','letter','report','review')),
  exam_session_id      INTEGER REFERENCES exam_session(id) ON DELETE SET NULL,
  status               TEXT    NOT NULL CHECK (status IN ('draft','submitted')),
  text                 TEXT    NOT NULL DEFAULT '',
  word_count           INTEGER NOT NULL DEFAULT 0,
  version              INTEGER NOT NULL DEFAULT 1,
  is_first_submission  INTEGER NOT NULL DEFAULT 0 CHECK (is_first_submission IN (0,1)),
  self_scores_json     TEXT,               -- {content, communicativeAchievement, organisation, language}
  self_total           INTEGER CHECK (self_total BETWEEN 0 AND 20),
  ai_status            TEXT    NOT NULL DEFAULT 'none' CHECK (ai_status IN ('none','pending','done','error')),
  ai_feedback_json     TEXT,
  ai_model             TEXT,
  ai_error_code        TEXT,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL,
  submitted_at         INTEGER,
  submitted_day        TEXT
);
CREATE INDEX ix_writing_task ON writing_submission(task_id, status);
CREATE UNIQUE INDEX ux_writing_first ON writing_submission(task_id) WHERE is_first_submission = 1;

CREATE TABLE ai_request (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id  INTEGER NOT NULL REFERENCES writing_submission(id) ON DELETE CASCADE,
  requested_at   INTEGER NOT NULL,
  day_key        TEXT    NOT NULL,
  model          TEXT    NOT NULL,
  status         TEXT    NOT NULL CHECK (status IN ('pending','ok','error')),
  error_code     TEXT,
  input_tokens   INTEGER,
  output_tokens  INTEGER,
  finished_at    INTEGER
);
CREATE INDEX ix_ai_request_day ON ai_request(day_key);

-- ============ Speaking ============
CREATE TABLE speaking_recording (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id          TEXT    NOT NULL,
  part             INTEGER NOT NULL CHECK (part BETWEEN 1 AND 4),
  prompt_index     INTEGER NOT NULL DEFAULT 0,
  exam_session_id  INTEGER REFERENCES exam_session(id) ON DELETE SET NULL,
  file_name        TEXT    NOT NULL UNIQUE,      -- '<id>.<ext>', generado por el servidor
  mime_type        TEXT    NOT NULL,
  duration_ms      INTEGER NOT NULL,
  size_bytes       INTEGER NOT NULL,
  created_at       INTEGER NOT NULL
);
CREATE INDEX ix_recording_task ON speaking_recording(task_id, created_at);

CREATE TABLE speaking_assessment (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  scope             TEXT    NOT NULL CHECK (scope IN ('task','exam')),
  task_id           TEXT,                       -- obligatorio si scope = 'task'
  part              INTEGER CHECK (part BETWEEN 1 AND 4),
  exam_session_id   INTEGER REFERENCES exam_session(id) ON DELETE SET NULL,  -- obligatorio si scope = 'exam'
  scores_json       TEXT    NOT NULL,           -- {grammarVocabulary, discourseManagement, pronunciation, interactiveCommunication, globalAchievement}
  raw_total         INTEGER NOT NULL CHECK (raw_total BETWEEN 0 AND 60),   -- 2·(GV+DM+P+IC) + 4·GA
  is_first          INTEGER NOT NULL CHECK (is_first IN (0,1)),
  notes             TEXT    NOT NULL DEFAULT '',
  created_at        INTEGER NOT NULL,
  day_key           TEXT    NOT NULL,
  CHECK ((scope = 'task' AND task_id IS NOT NULL) OR (scope = 'exam' AND exam_session_id IS NOT NULL))
);
CREATE UNIQUE INDEX ux_speaking_first ON speaking_assessment(task_id) WHERE is_first = 1 AND scope = 'task';

-- ============ Migración desde la v1 ============
CREATE TABLE legacy_import (
  source_key    TEXT PRIMARY KEY,               -- 'b2prep_state_v2'
  imported_at   INTEGER NOT NULL,
  payload_json  TEXT    NOT NULL,               -- estado saneado tal cual llegó
  summary_json  TEXT    NOT NULL
);
