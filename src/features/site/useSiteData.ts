import { useEffect, useState } from 'react';
import { fetchOptions } from '../booking/bookingApi';
import type { BookingOptions } from '../booking/flow';

export interface SiteData {
  options: BookingOptions | null;
  error: string | null;
}

/** Branches, services, prices and doctors for the website: the same public list the booking page uses. */
export function useSiteData(): SiteData {
  const [state, setState] = useState<SiteData>({ options: null, error: null });
  useEffect(() => {
    let alive = true;
    fetchOptions()
      .then((options) => alive && setState({ options, error: null }))
      .catch(
        (e: unknown) =>
          alive && setState({ options: null, error: e instanceof Error ? e.message : 'Сүлжээний алдаа гарлаа.' }),
      );
    return () => {
      alive = false;
    };
  }, []);
  return state;
}
