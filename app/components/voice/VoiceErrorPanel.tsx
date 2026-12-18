import { useId, useState } from "react";
import { Box, Button, Flex, Text } from "@chakra-ui/react";
import {
  ArrowClockwiseIcon,
  MicrophoneIcon,
  MicrophoneSlashIcon,
  PlugsIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import type { VoiceErrorType } from "@/app/hooks/useSpeechInput";
import {
  browserFamily,
  type BrowserFamily,
} from "@/src/shared/lib/browser-family/browser-family";
import { useTranslation, type MessageKey } from "@/src/shared/lib/i18n";
import {
  MENU_BORDER,
  MENU_SECONDARY_TEXT,
} from "@/src/shared/ui/language-menu/menu-tokens";

interface ErrorSpec {
  title: MessageKey;
  body: MessageKey;
  Icon: typeof MicrophoneSlashIcon;
  /** Semantic background/foreground tokens for the icon badge. */
  tintBg: string;
  tintFg: string;
}

/** Every error but blocked access offers "Try again", with this icon. */
interface RetryErrorSpec extends ErrorSpec {
  RetryIcon: typeof ArrowClockwiseIcon;
}

const ERROR_SPECS: Record<"denied", ErrorSpec> &
  Record<Exclude<VoiceErrorType, "denied">, RetryErrorSpec> = {
  denied: {
    title: "chat.input.voice.error.denied.title",
    body: "chat.input.voice.error.denied.body",
    Icon: MicrophoneSlashIcon,
    tintBg: "bg.error",
    tintFg: "fg.error",
  },
  "no-speech": {
    title: "chat.input.voice.error.noSpeech.title",
    body: "chat.input.voice.error.noSpeech.body",
    Icon: WaveformIcon,
    RetryIcon: MicrophoneIcon,
    tintBg: "bg.warning",
    tintFg: "fg.warning",
  },
  "no-mic": {
    title: "chat.input.voice.error.noMic.title",
    body: "chat.input.voice.error.noMic.body",
    Icon: PlugsIcon,
    RetryIcon: ArrowClockwiseIcon,
    tintBg: "bg.error",
    tintFg: "fg.error",
  },
  other: {
    title: "chat.input.voice.error.other.title",
    body: "chat.input.voice.error.other.body",
    Icon: MicrophoneSlashIcon,
    RetryIcon: ArrowClockwiseIcon,
    tintBg: "bg.error",
    tintFg: "fg.error",
  },
};

/** Where each browser keeps the setting, then how to allow it. */
const ALLOW_ACCESS_STEPS: Record<BrowserFamily, [MessageKey, MessageKey]> = {
  chrome: [
    "chat.input.voice.howTo.chrome.open",
    "chat.input.voice.howTo.chrome.allow",
  ],
  edge: [
    "chat.input.voice.howTo.edge.open",
    "chat.input.voice.howTo.edge.allow",
  ],
  safari: [
    "chat.input.voice.howTo.safari.open",
    "chat.input.voice.howTo.safari.allow",
  ],
  other: [
    "chat.input.voice.howTo.other.open",
    "chat.input.voice.howTo.other.allow",
  ],
};

const actionButton = {
  type: "button",
  size: "xs",
  h: "auto",
  px: "3",
  py: "6px",
  rounded: "sm",
  fontSize: "xs",
  fontWeight: "medium",
} as const;

const secondaryButton = {
  ...actionButton,
  variant: "outline",
  px: "10px",
  bg: "transparent",
  borderColor: MENU_BORDER,
  color: MENU_SECONDARY_TEXT,
} as const;

/**
 * Error state of the voice prompt box, wired to real SpeechRecognition error
 * types, with the question typed so far kept below it. Blocked microphone
 * access offers "Type instead" and the steps to allow it in this browser;
 * the other errors offer a retry and "Type instead".
 */
export default function VoiceErrorPanel({
  errorType,
  draft,
  onRetry,
  onDismiss,
  reducedMotion,
}: {
  errorType: VoiceErrorType;
  /** The question typed before dictation started. */
  draft: string;
  onRetry: () => void;
  onDismiss: () => void;
  reducedMotion: boolean;
}) {
  const { t } = useTranslation();
  const stepsId = useId();
  const [showSteps, setShowSteps] = useState(false);
  const spec = ERROR_SPECS[errorType];
  const { Icon } = spec;
  const retryIcon = "RetryIcon" in spec ? <spec.RetryIcon size={14} /> : null;

  return (
    <Flex
      flexDir="column"
      gap="3"
      animation={reducedMotion ? undefined : "fadeSlideIn 0.22s ease both"}
    >
      <Flex gap="3">
        <Box
          as="span"
          flex="none"
          w="34px"
          h="34px"
          borderRadius="full"
          bg={spec.tintBg}
          color={spec.tintFg}
          display="inline-flex"
          alignItems="center"
          justifyContent="center"
        >
          <Icon size={18} />
        </Box>
        <Flex flex="1" minW={0} flexDir="column" gap="2">
          <Text fontSize="sm" fontWeight="semibold" color="neutral.900">
            {t(spec.title)}
          </Text>
          <Text fontSize="xs" lineHeight="18px" color={MENU_SECONDARY_TEXT}>
            {t(spec.body)}
          </Text>
          {errorType === "denied" ? (
            <Flex gap="2" wrap="wrap">
              <Button
                {...actionButton}
                colorPalette="primary"
                onClick={onDismiss}
              >
                {t("chat.input.voice.error.typeInstead")}
              </Button>
              <Button
                {...secondaryButton}
                aria-expanded={showSteps}
                aria-controls={stepsId}
                onClick={() => setShowSteps((shown) => !shown)}
              >
                {t("chat.input.voice.error.howTo")}
              </Button>
            </Flex>
          ) : (
            <Flex gap="2" wrap="wrap">
              <Button
                {...actionButton}
                colorPalette="primary"
                gap="1.5"
                onClick={onRetry}
              >
                {retryIcon}
                {t("chat.input.voice.error.tryAgain")}
              </Button>
              <Button {...secondaryButton} onClick={onDismiss}>
                {t("chat.input.voice.error.typeInstead")}
              </Button>
            </Flex>
          )}
          {errorType === "denied" && (
            <Box
              as="ol"
              id={stepsId}
              hidden={!showSteps}
              ps="4"
              listStyleType="decimal"
              fontSize="xs"
              lineHeight="18px"
              color={MENU_SECONDARY_TEXT}
            >
              {[
                ...ALLOW_ACCESS_STEPS[browserFamily(navigator.userAgent)],
                "chat.input.voice.howTo.reload" as const,
              ].map((step) => (
                <li key={step}>{t(step)}</li>
              ))}
            </Box>
          )}
        </Flex>
      </Flex>
      {draft && (
        <Text fontSize="sm" color="neutral.900" wordBreak="break-word">
          {draft}
        </Text>
      )}
    </Flex>
  );
}
