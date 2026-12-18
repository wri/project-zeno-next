import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  readRecognitionResults,
  soundsLikeAnotherLanguage,
} from "../utils/dictationConfidence";
import {
  loadDictationLang,
  saveDictationLang,
} from "../utils/dictationLangStorage";

export type VoicePhase = "idle" | "listening" | "error";
export type VoiceErrorType = "denied" | "no-speech" | "no-mic" | "other";

/** What the after-stop check needs to know about a committed take. */
export interface TranscriptCheck {
  /** The take ended while it sounded like another language. */
  mismatch: boolean;
  /** The language it was dictated in (BCP-47). */
  lang: string;
}

interface UseSpeechInputOptions {
  /**
   * Resolved BCP-47 language tag to start from (from profile / browser) when
   * this device has no remembered dictation language.
   */
  initialLang: string;
  /**
   * Called with the final transcript when a listening session ends (the user
   * pressed Stop & use, or recognition ended on its own). Not called on
   * Cancel or error.
   */
  onCommit: (transcript: string, check: TranscriptCheck) => void;
}

export interface SpeechInput {
  phase: VoicePhase;
  /** Finalised transcript so far. */
  committed: string;
  /** In-flight (interim) words, shown greyed. */
  interim: string;
  /** Elapsed listening time in whole seconds. */
  seconds: number;
  errorType: VoiceErrorType | null;
  /** Active recognition language (BCP-47). */
  lang: string;
  /** This take sounds like another language (see `dictationConfidence`). */
  mismatch: boolean;
  /** The language switched to from the mismatch nudge, until the next switch. */
  switchedTo: string | null;
  /**
   * Choose the language, remembered on this device. While listening it
   * restarts recognition in place: the transcript is kept, except that a
   * switch made while the mismatch nudge shows drops this take's text.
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
const getSupported = () => Boolean(getCtor());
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
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [committed, setCommitted] = useState("");
  const [interim, setInterim] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [errorType, setErrorType] = useState<VoiceErrorType | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [switchedTo, setSwitchedTo] = useState<string | null>(null);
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
  // This take's mismatch state and language, read when the session ends.
  const mismatchRef = useRef(false);
  const takeLangRef = useRef(lang);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const setTakeMismatch = useCallback((value: boolean) => {
    mismatchRef.current = value;
    setMismatch(value);
  }, []);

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
        const { finals, interim: live } = readRecognitionResults(event.results);
        const nextCommitted = (
          carryRef.current + finals.map((f) => f.text).join("")
        )
          .replace(/\s+/g, " ")
          .trimStart();
        setCommitted(nextCommitted);
        setInterim(live);
        setTakeMismatch(soundsLikeAnotherLanguage(finals));
        transcriptRef.current = `${nextCommitted} ${live}`.trim();
      };
      recognition.onerror = (event) => {
        clearTimer();
        recognitionRef.current = null;
        setInterim("");
        setErrorType(mapError(event.error));
        setPhase("error");
      };
      recognition.onend = () => {
        clearTimer();
        recognitionRef.current = null;
        const text = transcriptRef.current.trim();
        const check = {
          mismatch: mismatchRef.current,
          lang: takeLangRef.current,
        };
        setCommitted("");
        setInterim("");
        setTakeMismatch(false);
        setSwitchedTo(null);
        setPhase("idle");
        if (text) onCommitRef.current(text, check);
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        // start() throws if a prior session is still winding down.
        recognitionRef.current = null;
      }
    },
    [clearTimer, setTakeMismatch]
  );

  const start = useCallback(() => {
    if (!getCtor() || recognitionRef.current) return;
    clearTimer();
    carryRef.current = "";
    transcriptRef.current = "";
    setCommitted("");
    setInterim("");
    setSeconds(0);
    setErrorType(null);
    setTakeMismatch(false);
    setSwitchedTo(null);
    setPhase("listening");
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    openRecognition(lang);
  }, [lang, clearTimer, openRecognition, setTakeMismatch]);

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
    setTakeMismatch(false);
    setSwitchedTo(null);
    setPhase("idle");
  }, [clearTimer, setTakeMismatch]);

  const setLang = useCallback(
    (code: string) => {
      saveDictationLang(deviceStorage(), code);
      setLangOverride(code);
      const current = recognitionRef.current;
      if (phase !== "listening" || !current) return;
      // Choosing the language already in use keeps listening as it is.
      if (code === takeLangRef.current) return;
      // From the nudge, this take's text is unclear: start the take over and
      // keep only what was carried into it. Otherwise carry everything.
      const fromNudge = mismatchRef.current;
      if (!fromNudge) {
        carryRef.current = transcriptRef.current
          ? `${transcriptRef.current} `
          : "";
      }
      transcriptRef.current = carryRef.current.trim();
      setCommitted(transcriptRef.current);
      setInterim("");
      setTakeMismatch(false);
      setSwitchedTo(fromNudge ? code : null);
      recognitionRef.current = null;
      discard(current);
      openRecognition(code);
    },
    [phase, openRecognition, setTakeMismatch]
  );

  const dismissError = useCallback(() => {
    setErrorType(null);
    setPhase("idle");
  }, []);

  const retry = useCallback(() => {
    if (errorType === "no-speech") start();
    else dismissError();
  }, [errorType, start, dismissError]);

  // Tear down any in-flight recognition and timer on unmount.
  useEffect(() => {
    return () => {
      clearTimer();
      if (recognitionRef.current) discard(recognitionRef.current);
    };
  }, [clearTimer]);

  return supported
    ? {
        phase,
        committed,
        interim,
        seconds,
        errorType,
        lang,
        mismatch,
        switchedTo,
        setLang,
        start,
        stop,
        cancel,
        retry,
        dismissError,
      }
    : null;
}
