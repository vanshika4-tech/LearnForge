ALTER TABLE users
  ADD COLUMN branch text,
  ADD COLUMN semester integer CHECK (semester BETWEEN 1 AND 20);

ALTER TABLE documents
  ADD COLUMN topics_analyzed_at timestamptz,
  ADD CONSTRAINT documents_id_user_subject_unique UNIQUE (id, user_id, subject_id);

CREATE TABLE student_note_topics (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  document_id integer NOT NULL,
  user_id integer NOT NULL,
  subject_id integer NOT NULL,
  title text NOT NULL,
  rank integer NOT NULL CHECK (rank > 0),
  passages jsonb NOT NULL CHECK (jsonb_typeof(passages) = 'array' AND jsonb_array_length(passages) > 0),
  summary jsonb,
  summary_viewed_at timestamptz,
  lecture_text text,
  quiz jsonb,
  UNIQUE (document_id, title),
  UNIQUE (id, user_id, subject_id),
  FOREIGN KEY (document_id, user_id, subject_id) REFERENCES documents(id, user_id, subject_id)
);
CREATE INDEX student_note_topics_subject_idx ON student_note_topics (user_id, subject_id, rank, id);

ALTER TABLE student_audio
  ADD COLUMN note_topic_id integer,
  ADD COLUMN duration_seconds numeric CHECK (duration_seconds > 0),
  ADD CONSTRAINT student_audio_note_topic_owner_fk FOREIGN KEY (note_topic_id, user_id, subject_id)
    REFERENCES student_note_topics(id, user_id, subject_id);
CREATE UNIQUE INDEX student_audio_note_topic_idx ON student_audio (note_topic_id) WHERE note_topic_id IS NOT NULL;

ALTER TABLE student_quiz_attempts
  ADD COLUMN note_topic_id integer,
  ADD COLUMN review jsonb,
  ADD CONSTRAINT student_attempt_note_topic_owner_fk FOREIGN KEY (note_topic_id, user_id, subject_id)
    REFERENCES student_note_topics(id, user_id, subject_id);
CREATE INDEX student_attempt_note_topic_idx ON student_quiz_attempts (note_topic_id, completed_at);
