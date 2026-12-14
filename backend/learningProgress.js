const fs = require("node:fs");
const path = require("node:path");
const { generateTopics } = require("./documentTopics");
const isId = id => ["string","number"].includes(typeof id) && /^[1-9]\d*$/.test(String(id)) && Number(id) <= 2147483647;
const round = n => Math.round(n * 1000) / 1000;

function mergeRanges(ranges) {
  const merged = [];
  for (const [start, end] of ranges.sort((a,b) => a[0]-b[0])) {
    const last = merged.at(-1);
    if (!last || start > last[1]) merged.push([start,end]);
    else last[1] = Math.max(last[1],end);
  }
  return merged;
}

// One active player per recording. Retries carry the same session and sequence.
// Count time spent listening separately from coverage (the union of played intervals).
function updatePlayback(prev, event, now) {
  const { session, seq, position, segments } = event;
  const d = prev.duration;
  if (typeof session !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(session) ||
      !Number.isSafeInteger(seq) || seq < 0 || !Number.isFinite(position) ||
      position < 0 || position > d + .02 || !Array.isArray(segments) || segments.length > 100) return null;
  if (prev.session === session && seq <= prev.seq) return prev;
  if (seq === 0) {
    if (segments.length) return null;
    return { ...prev, session, seq, opened:now, elapsed:0 };
  }
  if (prev.session !== session || seq !== prev.seq + 1) return null;
  const ranges = [...(prev.ranges || [])];
  let seconds = 0;
  for (const segment of segments) {
    if (!Array.isArray(segment) || segment.length !== 3 || !segment.every(Number.isFinite)) return null;
    const [a,b,rate] = segment;
    if (a < 0 || b <= a || b > d + .02 || ![0.75,1,1.25,1.5].includes(rate)) return null;
    ranges.push([a, Math.min(b,d)]);
    seconds += (b-a)/rate;
  }
  const elapsed = prev.elapsed + seconds;
  if (elapsed > (now-prev.opened)/1000 + .5) return null;
  const merged = mergeRanges(ranges);
  const covered = merged.reduce((sum,[a,b])=>sum+b-a,0);
  const stamp = new Date(now).toISOString();
  return { ...prev, seq, elapsed, position:Math.min(position,d), ranges:merged,
    listened:round((prev.listened || 0) + seconds),
    percent: covered >= d - Math.min(.08,d*.005) ? 100 : Math.floor(100*covered/d),
    started:prev.started || (seconds > 0 ? stamp : null),
    updated:seconds > 0 ? stamp : prev.updated };
}

module.exports = function registerProgress(app, pool, auth, uploadDir) {
  app.post("/api/progress/topic", auth, async (req,res) => {
    const { subjectId, documentId, topicKey, action } = req.body || {};
    if (!isId(subjectId) || !isId(documentId) || typeof topicKey !== "string" ||
        !["open","complete"].includes(action)) return res.status(400).json({message:"Invalid learning context."});
    const ids = [req.userId,subjectId,documentId];
    const {rows} = await pool.query("SELECT id,cleaned_text FROM student_documents WHERE user_id=$1 AND subject_id=$2 AND id=$3",ids);
    if (!rows[0] || !generateTopics(rows[0]).some(t=>t.id===topicKey)) {
      return res.status(404).json({message:"This topic is no longer available."});
    }
    const saved = await pool.query(`INSERT INTO student_topic_progress AS p
      (user_id,subject_id,document_id,topic_key,completed_at)
      SELECT user_id,subject_id,id,$4,CASE WHEN $5 THEN now() END FROM student_documents
      WHERE user_id=$1 AND subject_id=$2 AND id=$3
      ON CONFLICT (user_id,subject_id,document_id,topic_key) DO UPDATE
      SET last_opened_at=now(), completed_at=COALESCE(p.completed_at,EXCLUDED.completed_at)
      RETURNING started_at,completed_at`, [...ids,topicKey,action==="complete"]);
    if (!saved.rowCount) return res.sendStatus(404);
    res.json(saved.rows[0]);
  });

  app.get("/api/progress/recording",auth,async(req,res)=>{
    const {documentId,subjectId,topicKey} = req.query;
    if (!isId(documentId) || !isId(subjectId) || typeof topicKey !== "string") return res.sendStatus(400);
    const {rows}=await pool.query(`SELECT a.filename,a.playback,a.completed_at,d.file_name
      FROM student_audio a JOIN student_documents d ON d.user_id=a.user_id AND d.subject_id=a.subject_id
      AND a.playback->>'documentId'=d.id::text
      WHERE a.user_id=$1 AND a.subject_id=$2 AND d.id=$3 AND a.topic_key=$4
      ORDER BY a.playback->>'updated' DESC NULLS LAST, a.playback->>'created' DESC`,
      [req.userId,subjectId,documentId,topicKey]);
    const row=rows.find(r=>fs.existsSync(path.join(uploadDir,"audio",r.filename)));
    if (!row) return res.json(null);
    const {text,title,duration,position,sourceOnly}=row.playback;
    res.json({lecture:{text,title,topic:title,topicKey,sourceOnly,fileName:row.file_name,documentId:Number(documentId),subjectId:Number(subjectId)},
      audioUrl:"/uploads/audio/"+row.filename,filename:row.filename,durationSeconds:duration,
      position:row.completed_at || position>=duration ? 0 : position || 0});
  });

  app.post("/api/progress/audio/:filename",auth,async(req,res)=>{
    const {filename}=req.params;
    if (!/^[a-f0-9]{32}\.wav$/.test(filename)) return res.sendStatus(400);
    const {rows}=await pool.query(`SELECT a.playback FROM student_audio a JOIN student_documents d
      ON a.user_id=d.user_id AND a.subject_id=d.subject_id AND a.playback->>'documentId'=d.id::text
      WHERE a.user_id=$1 AND a.filename=$2`,[req.userId,filename]);
    if (!rows.length) return res.sendStatus(404);
    const prev=rows[0].playback;
    const next=updatePlayback(prev,req.body || {},Date.now());
    if (!next) return res.status(400).json({message:"Invalid or outdated playback report."});
    if (prev !== next) {
      const saved=await pool.query(`UPDATE student_audio SET playback=$3,
        completed_at=CASE WHEN $4 THEN COALESCE(completed_at,now()) ELSE completed_at END
        WHERE user_id=$1 AND filename=$2 AND playback=$5::jsonb`,
        [req.userId,filename,next,next.percent===100,prev]);
      if (!saved.rowCount) return res.sendStatus(409);
    }
    res.json({percent:next.percent || 0,position:next.position || 0,listened:next.listened || 0});
  });

  app.get("/api/progress/overview",auth,async(req,res)=>{
    const query=async sql=>(await pool.query(sql,[req.userId])).rows;
    const subjects=await query("SELECT id,name FROM subjects WHERE user_id=$1 ORDER BY id");
    const documents=await query("SELECT id,subject_id,file_name,kind,created_at,cleaned_text FROM student_documents WHERE user_id=$1 ORDER BY id DESC");
    const states=await query("SELECT * FROM student_topic_progress WHERE user_id=$1");
    const quizzes=await query("SELECT subject_id,attempt_id,topic_key,completed_at,score,review FROM student_quiz_attempts WHERE user_id=$1 ORDER BY completed_at DESC,attempt_id DESC");
    const lectures=await query(`SELECT subject_id,topic_key,completed_at,playback - 'text' - 'ranges' - 'session' AS playback
      FROM student_audio WHERE user_id=$1 AND (completed_at IS NOT NULL OR playback->>'started' IS NOT NULL)`);
    const lookup=new Map(states.map(s=>[[s.subject_id,s.document_id,s.topic_key].join(":"),s]));
    const files=documents.map(doc=>{
      const {cleaned_text,...file}=doc;
      const topics=generateTopics(doc).map(({id,name})=>{
        const state=lookup.get([doc.subject_id,doc.id,id].join(":"));
        return {id,name,started:state?.started_at,opened:state?.last_opened_at,completed:state?.completed_at};
      });
      return {...file,topics};
    });
    res.json({subjects,files,quizzes,lectures});
  });
};
