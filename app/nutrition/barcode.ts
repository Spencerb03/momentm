import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";

// Bundle the matching decoder with the app. No external scripts or camera uploads.
const wasm = new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url);
const overrides = { locateFile: () => wasm.href };

export async function loadReader() {
  await prepareZXingModule({ overrides, fireImmediately: true });
  return async (image: ImageData | File) => {
    const results = await readBarcodes(image, {
      formats: ["EAN13", "EAN8", "UPCA", "UPCE", "ITF14"],
      tryHarder: true,
      tryRotate: true,
      maxNumberOfSymbols: 1,
    });
    return results.find(r => r.isValid && /^(?:\d{8}|\d{12,14})$/.test(r.text))?.text;
  };
}

// The video fills the viewport with object-fit: cover. Map the guide back
// to original camera pixels and include some white space around the bars.
export function capture(video: HTMLVideoElement, guide: HTMLElement, ctx: CanvasRenderingContext2D) {
  const w = video.videoWidth;
  const h = video.videoHeight;
  const scale = Math.max(video.clientWidth / w, video.clientHeight / h);
  const width = Math.min(w, Math.round(guide.clientWidth * 1.18 / scale));
  const height = Math.min(h, Math.round(guide.clientHeight * 1.35 / scale));
  if (!width || !height) return;
  if (ctx.canvas.width !== width) ctx.canvas.width = width;
  if (ctx.canvas.height !== height) ctx.canvas.height = height;
  ctx.drawImage(video, (w-width)/2, (h-height)/2, width, height, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}
