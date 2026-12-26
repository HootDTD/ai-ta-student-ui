export type Reading = Pick<PointerEvent, "pointerId" | "clientX" | "clientY" | "pressure" | "timeStamp" | "shiftKey">;
type Source = Reading & { getCoalescedEvents?: () => Reading[]; getPredictedEvents?: () => Reading[] };

const MAX_PREDICTED = 2;

const ofSamePointer = (event: Source, readings: Reading[] | undefined): Reading[] =>
  (readings ?? []).filter(({ pointerId }) => pointerId === event.pointerId);

export const recordedReadings = (event: Source): Reading[] => {
  const coalesced = ofSamePointer(event, event.getCoalescedEvents?.());
  return coalesced.length > 0 ? coalesced : [event];
};

export const predictedReadings = (event: Source): Reading[] =>
  ofSamePointer(event, event.getPredictedEvents?.()).slice(0, MAX_PREDICTED);
