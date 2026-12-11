import { useEffect, useState, useSyncExternalStore } from 'react';
import { api } from '../../lib/api';
import { getAuthClient } from './authClient';
import { createSessionController, type Me, type Session } from './sessionController';

export type { Me, Session } from './sessionController';

/** Who is signed in. See sessionController for why sign-in events cannot loop or hang. */
export function useSession(): Session {
  const [controller] = useState(() =>
    createSessionController({
      getAuth: getAuthClient,
      fetchMe: (token, signal) => api<Me>('/me', { token, signal }),
    }),
  );
  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);
  return useSyncExternalStore(controller.subscribe, controller.get);
}
