// @vitest-environment happy-dom
/**
 * Voice dictation's state machine over a stand-in `SpeechRecognition`:
 * Stop & use commits and Cancel discards, a language switch keeps the text
 * unless it is made from the mismatch nudge, the after-stop check, and the
 * language remembered on this device.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import useSpeechInput from "../useSpeechInput";

interface Row {
  transcript: string;
  confidence: number;
  isFinal: boolean;
}

class FakeRecognition {
  static instances: FakeRecognition[] = [];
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
  start() {}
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
  static latest(): FakeRecognition {
    return FakeRecognition.instances[FakeRecognition.instances.length - 1];
  }
}

const sure = (transcript: string): Row => ({
  transcript,
  confidence: 0.9,
  isFinal: true,
});
const unclear = (transcript: string): Row => ({
  transcript,
  confidence: 0.2,
  isFinal: true,
});

function renderSpeech(initialLang = "en-US") {
  const onCommit = vi.fn();
  const hook = renderHook(() => useSpeechInput({ initialLang, onCommit }));
  const speech = () => {
    const current = hook.result.current;
    if (!current) throw new Error("speech input unsupported");
    return current;
  };
  return { onCommit, speech, hook };
}

describe("useSpeechInput", () => {
  beforeEach(() => {
    FakeRecognition.instances = [];
    window.localStorage.clear();
    window.SpeechRecognition =
      FakeRecognition as unknown as SpeechRecognitionConstructor;
  });
  afterEach(() => {
    delete window.SpeechRecognition;
  });

  it("is null when the browser has no Web Speech API", () => {
    delete window.SpeechRecognition;
    const { hook } = renderSpeech();
    expect(hook.result.current).toBeNull();
  });

  it("commits the transcript on Stop & use", () => {
    const { speech, onCommit } = renderSpeech();
    act(() => speech().start());
    expect(speech().phase).toBe("listening");
    expect(FakeRecognition.latest().lang).toBe("en-US");

    act(() => FakeRecognition.latest().hear(sure("how much tree cover")));
    expect(speech().committed).toBe("how much tree cover");

    act(() => speech().stop());
    expect(speech().phase).toBe("idle");
    expect(onCommit).toHaveBeenCalledWith("how much tree cover", {
      mismatch: false,
      lang: "en-US",
    });
  });

  it("discards the session's transcript on Cancel", () => {
    const { speech, onCommit } = renderSpeech();
    act(() => speech().start());
    act(() => FakeRecognition.latest().hear(sure("how much tree cover")));

    act(() => speech().cancel());

    expect(FakeRecognition.latest().aborted).toBe(true);
    expect(onCommit).not.toHaveBeenCalled();
    expect(speech()).toMatchObject({
      phase: "idle",
      committed: "",
      interim: "",
    });
  });

  it("keeps the text through a language switch", () => {
    const { speech, onCommit } = renderSpeech();
    act(() => speech().start());
    const first = FakeRecognition.latest();
    act(() => first.hear(sure("how much tree cover was lost in Pará")));

    act(() => speech().setLang("pt-BR"));

    expect(first.aborted).toBe(true);
    expect(onCommit).not.toHaveBeenCalled();
    expect(FakeRecognition.latest().lang).toBe("pt-BR");
    expect(speech()).toMatchObject({
      phase: "listening",
      lang: "pt-BR",
      committed: "how much tree cover was lost in Pará",
      switchedTo: null,
    });

    act(() => FakeRecognition.latest().hear(sure("desde 2015")));
    expect(speech().committed).toBe(
      "how much tree cover was lost in Pará desde 2015"
    );
  });

  it("keeps listening as it is when the language in use is chosen again", () => {
    const { speech } = renderSpeech();
    act(() => speech().start());
    const recognition = FakeRecognition.latest();
    act(() => recognition.hear(sure("how much tree cover")));

    act(() => speech().setLang("en-US"));

    expect(FakeRecognition.latest()).toBe(recognition);
    expect(recognition.aborted).toBe(false);
    expect(speech().committed).toBe("how much tree cover");
    expect(window.localStorage.getItem("gnw_dictation_lang")).toBe("en-US");
  });

  it("nudges after unclear results and starts the take over on a switch from the nudge", () => {
    const { speech } = renderSpeech();
    act(() => speech().start());
    act(() => FakeRecognition.latest().hear(sure("how much tree cover")));
    act(() => speech().setLang("en-GB"));

    act(() =>
      FakeRecognition.latest().hear(
        unclear(" when to cover to our"),
        unclear(" boria say per the end")
      )
    );
    expect(speech().mismatch).toBe(true);

    act(() => speech().setLang("es-ES"));

    expect(speech()).toMatchObject({
      lang: "es-ES",
      mismatch: false,
      switchedTo: "es-ES",
      // This take's unclear words go; what came before the take stays.
      committed: "how much tree cover",
    });

    act(() => speech().setLang("es-419"));
    expect(speech().switchedTo).toBeNull();
  });

  it("flags a transcript committed while it sounded like another language", () => {
    const { speech, onCommit } = renderSpeech();
    act(() => speech().start());
    act(() =>
      FakeRecognition.latest().hear(
        unclear("when to cover to our"),
        unclear(" boria say per the end")
      )
    );

    act(() => speech().stop());

    expect(onCommit).toHaveBeenCalledWith(
      "when to cover to our boria say per the end",
      { mismatch: true, lang: "en-US" }
    );
  });

  it("does not nudge when the browser reports no confidence", () => {
    const { speech } = renderSpeech();
    act(() => speech().start());
    act(() =>
      FakeRecognition.latest().hear(
        { transcript: "when to cover to our", confidence: 0, isFinal: true },
        { transcript: " boria say per the end", confidence: 0, isFinal: true }
      )
    );
    expect(speech().mismatch).toBe(false);
  });

  it("remembers every language choice on this device", () => {
    const first = renderSpeech("en-US");
    act(() => first.speech().setLang("es-419"));
    expect(first.speech().lang).toBe("es-419");
    first.hook.unmount();

    const next = renderSpeech("en-US");
    expect(next.speech().lang).toBe("es-419");
    act(() => next.speech().start());
    expect(FakeRecognition.latest().lang).toBe("es-419");
  });

  it("starts from the default when the remembered language is unknown", () => {
    window.localStorage.setItem("gnw_dictation_lang", "xx-YY");
    const { speech } = renderSpeech("pt-BR");
    expect(speech().lang).toBe("pt-BR");
  });
});
