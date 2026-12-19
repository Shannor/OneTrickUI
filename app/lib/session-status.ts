import type { Session } from '~/api';

export function isSessionCompFinalizing(session: Session): boolean {
  return (
    session.status === 'complete' &&
    Boolean(session.compTracking?.enabled) &&
    Boolean(session.compTracking?.start) &&
    !session.compTracking?.end
  );
}

export function isSessionStillChanging(session: Session): boolean {
  return session.status === 'pending' || isSessionCompFinalizing(session);
}
