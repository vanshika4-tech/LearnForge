ALTER TABLE subjects ADD COLUMN user_id integer REFERENCES users(id);
ALTER TABLE subjects ADD CONSTRAINT subjects_id_user_unique UNIQUE (id, user_id);
ALTER TABLE subjects ADD CONSTRAINT subjects_owner_required CHECK (user_id IS NOT NULL) NOT VALID;
CREATE INDEX subjects_user_idx ON subjects (user_id, id);

ALTER TABLE documents ADD COLUMN kind text;
ALTER TABLE documents ALTER COLUMN kind SET DEFAULT 'notes';
ALTER TABLE documents ADD CONSTRAINT documents_kind_check CHECK (kind IS NOT NULL AND kind IN ('notes', 'pyq')) NOT VALID;
ALTER TABLE documents ADD CONSTRAINT documents_owner_required
  CHECK (user_id IS NOT NULL AND subject_id IS NOT NULL) NOT VALID;
ALTER TABLE documents ADD CONSTRAINT documents_owned_subject
  FOREIGN KEY (subject_id, user_id) REFERENCES subjects(id, user_id) NOT VALID;
CREATE INDEX documents_user_subject_idx ON documents (user_id, subject_id, id);

CREATE VIEW student_documents AS
SELECT documents.*
FROM documents JOIN subjects
  ON subjects.id = documents.subject_id AND subjects.user_id = documents.user_id;

CREATE TABLE student_audio (
  filename text PRIMARY KEY CHECK (filename ~ '^[a-f0-9]{32}[.]wav$'),
  user_id integer NOT NULL,
  subject_id integer NOT NULL,
  topic_key text NOT NULL,
  completed_at timestamptz,
  FOREIGN KEY (subject_id, user_id) REFERENCES subjects(id, user_id)
);

CREATE TABLE student_quiz_attempts (
  user_id integer NOT NULL,
  subject_id integer NOT NULL,
  attempt_id uuid NOT NULL,
  topic_key text NOT NULL,
  score integer NOT NULL CHECK (score BETWEEN 0 AND 100),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, subject_id, attempt_id),
  FOREIGN KEY (subject_id, user_id) REFERENCES subjects(id, user_id)
);
CREATE INDEX student_audio_owner_idx ON student_audio (user_id, subject_id, completed_at);
