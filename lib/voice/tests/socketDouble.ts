type SentEvent = { type: string; audio?: string };

export class SocketDouble extends EventTarget {
  static opened: SocketDouble[] = [];

  sent: SentEvent[] = [];
  closed = false;

  constructor(readonly url: string, readonly protocols: string[]) {
    super();
    SocketDouble.opened.push(this);
  }

  static latest(): SocketDouble {
    const socket = SocketDouble.opened.at(-1);
    if (socket === undefined) throw new Error("No socket was opened");
    return socket;
  }

  send(message: string) {
    this.sent.push(JSON.parse(message));
  }

  close() {
    this.closed = true;
  }

  receiveRaw(data: string) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }

  receive(event: object) {
    this.receiveRaw(JSON.stringify(event));
  }

  ready() {
    this.receive({ type: "session.created", session: {} });
  }

  commit(itemId: string) {
    this.receive({ type: "input_audio_buffer.committed", item_id: itemId, previous_item_id: null });
  }

  delta(itemId: string, delta: string) {
    this.receive({ type: "conversation.item.input_audio_transcription.delta", item_id: itemId, content_index: 0, delta });
  }

  complete(itemId: string, transcript: string) {
    this.receive({ type: "conversation.item.input_audio_transcription.completed", item_id: itemId, transcript });
  }

  transcribe(itemId: string, transcript: string) {
    this.commit(itemId);
    this.complete(itemId, transcript);
  }

  drop() {
    this.dispatchEvent(new Event("close"));
  }

  log(): string[] {
    return this.sent.map(({ type, audio }) => audio ?? type.replace("input_audio_buffer.", ""));
  }
}
