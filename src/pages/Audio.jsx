import React, { useEffect, useRef, useState } from "react";
import { api } from "../api/learnforge.js";
import "./Audio.css";
import Btn from "../components/Btn.jsx";
import AudioPlayer, { formatTime } from "../components/AudioPlayer.jsx";

function splitParts(text) {
  const segmenter = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "sentence" }) : null;
  return text.split(/\n+/).flatMap(paragraph => segmenter
    ? Array.from(segmenter.segment(paragraph), ({ segment }) => segment.trim())
    : paragraph.split(/(?<=[.!?])\s+/)).filter(Boolean);
}

export default function Audio({ topics, topic, go, subjectId, documentId }) {
  const [library, setLibrary] = useState({});
  const [request, setRequest] = useState(null);
  const [failure, setFailure] = useState(null);
  const [pending, setPending] = useState(null);
  const items = topic.custom ? [topic, ...topics] : topics;
  const entry = library[topic.id];
  const error = failure?.id === topic.id ? failure : null;
  const busy = pending?.id === topic.id ? pending.label : "";
  const { lecture, audio, sentences } = entry || {};

  const positions = useRef(new Map());
  const urls = useRef(new Set());
  useEffect(() => {
    const owned = urls.current;
    return () => {
      owned.forEach(url => URL.revokeObjectURL(url));
      owned.clear();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const id = topic.id;
    const action = request?.id === id ? request.action : null;
    setFailure(null);
    setPending(null);
    if (audio && !action) return;
    if (lecture?.sourceOnly && !action) return;

    async function generate() {
      let data = lecture;
      let stage = "lecture";
      try {
        if (!data && action !== "lecture") {
          stage = "restore";
          setPending({id,label:"Checking saved lectures..."});
          const saved = await api.recording(id,subjectId,documentId,signal);
          if (saved) {
            if (signal.aborted) return URL.revokeObjectURL(saved.audio.url);
            urls.current.add(saved.audio.url);
            setLibrary(prev => ({...prev,[id]:{...saved,sentences:splitParts(saved.lecture.text)}}));
            return;
          }
          stage = "lecture";
        }
        if (!data || action === "lecture") {
          setPending({ id, label: "Preparing a lecture from your notes..." });
          data = await api.generateLecture(topic, subjectId, documentId, signal, action === "lecture");
          if (signal.aborted) return;
          const parts = splitParts(data.text);
          setLibrary(previous => ({ ...previous, [id]: { lecture: data, sentences: parts } }));
          if (data.sourceOnly) return;
        }
        stage = "audio";
        setPending({ id, label: "Generating speech with Kokoro..." });
        const recording = await api.generateAudio(data, signal);
        if (signal.aborted) {
          URL.revokeObjectURL(recording.url);
          return;
        }
        urls.current.add(recording.url);
        setLibrary(previous => ({ ...previous, [id]: { ...previous[id], audio: recording } }));
      } catch (err) {
        if (!signal.aborted) setFailure({ id, message: err.message, action: err.expired ? "lecture" : stage });
      } finally {
        if (!signal.aborted) setPending(null);
      }
    }

    // Let StrictMode discard its first mount before issuing an expensive request.
    const timer = setTimeout(generate, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [topic, subjectId, documentId, request]);

  function select(item) {
    if (item.id === topic.id) return;
    setRequest(null);
    go("audio", item);
  }

  return (
    <div className="audio-page">
      <button className="back" onClick={() => go(topic.custom ? "topics" : "learn", topic)}>
        &larr; {topic.name}
      </button>
      <h1>Audio lectures</h1>
      <p className="audio-hint">Click any sentence to jump to it.</p>
      <div className="audio-layout">
        <section className="audio-library" aria-label="Lecture playlist">
          {items.map(item => {
            const track = library[item.id];
            const count = track?.sentences.length;
            return (
              <button key={item.id} className="audio-entry" aria-current={item.id === topic.id}
                onClick={() => select(item)}>
                {item.name}
                <small>
                  {count ? count + (count === 1 ? " part" : " parts") : "Prepare lecture"}
                  {track?.audio && " \u00b7 " + formatTime(track.audio.duration)}
                </small>
              </button>
            );
          })}
        </section>
        <section className="audio-card" aria-labelledby="lecture-title">
          <h2 id="lecture-title">{lecture?.title || topic.name}</h2>
          {busy && <p role="status">{busy}</p>}
          {error && <div role="alert">
            <p className="err">{error.message}</p>
            {error.action && <Btn size="sm" onClick={() => setRequest({ id: topic.id, action: error.action })}>Retry</Btn>}
          </div>}
          {lecture?.sourceOnly && (
            audio ? <p className="muted">Original passages from {lecture.fileName}</p> :
            !busy && !error && <div>
              <p>{lecture.message} You can listen to the retrieved passages from {lecture.fileName}.</p>
              <div className="row" style={{ flexWrap: "wrap" }}>
                <Btn onClick={() => setRequest({ id: topic.id, action: "audio" })}>Generate audio from passages</Btn>
                <Btn variant="ghost" onClick={() => setRequest({ id: topic.id, action: "lecture" })}>Retry lecture</Btn>
              </div>
            </div>
          )}
          {lecture && <AudioPlayer key={topic.id} url={audio?.url} duration={audio?.duration}
            sentences={sentences}
            filename={audio?.filename} position={positions.current.get(topic.id) ?? audio?.position}
            remember={value => { positions.current.set(topic.id,value); }}
          />}
        </section>
      </div>
      {!topic.custom && <Btn style={{ marginTop: 16 }} onClick={() => go("quiz", topic)}>Take the quiz on this topic</Btn>}
    </div>
  );
}
