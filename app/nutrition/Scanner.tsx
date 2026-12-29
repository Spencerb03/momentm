"use client";

import { useEffect, useRef, useState } from "react";

export default function Scanner({ onRead, close }: { onRead: (code: string) => void; close: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const read = useRef(onRead);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    let controls: { stop: () => void } | undefined;
    function stop() {
      active = false;
      controls?.stop();
      stream?.getTracks().forEach(track => track.stop());
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
          audio: false,
        });
        if (!active) return stop();
        const { BrowserMultiFormatOneDReader } = await import("@zxing/browser");
        if (!active || !video.current) return stop();
        const reader = new BrowserMultiFormatOneDReader();
        controls = await reader.decodeFromStream(stream, video.current, result => {
          if (!active || !result) return;
          const code = result.getText();
          if (/^(?:\d{8}|\d{12,14})$/.test(code)) {
            stop();
            read.current(code);
          }
        });
        if (!active) stop();
      } catch {
        if (active) setError("Camera unavailable. Allow camera access on HTTPS or enter the barcode below.");
        stop();
      }
    }
    void start();
    return stop;
  }, []);

  return <div className="stack-tight">
    {error ? <p role="alert">{error}</p> : <>
      <video ref={video} muted playsInline autoPlay style={{ width: "100%", maxHeight: "32vh" }} />
      <p className="small">Center the barcode in the frame. Only the number goes to Open Food Facts.</p>
    </>}
    <button type="button" className="btn" onClick={close}>Close camera</button>
  </div>;
}
