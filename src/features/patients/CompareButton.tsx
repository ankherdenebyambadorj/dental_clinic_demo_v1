import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useToast } from '../shell/toast';
import { Button, Dialog } from '../shell/ui';
import { useStaff } from '../staff/context';
import { BeforeAfterView, comparePair, type PhotoKind } from './beforeAfter';

type Photo = { id: string; mimeType: string; createdAt: string; photoKind: PhotoKind | null };
type Side = { url: string; createdAt: string };

/** "Өмнө / дараа": opens the latest before and after photos side by side. */
export function CompareButton({ files }: { files: Photo[] }) {
  const { token } = useStaff();
  const toast = useToast();
  const [shown, setShown] = useState<{ before: Side; after: Side } | null>(null);
  const pair = comparePair(files);
  if (!pair) return null;

  const link = async (f: Photo): Promise<Side> => {
    const { url } = await api<{ url: string }>(`/files/${f.id}/link?mode=view`, { token });
    return { url, createdAt: f.createdAt };
  };
  const open = async () => {
    try {
      const [before, after] = await Promise.all([link(pair.before), link(pair.after)]);
      setShown({ before, after });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => void open()}>
        Өмнө / дараа
      </Button>
      {shown && (
        <Dialog title="Өмнө ба дараа" onClose={() => setShown(null)} wide>
          <BeforeAfterView before={shown.before} after={shown.after} />
        </Dialog>
      )}
    </>
  );
}
