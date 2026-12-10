"use client";

import { useEffect, useRef, useState } from "react";

type Level = { index: number; height: number };
const NATIVE_HLS = "application/vnd.apple.mpegurl";

export default function HlsPlayer({ src, poster, title, onPlay }: { src: string; poster?: string | null; title: string; onPlay?: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<{ currentLevel: number } | null>(null);
  const [error, setError] = useState("");
  const [levels, setLevels] = useState<Level[]>([]);
  const [level, setLevel] = useState(-1);
  const [buffering, setBuffering] = useState(true);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let disposed = false;
    let destroy: (() => void) | undefined;
    setError(""); setLevels([]); setLevel(-1); setBuffering(true);
    const tryPlay = () => { void video.play().catch(() => undefined); };
    void import("hls.js").then(({ default: Hls }) => {
      if (disposed) return;
      if (!Hls.isSupported()) {
        if (video.canPlayType(NATIVE_HLS)) {
          video.addEventListener("error", () => setError("Playback failed. The video may be unavailable."), { once: true });
          video.src = src; tryPlay();
        } else setError("This browser cannot play HLS video.");
        return;
      }
      const hls = new Hls({ enableWorker: true, lowLatencyMode: false, capLevelToPlayerSize: true });
      let networkRetries = 0, mediaRetries = 0;
      hlsRef.current = hls;
      destroy = () => hls.destroy();
      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        setLevels(data.levels.map((l, index) => ({ index, height: l.height })).filter((l) => l.height > 0).sort((a, b) => b.height - a.height));
        tryPlay();
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 3) { networkRetries++; hls.startLoad(); return; }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 3) { mediaRetries++; hls.recoverMediaError(); return; }
        setError("Playback failed. The video may be unavailable or its stream has an error.");
        hls.destroy();
      });
      hls.loadSource(src);
      hls.attachMedia(video);
    }).catch(() => { if (!disposed) setError("The video player could not be loaded."); });
    return () => { disposed = true; destroy?.(); hlsRef.current = null; video.pause(); video.removeAttribute("src"); video.load(); };
  }, [src]);

  function changeLevel(value: number) {
    setLevel(value);
    if (hlsRef.current) hlsRef.current.currentLevel = value;
  }

  return (
    <div className="player-wrap">
      <div className="player-frame">
        <video ref={videoRef} controls playsInline autoPlay poster={poster ?? undefined} aria-label={title}
          onPlay={onPlay} onWaiting={() => setBuffering(true)} onPlaying={() => setBuffering(false)} onCanPlay={() => setBuffering(false)} />
        {buffering && !error && <div className="spinner" aria-hidden="true" />}
        {error && <p className="player-error" role="alert">{error}</p>}
      </div>
      {levels.length > 1 && !error && (
        <label className="quality">Quality
          <select value={level} onChange={(event) => changeLevel(Number(event.target.value))}>
            <option value={-1}>Auto</option>
            {levels.map((l) => <option key={l.index} value={l.index}>{l.height}p</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
