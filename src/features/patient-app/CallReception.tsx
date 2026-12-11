import { Phone } from 'lucide-react';
import { useState } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { receptionPhones } from '../clinic/receptionPhones';
import { Button, Sheet } from '../mobile/ui';

/** "Ресепшн рүү залгах": a sheet with tel: links per branch. Hidden when there is no phone at all. */
export function CallReceptionButton({ clinic, variant = 'ghost' }: { clinic: Clinic; variant?: 'primary' | 'ghost' }) {
  const [open, setOpen] = useState(false);
  const phones = receptionPhones(clinic);
  if (phones.length === 0) return null;
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)} className="w-full">
        <Phone aria-hidden className="h-4 w-4" />
        Ресепшн рүү залгах
      </Button>
      {open && (
        <Sheet title="Ресепшн рүү залгах" onClose={() => setOpen(false)}>
          <ul className="flex flex-col gap-3">
            {phones.map((p) => (
              <li key={`${p.label}-${p.phone}`}>
                <a
                  href={`tel:${p.phone}`}
                  className="flex items-center justify-between rounded-2xl bg-white/45 px-4 py-3 hover:bg-white/60"
                >
                  <span>{p.label}</span>
                  <span className="font-extrabold">{p.phone}</span>
                </a>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}
