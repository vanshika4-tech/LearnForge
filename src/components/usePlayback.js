import { useEffect, useState } from "react";
import { api } from "../api/learnforge.js";

export default function usePlayback(ref, filename, remember) {
  const [error,setError] = useState("");
  useEffect(() => {
    const audio = ref.current;
    if (!audio || !filename) return;
    const session = crypto.randomUUID();
    let seq = 0, running = false, segments = [], last, clock, rate, saved;
    function sample() {
      const now = performance.now(), end = audio.currentTime;
      // Discard discontinuities. A seek can fire timeupdate before seeking.
      if (running && !audio.seeking && end > last && end-last <= (now-clock)*rate/1000 + .08) {
        const prior = segments.at(-1);
        if (prior && prior[1] === last && prior[2] === rate) prior[1] = end;
        else segments.push([last,end,rate]);
      }
      clock = now;
      last = end;
      rate = audio.playbackRate;
    }
    function flush() {
      sample();
      if (seq && !segments.length && saved === last) return;
      saved = last;
      remember(audio.ended ? 0 : last);
      api.savePlayback(filename,{session,seq:seq++,position:last,segments})
        .catch(() => setError("Playback progress could not be saved. Reopen the lecture to reconnect."));
      segments = [];
    }
    function start() {
      if (!seq) flush();
      sample();
      running = true;
    }
    function stop() {
      if (seq) flush();
      running = false;
    }
    function checkpoint() { if (seq) flush(); }
    const events = {playing:start,timeupdate:sample,ratechange:sample,waiting:stop,
      seeking:() => { running=false; },seeked:() => { sample(); running=!audio.paused; },
      pause:stop,ended:stop};
    for (const [name,fn] of Object.entries(events)) audio.addEventListener(name,fn);
    const timer = setInterval(checkpoint,3000);
    window.addEventListener("pagehide",checkpoint);
    document.addEventListener("visibilitychange",checkpoint);
    return () => {
      stop();
      clearInterval(timer);
      window.removeEventListener("pagehide",checkpoint);
      document.removeEventListener("visibilitychange",checkpoint);
      for (const [name,fn] of Object.entries(events)) audio.removeEventListener(name,fn);
    };
  },[filename,ref]);
  return error;
}
