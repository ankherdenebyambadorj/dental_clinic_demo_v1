import { Download, ExternalLink, Minus, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../../lib/api';
import { DicomView } from './DicomView';
import { ErrorText } from './ui';
import { useDismiss } from '../../lib/useDismiss';

export interface ViewableFile {
  id: string;
  mimeType: string;
  originalName: string;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

/**
 * Full-screen viewer for the patient and doctor apps. The file comes from a 5-minute signed
 * link each time it is opened (`getLink`); nothing is stored on the device.
 */
export function FileViewer(props: {
  file: ViewableFile;
  getLink: (mode: 'view' | 'download') => Promise<{ url: string }>;
  canDownload: boolean;
  onClose: () => void;
}) {
  const { file, getLink, canDownload: canChange, onClose } = props;
  useDismiss(true, onClose);
  // The link function may be a new arrow on every render; only a new file opens a new link.
  const linkRef = useRef(getLink);
  useEffect(() => {
    linkRef.current = getLink;
  }, [getLink]);
  const [url, setUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const isDicom = file.mimeType === 'application/dicom';
  const isImage = file.mimeType.startsWith('image/') || isDicom;

  useEffect(() => {
    let alive = true;
    linkRef
      .current('view')
      .then((r) => alive && setUrl(r.url))
      .catch((err: unknown) => alive && setError(err instanceof ApiError ? err.message : 'Файл нээж чадсангүй.'));
    return () => {
      alive = false;
    };
  }, [file.id]);

  const download = async () => {
    try {
      const r = await getLink('download');
      window.location.assign(r.url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Татаж чадсангүй.');
    }
  };
  const zoomBy = (d: number) => setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z + d)));
  const iconButton = 'rounded-full bg-white/15 p-2 hover:bg-white/25 disabled:opacity-50';

  // Portal: a fixed layer inside a glass card (backdrop-filter) would be trapped in that card.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={file.originalName}
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 text-white"
    >
      <div className="flex items-center justify-between gap-2 p-3">
        <p className="truncate text-sm">{file.originalName}</p>
        <div className="flex items-center gap-2">
          {isImage && (
            <>
              <button type="button" aria-label="Жижигрүүлэх" className={iconButton} onClick={() => zoomBy(-0.5)}>
                <Minus className="h-5 w-5" />
              </button>
              <span className="w-12 text-center text-sm" data-testid="zoom">
                {Math.round(zoom * 100)}%
              </span>
              <button type="button" aria-label="Томруулах" className={iconButton} onClick={() => zoomBy(0.5)}>
                <Plus className="h-5 w-5" />
              </button>
            </>
          )}
          {!isImage && url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Шинэ цонхонд нээх"
              className={iconButton}
            >
              <ExternalLink className="h-5 w-5" />
            </a>
          )}
          <button type="button" aria-label="Татах" className={iconButton} disabled={!canChange} onClick={download}>
            <Download className="h-5 w-5" />
          </button>
          <button type="button" aria-label="Хаах" className={iconButton} onClick={onClose}>
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
      <ErrorText text={error} />
      <div
        className="flex-1 overflow-auto"
        onWheel={(e) => isImage && zoomBy(e.deltaY < 0 ? 0.25 : -0.25)}
        onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
      >
        {url && isDicom && <DicomView url={url} zoom={zoom} />}
        {url && isImage && !isDicom && (
          <img
            src={url}
            alt={file.originalName}
            referrerPolicy="no-referrer"
            style={{ width: `${zoom * 100}%`, maxWidth: 'none' }}
            className="mx-auto block"
          />
        )}
        {url && !isImage && <iframe src={url} title={file.originalName} className="h-full w-full bg-white" />}
      </div>
    </div>,
    document.body,
  );
}
