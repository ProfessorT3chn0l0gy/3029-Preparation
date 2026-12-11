PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS students(number TEXT PRIMARY KEY, section TEXT NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, role TEXT NOT NULL, student TEXT REFERENCES students(number), expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS limits(id TEXT PRIMARY KEY, hits INTEGER NOT NULL, until_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY, student TEXT NOT NULL REFERENCES students(number), mode TEXT NOT NULL, plan TEXT NOT NULL, version TEXT NOT NULL, started INTEGER NOT NULL, updated INTEGER NOT NULL, ended INTEGER, done INTEGER NOT NULL DEFAULT 0, score INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS attempt_student ON attempts(student,started);
CREATE TABLE IF NOT EXISTS answers(seq INTEGER PRIMARY KEY AUTOINCREMENT, attempt TEXT NOT NULL REFERENCES attempts(id), pos INTEGER NOT NULL, item TEXT NOT NULL, picked TEXT NOT NULL, correct INTEGER NOT NULL, at INTEGER NOT NULL, retry_item TEXT, UNIQUE(attempt,pos));
CREATE INDEX IF NOT EXISTS answer_question ON answers(item,seq);
CREATE TRIGGER IF NOT EXISTS answer_order BEFORE INSERT ON answers
WHEN NOT EXISTS (SELECT 1 FROM answers WHERE attempt=NEW.attempt AND pos=NEW.pos)
AND NOT EXISTS (SELECT 1 FROM attempts WHERE id=NEW.attempt AND ended IS NULL AND done=NEW.pos AND json_extract(plan,'$['||NEW.pos||']')=NEW.item)
BEGIN SELECT RAISE(ABORT,'out of order'); END;
CREATE TRIGGER IF NOT EXISTS answer_total AFTER INSERT ON answers BEGIN
UPDATE attempts SET plan=CASE WHEN NEW.retry_item IS NULL THEN plan ELSE json_insert(plan,'$[#]',NEW.retry_item) END,done=done+1,score=score+NEW.correct,updated=NEW.at WHERE id=NEW.attempt;
UPDATE attempts SET ended=NEW.at WHERE id=NEW.attempt AND done=json_array_length(plan);
END;
CREATE TABLE IF NOT EXISTS focus(student TEXT PRIMARY KEY REFERENCES students(number), view TEXT NOT NULL, attempt TEXT, pos INTEGER, phase TEXT NOT NULL, last INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS activity(student TEXT NOT NULL REFERENCES students(number),attempt TEXT NOT NULL,pos INTEGER NOT NULL,phase TEXT NOT NULL,ms INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(student,attempt,pos,phase));
CREATE VIEW IF NOT EXISTS first_answers AS SELECT * FROM (SELECT a.*,t.student,t.mode,ROW_NUMBER() OVER(PARTITION BY t.student,a.item ORDER BY a.seq) AS exposure FROM answers a JOIN attempts t ON t.id=a.attempt) WHERE exposure=1;

CREATE TABLE IF NOT EXISTS notes(student TEXT PRIMARY KEY REFERENCES students(number), body TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS page_codes(
 code TEXT PRIMARY KEY, challenge TEXT NOT NULL, student TEXT NOT NULL REFERENCES students(number), expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS page_code_expiry ON page_codes(expires);
