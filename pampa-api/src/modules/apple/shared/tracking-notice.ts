/**
 * Outcome of the automatic "recibimos tu equipo" WhatsApp. It lives in the
 * order's internal events, so the notes double as the stored state.
 */
export const TRACKING_SENT_NOTE =
  'Link de seguimiento enviado al cliente por WhatsApp.';
export const TRACKING_FAILED_NOTE =
  'No se pudo entregar el link de seguimiento por WhatsApp.';

export type TrackingNotice = 'SENT' | 'FAILED';

/** A failure always wins: Meta reports it after having accepted the message. */
export function trackingNotice(
  events: { note: string | null }[],
): TrackingNotice | null {
  if (events.some((event) => event.note === TRACKING_FAILED_NOTE)) {
    return 'FAILED';
  }
  return events.some((event) => event.note === TRACKING_SENT_NOTE)
    ? 'SENT'
    : null;
}
