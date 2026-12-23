import { toDataURL } from 'qrcode';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { time } from '../../lib/format';
import { Button, Dialog, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';

/** Shows a QR code that opens the phone upload page; it works on this staff member's own signed-in phone only. */
export function QrUploadDialog(props: { patientId: string; visitId: string; onClose: () => void }) {
  const { token } = useStaff();
  const [qr, setQr] = useState<{ image: string; url: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    api<{ path: string; expiresAt: string }>(`/patients/${props.patientId}/upload-links`, {
      token,
      body: props.visitId ? { visitId: props.visitId } : {},
    })
      .then(async (link) => {
        // Relative path on the current origin: each clinic runs the system on its own domain.
        const url = `${window.location.origin}${link.path}`;
        const image = await toDataURL(url, { margin: 1, width: 240 });
        if (alive) setQr({ image, url, expiresAt: link.expiresAt });
      })
      .catch((err: unknown) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [props.patientId, props.visitId, token, version]);

  return (
    <Dialog title="Утаснаас зураг оруулах" onClose={props.onClose}>
      <div className="flex flex-col items-center gap-3 text-center" data-testid="qr-upload">
        <ErrorText>{error}</ErrorText>
        {qr && (
          <>
            <img
              src={qr.image}
              alt="Зураг оруулах QR код"
              width={240}
              height={240}
              className="rounded-2xl bg-white p-2"
            />
            <p className="text-sm">
              Өөрийн нэвтэрсэн утасныхаа камераар уншуулна уу. Код {time(qr.expiresAt)} хүртэл ажиллана.
            </p>
          </>
        )}
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => (setQr(null), setVersion((v) => v + 1))}>
            Шинэ код
          </Button>
          <Button size="sm" onClick={props.onClose}>
            Дууссан
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
