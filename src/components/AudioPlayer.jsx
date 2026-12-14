import usePlayback from "./usePlayback.js";
﻿import React, { useEffect, useMemo, useRef, useState } from "react";

export const formatTime = seconds =>
  Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");

export default function AudioPlayer({ url, duration, sentences, filename, position, remember }) {
  const audioRef = useRef(null);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [playbackError, setPlaybackError] = useState("");
  const saveError = usePlayback(audioRef, filename, remember);
  const total = length || Number(duration) || 0;

  // The recording has no timestamps. Approximate sentence starts by word count.
  const starts = useMemo(() => {
    let words = 0;
    const offsets = sentences.map(sentence => {
      const start = words;
      words += sentence.split(/\s+/).length;
      return start;
    });
    return offsets.map(offset => total * offset / words);
  }, [sentences, total]);
  // Browsers round seek times to media samples. Treat sub-millisecond drift as the boundary.
  const active = total ? starts.findLastIndex(start => start <= time + 0.001) : 0;

  const transcript = useRef(null);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    return () => {
      audio.pause();
    };
  }, [url]);

  useEffect(() => {
    const box = transcript.current;
    const part = box?.querySelector('[aria-current="true"]');
    if (!part || !playing) return;
    const rect = part.getBoundingClientRect();
    const bounds = box.getBoundingClientRect();
    if (rect.top < bounds.top || rect.bottom > bounds.bottom) box.scrollTop += rect.top - bounds.top - 8;
  }, [active, playing]);

  function seek(position) {
    if (!length || !Number.isFinite(position)) return;
    position = Math.max(0, Math.min(position, length));
    audioRef.current.currentTime = position;
    setTime(position);
  }

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio.paused) return audio.pause();
    try {
      await audio.play();
    } catch {
      setPlaybackError("The audio could not be played. Try again.");
    }
  }

  const timestamp = formatTime(time) + " / " + formatTime(total);

  return (
    <>
      {url && (
        <>
          <audio
            ref={audioRef}
            src={url}
            preload="metadata"
            onLoadedMetadata={({ currentTarget }) => {
              if (Number.isFinite(currentTarget.duration)) setLength(currentTarget.duration);
              currentTarget.playbackRate = rate;
              if (position && position < currentTarget.duration) currentTarget.currentTime = position;
            }}
            onTimeUpdate={({ currentTarget }) => setTime(currentTarget.currentTime)}
            onEnded={() => { setPlaying(false); }}
            onPause={() => setPlaying(false)}
            onPlay={() => { setPlaying(true); setPlaybackError(""); }}
            onError={() => setPlaybackError("The audio file could not be loaded.")}
          />
          <input
            className="audio-progress"
            type="range"
            aria-label="Seek lecture"
            aria-valuetext={timestamp}
            min={0}
            max={total}
            step="0.01"
            disabled={!length}
            value={Math.min(time, total)}
            onChange={event => seek(Number(event.target.value))}
            style={{ "--progress": (total ? time / total * 100 : 0) + "%" }}
          />
          <div className="audio-controls">
            <button aria-label="Previous sentence" disabled={!length || active <= 0}
              onClick={() => seek(starts[active - 1])}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h2v14H3zM5 12l8-7v14zm8 0 8-7v14z"/></svg>
            </button>
            <button className="audio-play" onClick={togglePlay} aria-label={playing ? "Pause lecture" : "Play lecture"}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={playing ? "M5 3h5v18H5zm9 0h5v18h-5z" : "M5 2l18 10L5 22z"}/>
              </svg>
            </button>
            <button aria-label="Next sentence" disabled={!length || active >= starts.length - 1}
              onClick={() => seek(starts[active + 1])}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 5h-2v14h2zM19 12l-8-7v14zm-8 0L3 5v14z"/></svg>
            </button>
            <select aria-label="Playback speed" value={rate} onChange={event => {
              const speed = Number(event.target.value);
              audioRef.current.playbackRate = speed;
              setRate(speed);
            }}>
              {[0.75, 1, 1.25, 1.5].map(speed => <option key={speed} value={speed}>{speed}&times;</option>)}
            </select>
            <span aria-label="Playback time">{timestamp}</span>
          </div>
          <div className="audio-skip">
            <button disabled={!length} aria-label="Back 10 seconds" onClick={() => seek(audioRef.current.currentTime - 10)}>&minus;10 s</button>
            <button disabled={!length} aria-label="Forward 10 seconds" onClick={() => seek(audioRef.current.currentTime + 10)}>+10 s</button>
            <small className="muted">Kokoro &middot; Part {active + 1} of {sentences.length}</small>
          </div>
          {saveError && <p role="alert">{saveError}</p>}
          {playbackError && <p className="err" role="alert">{playbackError} <button className="pill" onClick={() => { setPlaybackError(""); audioRef.current.load(); }}>Reload audio</button></p>}
        </>
      )}
      <section ref={transcript} className="audio-transcript" aria-label="Lecture transcript">
        {sentences.map((sentence, index) => (
          <React.Fragment key={index}>
            <span
              role={length ? "button" : undefined}
              tabIndex={length ? 0 : undefined}
              onKeyDown={event => {
                if (length && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                  seek(starts[index]);
                }
              }}
              className={index < active ? "past" : undefined}
              aria-current={length && index === active ? "true" : undefined}
              onClick={() => length && seek(starts[index])}>{sentence}</span>{" "}
          </React.Fragment>
        ))}
      </section>
    </>
  );
}
