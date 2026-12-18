import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { canDictate } from "../utils/dictationSupport";
import {
  loadDictationLang,
  saveDictationLang,
} from "../utils/dictationLangStorage";

export type VoiceErrorType = "denied" | "no-speech" | "no-mic" | "other";
/** Narrow on `phase`: the error type exists only in the error phase. */
export type VoiceStatus =
  | { phase: "idle" }
  | { phase: "listening" }
  | { phase: "error"; errorType: VoiceErrorType };

interface UseSpeechInputOptions {
  /**
   * Resolved BCP-47 language tag to start from (from profile / browser) when
   * this device has no remembered dictation language.
   */
  initialLang: string;
  /**
   * Called with the final transcript when a listening session ends (the user
   * pressed Stop & use, or recognition ended on its own). Also called
   * when an error cuts a take short and words were heard. Not called on
   * Cancel.
   */
  onCommit: (transcript: string) => void;
}

export interface SpeechInput {
  status: VoiceStatus;
  /** Finalised transcript so far. */
  committed: string;
  /** In-flight (interim) words, shown greyed. */
  interim: string;
  /** Elapsed listening time in whole seconds. */
  seconds: number;
  /** Active recognition language (BCP-47). */
  lang: string;
  /**
   * Choose the language, remembered on this device. While listening it
   * restarts recognition in place and keeps the transcript.
   */
  setLang: (code: string) => void;
  /** Begin a fresh listening session. */
  start: () => void;
  /** Stop listening and commit the transcript. */
  stop: () => void;
  /** Stop listening and discard this session's transcript. */
  cancel: () => void;
  /** Recover from an error (restart on no-speech, otherwise return to idle). */
  retry: () => void;
  /** Dismiss an error and return to idle (e.g. "Type instead"). */
  dismissError: () => void;
}

function getCtor(): SpeechRecognitionConstructor | undefined {
  return window.SpeechRecognition ?? window.webkitSpeechRecognition;
}

function mapError(error: string): VoiceErrorType {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "denied";
    case "no-speech":
      return "no-speech";
    case "audio-capture":
      return "no-mic";
    default:
      return "other";
  }
}

/** Reads a `SpeechRecognitionResultList` once: final text, and the words still in flight. */
function readResults(results: SpeechRecognitionResultList): {
  finalText: string;
  interim: string;
} {
  let finalText = "";
  let interim = "";
  for (let i = 0; i < results.length; i++) {
    if (results[i].isFinal) finalText += results[i][0].transcript;
    else interim += results[i][0].transcript;
  }
  return { finalText, interim };
}

/** Ends a recognition instance without letting it commit or report errors. */
function discard(recognition: SpeechRecognition): void {
  recognition.onend = null;
  recognition.onerror = null;
  recognition.onresult = null;
  recognition.abort();
}

/** localStorage, or null off the browser or where site data is blocked. */
function deviceStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// API support never changes after load, so a no-op subscription is enough; the
// server snapshot is false, matching the first client render (avoids hydration
// mismatch) before the real value resolves.
const noopSubscribe = () => () => {};
const getSupported = () =>
  canDictate(Boolean(getCtor()), navigator.userAgent, "brave" in navigator);
const getSupportedServer = () => false;

/**
 * Drives voice dictation via the browser-native Web Speech API as a small
 * state machine (idle → listening → idle, or → error). Transcription runs
 * entirely client-side; no audio or transcript touches our backend.
 *
 * Returns `null` when the API is unavailable (e.g. Firefox, or during SSR) so
 * callers can hide the mic affordance. Support is resolved in an effect to keep
 * the server and first client render identical and avoid a hydration mismatch.
 */
export default function useSpeechInput(
  options: UseSpeechInputOptions
): SpeechInput | null {
  const { initialLang, onCommit } = options;

  const supported = useSyncExternalStore(
    noopSubscribe,
    getSupported,
    getSupportedServer
  );
  const [status, setStatus] = useState<VoiceStatus>({ phase: "idle" });
  const [committed, setCommitted] = useState("");
  const [interim, setInterim] = useState("");
  const [seconds, setSeconds] = useState(0);
  // The language chosen on this device. When null, the resolved profile
  // default (`initialLang`) applies, so `lang` tracks auth loading
  // automatically and needs no syncing effect.
  const [langOverride, setLangOverride] = useState<string | null>(() =>
    loadDictationLang(deviceStorage())
  );
  const lang = langOverride ?? initialLang;

  // Latest callback, so the live recognition instance always calls the
  // current closure. Updated in an effect (not render) per React's ref rules;
  // the recognition events that read it only fire after effects have run.
  const onCommitRef = useRef(onCommit);
  useEffect(() => {
    onCommitRef.current = onCommit;
  });

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Transcript carried into this take: the text before a mid-session language
  // switch (which tears down and recreates the recognition instance).
  const carryRef = useRef("");
  // Latest full transcript, read synchronously when the session ends.
  const transcriptRef = useRef("");
  // This take's language, to tell a real switch from choosing the same one.
  const takeLangRef = useRef(lang);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /** Ends the take: commits what was heard, resets it and moves to `next`. */
  const endTake = useCallback(
    (next: VoiceStatus) => {
      clearTimer();
      recognitionRef.current = null;
      const text = transcriptRef.current.trim();
      setCommitted("");
      setInterim("");
      setStatus(next);
      if (text) onCommitRef.current(text);
    },
    [clearTimer]
  );

  const openRecognition = useCallback(
    (langCode: string) => {
      const Ctor = getCtor();
      if (!Ctor) return;
      const recognition = new Ctor();
      recognition.lang = langCode;
      recognition.interimResults = true;
      recognition.continuous = true;
      takeLangRef.current = langCode;

      recognition.onresult = (event) => {
        const { finalText, interim: live } = readResults(event.results);
        const nextCommitted = (carryRef.current + finalText)
          .replace(/\s+/g, " ")
          .trimStart();
        setCommitted(nextCommitted);
        setInterim(live);
        transcriptRef.current = `${nextCommitted} ${live}`.trim();
      };
      recognition.onerror = (event) => {
        // Browsers always fire `end` after `error`; detach it so it cannot
        // set the phase back to idle over the error panel.
        recognition.onend = null;
        recognition.onresult = null;
        // Words heard before the error are kept in the draft.
        endTake({ phase: "error", errorType: mapError(event.error) });
      };
      recognition.onend = () => endTake({ phase: "idle" });

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        // start() throws if a prior session is still winding down.
        recognitionRef.current = null;
        clearTimer();
        setStatus({ phase: "error", errorType: "other" });
      }
    },
    [clearTimer, endTake]
  );

  const start = useCallback(() => {
    if (!getCtor() || recognitionRef.current) return;
    clearTimer();
    carryRef.current = "";
    transcriptRef.current = "";
    setCommitted("");
    setInterim("");
    setSeconds(0);
    setStatus({ phase: "listening" });
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    openRecognition(lang);
  }, [lang, clearTimer, openRecognition]);

  const stop = useCallback(() => {
    // stop() triggers onend, which commits the transcript.
    recognitionRef.current?.stop();
  }, []);

  const cancel = useCallback(() => {
    clearTimer();
    const current = recognitionRef.current;
    recognitionRef.current = null;
    if (current) discard(current);
    carryRef.current = "";
    transcriptRef.current = "";
    setCommitted("");
    setInterim("");
    setStatus({ phase: "idle" });
  }, [clearTimer]);

  const setLang = useCallback(
    (code: string) => {
      saveDictationLang(deviceStorage(), code);
      setLangOverride(code);
      const current = recognitionRef.current;
      if (status.phase !== "listening" || !current) return;
      // Choosing the language already in use keeps listening as it is.
      if (code === takeLangRef.current) return;
      // The new instance starts its results from zero: carry what was heard.
      carryRef.current = transcriptRef.current
        ? `${transcriptRef.current} `
        : "";
      transcriptRef.current = carryRef.current.trim();
      setCommitted(transcriptRef.current);
      setInterim("");
      recognitionRef.current = null;
      discard(current);
      openRecognition(code);
    },
    [status.phase, openRecognition]
  );

  const dismissError = useCallback(() => {
    setStatus({ phase: "idle" });
  }, []);

  const retry = useCallback(() => {
    if (status.phase === "error" && status.errorType === "no-speech") start();
    else dismissError();
  }, [status, start, dismissError]);

  // Tear down any in-flight recognition and timer on unmount.
  useEffect(() => {
    return () => {
      clearTimer();
      if (recognitionRef.current) discard(recognitionRef.current);
    };
  }, [clearTimer]);

  return supported
    ? {
        status,
        committed,
        interim,
        seconds,
        lang,
        setLang,
        start,
        stop,
        cancel,
        retry,
        dismissError,
      }
    : null;
}
