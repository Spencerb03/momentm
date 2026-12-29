"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./scanner.module.css";

type Props = { onRead: (code: string) => void; close: () => void; manual: () => void };

export default function Scanner({ onRead, close, manual }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const guide = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState("Starting camera…");
  const [error, setError] = useState("");
  const read = useRef(onRead);

  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    const player = video.current!;
    const frame = guide.current!;
    let active = true;
    let stream: MediaStream | undefined;
    let timer: number;
    function stop() {
      active = false;
      window.clearTimeout(timer);
      window.clearTimeout(timeout);
      stream?.getTracks().forEach(track => track.stop());
      if (player.srcObject === stream) player.srcObject = null;
    }
    function fail(message: string) {
      if (!active) return;
      stop();
      setError(message);
    }
    function found(code: string) {
      if (!active) return;
      stop();
      read.current(code);
    }

    async function start() {
      const { loadReader, capture } = await import("./barcode");
      if (!active) return;
      const decode = await loadReader();
      if (!active) return;
      if (file) {
        const code = await decode(file);
        if (code) found(code);
        else fail("No barcode found. Try a sharper photo with the entire barcode visible.");
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        fail("Camera unavailable. Try a photo or enter the digits.");
        return;
      }
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      if (!active) return stop();
      const track = stream.getVideoTracks()[0];
      track.onended = () => fail("The camera stopped. Tap Retry to start again.");
      player.srcObject = stream;
      player.muted = true;
      await player.play();
      if (!active) return;
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      if (!ctx) return fail("Couldn’t read the camera image. Try a photo instead.");
      const ready = performance.now();
      let lastFrame = ready;
      let previous = -1;
      window.clearTimeout(timeout);
      setStatus("Scanning… Fit all the bars inside the outline.");
      async function scan() {
        if (!active) return;
        try {
          if (player.readyState >= 2 && player.currentTime !== previous) {
            previous = player.currentTime;
            const image = capture(player, frame, ctx!);
            if (image) {
              lastFrame = performance.now();
              const code = await decode(image);
              if (!active) return;
              if (code) return found(code);
            }
          }
          if (performance.now() - lastFrame > 5000) return fail("Camera paused. Tap Retry to reconnect.");
          if (performance.now() - ready > 5000) {
            setStatus("Still scanning… Move back slightly for focus and avoid glare.");
          }
          timer = window.setTimeout(scan, 120);
        } catch {
          fail("Couldn’t read the camera image. Retry or use a photo.");
        }
      }
      void scan();
    }

    const timeout = window.setTimeout(() => fail("Scanner timed out. Retry or enter the digits."), 20000);
    start().catch(err => {
      if (err?.name === "NotAllowedError") fail("Allow camera access or choose a photo.");
      else fail(file ? "Couldn’t read this photo. Try another image." : "Couldn’t start the scanner. Retry or enter the digits.");
    });
    return stop;
  }, [attempt, file]);

  function restart(image: File | null) {
    setError("");
    setStatus(image ? "Reading photo…" : "Starting camera…");
    setFile(image);
    setAttempt(n => n + 1);
  }

  return (
    <dialog ref={modal} className={styles.scanner} aria-label="Scan barcode"
      onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }}>
      <video ref={video} muted playsInline autoPlay aria-hidden="true" />
      <div ref={guide} className={styles.guide} aria-hidden="true" />
      <header>
        <strong>Scan barcode</strong>
        <button type="button" onClick={close}>Close</button>
      </header>
      <footer>
        <p role="status">{error || status}</p>
        <div>
          {error && <button type="button" onClick={() => restart(null)}>Retry</button>}
          <button type="button" onClick={() => photo.current?.click()}>Use photo</button>
          <button type="button" onClick={manual}>Enter digits</button>
        </div>
        <input hidden ref={photo} type="file" accept="image/*" onChange={e => {
          const image = e.target.files?.[0];
          e.target.value = "";
          if (image) restart(image);
        }} />
      </footer>
    </dialog>
  );
}
