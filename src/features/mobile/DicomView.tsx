import { useEffect, useRef, useState } from 'react';
import { DicomUnsupported, readDicom, toRgba, type DicomImage } from './dicom';

/**
 * Shows one DICOM X-ray from a short-lived signed link on a canvas, with brightness and
 * contrast (the DICOM window). Read with the open-source dicom-parser library; only
 * uncompressed grayscale files can be shown, others say to download.
 */
export function DicomView({ url, zoom = 1 }: { url: string; zoom?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<DicomImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [center, setCenter] = useState(0);
  const [width, setWidth] = useState(1);

  useEffect(() => {
    let alive = true;
    fetch(url, { referrerPolicy: 'no-referrer' })
      .then((r) => {
        if (!r.ok) throw new Error('fetch');
        return r.arrayBuffer();
      })
      .then((buf) => {
        if (!alive) return;
        const img = readDicom(new Uint8Array(buf));
        setImage(img);
        setCenter(img.windowCenter);
        setWidth(img.windowWidth);
      })
      .catch((err: unknown) => {
        if (alive)
          setError(
            err instanceof DicomUnsupported ? err.message : 'Рентген зургийг нээж чадсангүй. Дахин оролдоно уу.',
          );
      });
    return () => {
      alive = false;
    };
  }, [url]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || !image) return;
    el.width = image.width;
    el.height = image.height;
    ctx.putImageData(new ImageData(toRgba(image, center, width), image.width, image.height), 0, 0);
  }, [image, center, width]);

  if (error) return <p className="p-4 text-center text-sm note-bad">{error}</p>;
  if (!image) return <p className="p-4 text-center text-sm">Рентген зураг уншиж байна…</p>;

  const span = Math.max(1, image.windowWidth * 2);
  const reset = () => {
    setCenter(image.windowCenter);
    setWidth(image.windowWidth);
  };
  return (
    <div className="flex flex-col gap-3" data-testid="dicom-view">
      <div className="flex flex-wrap items-center justify-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          Тод
          <input
            type="range"
            aria-label="Тод"
            min={image.windowCenter - span}
            max={image.windowCenter + span}
            value={center}
            onChange={(e) => setCenter(Number(e.target.value))}
          />
        </label>
        <label className="flex items-center gap-2">
          Контраст
          <input
            type="range"
            aria-label="Контраст"
            min={1}
            max={span * 2}
            value={span * 2 + 1 - width}
            onChange={(e) => setWidth(span * 2 + 1 - Number(e.target.value))}
          />
        </label>
        <button type="button" className="btn2 px-3 py-1" onClick={reset}>
          Анхны байдал
        </button>
      </div>
      <canvas
        ref={canvas}
        aria-label="Рентген зураг"
        style={{ width: `${zoom * 100}%`, maxWidth: zoom > 1 ? 'none' : '100%' }}
        className="mx-auto block h-auto bg-black"
      />
    </div>
  );
}
