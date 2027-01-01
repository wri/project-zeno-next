/** A stand-in `SpeechRecognition` shared by the voice dictation tests. */
import { afterEach, beforeEach } from "vitest";

interface Row {
  transcript: string;
  confidence: number;
  isFinal: boolean;
}

export const sure = (transcript: string): Row => ({
  transcript,
  confidence: 0.9,
  isFinal: true,
});

export class FakeRecognition {
  static instances: FakeRecognition[] = [];
  /** Set to make `start()` throw, as a browser does mid wind-down. */
  static startThrows = false;
  lang = "";
  continuous = false;
  interimResults = false;
  onresult: ((event: SpeechRecognitionEvent) => void) | null = null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null = null;
  onend: ((event: Event) => void) | null = null;
  aborted = false;
  private rows: Row[] = [];

  constructor() {
    FakeRecognition.instances.push(this);
  }
  static reset() {
    FakeRecognition.instances = [];
    FakeRecognition.startThrows = false;
  }
  static latest(): FakeRecognition {
    return FakeRecognition.instances[FakeRecognition.instances.length - 1];
  }
  start() {
    if (FakeRecognition.startThrows) throw new Error("InvalidStateError");
  }
  stop() {
    this.onend?.(new Event("end"));
  }
  abort() {
    this.aborted = true;
    this.onend?.(new Event("end"));
  }
  /** The browser adds results to the session's list and sends all of it. */
  hear(...rows: Row[]) {
    this.rows = [...this.rows.filter((r) => r.isFinal), ...rows];
    const results = this.rows.map(({ transcript, confidence, isFinal }) =>
      Object.assign([{ transcript, confidence }], { isFinal })
    );
    this.onresult?.({ results } as unknown as SpeechRecognitionEvent);
  }
  /** Fires `error` and then `end`, in the order a browser does. */
  fail(error: string) {
    this.onerror?.({ error } as SpeechRecognitionErrorEvent);
    this.onend?.(new Event("end"));
  }
}

/**
 * Installs `FakeRecognition` as the browser's API for each test and removes
 * it afterwards. Call at the top of a `describe`.
 */
export function installFakeRecognition(): void {
  beforeEach(() => {
    FakeRecognition.reset();
    window.localStorage.clear();
    window.SpeechRecognition =
      FakeRecognition as unknown as SpeechRecognitionConstructor;
  });
  afterEach(() => {
    delete window.SpeechRecognition;
  });
}
