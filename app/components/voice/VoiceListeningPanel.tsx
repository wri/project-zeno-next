import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { StopIcon } from "@phosphor-icons/react";
import { labelForLang } from "@/app/utils/speechLang";
import { useTranslation } from "@/src/shared/lib/i18n";
import VoiceLanguageMenu from "./VoiceLanguageMenu";
import {
  MENU_BORDER,
  MENU_SECONDARY_TEXT,
} from "@/src/shared/ui/language-menu/menu-tokens";
import { MUTED_TEXT } from "./voiceStyles";

function formatTimer(seconds: number): string {
  const mm = Math.floor(seconds / 60);
  const ss = seconds % 60;
  return `${mm}:${ss < 10 ? "0" : ""}${ss}`;
}

/**
 * The "listening" state of the voice prompt box: a red pulsing dot naming the
 * dictation language, a timer, the live transcript (finalised text plus greyed interim words), the
 * dictation language chip, Cancel, and "Stop & use".
 */
export default function VoiceListeningPanel({
  seconds,
  committed,
  interim,
  lang,
  onLangChange,
  onCancel,
  onStop,
  reducedMotion,
}: {
  seconds: number;
  committed: string;
  interim: string;
  lang: string;
  onLangChange: (code: string) => void;
  onCancel: () => void;
  onStop: () => void;
  reducedMotion: boolean;
}) {
  const { t } = useTranslation();
  const language = labelForLang(lang);
  const hasTranscript = committed.length > 0 || interim.length > 0;

  return (
    <Flex
      flexDir="column"
      animation={reducedMotion ? undefined : "fadeSlideIn 0.22s ease both"}
    >
      <Flex align="center" justify="space-between" gap="2">
        <Flex align="center" gap="2" minW={0}>
          <Box
            w="9px"
            h="9px"
            flexShrink={0}
            borderRadius="full"
            bg="red.500"
            animation={reducedMotion ? undefined : "vpDotBlink 1s infinite"}
          />
          <Text fontSize="xs" color={MENU_SECONDARY_TEXT} truncate>
            {t("chat.input.voice.listeningIn", { language })}
          </Text>
        </Flex>
        <Text
          fontFamily="mono"
          fontSize="xs"
          color={MUTED_TEXT}
          css={{ fontVariantNumeric: "tabular-nums" }}
        >
          {formatTimer(seconds)}
        </Text>
      </Flex>

      <Box
        lang={lang}
        mt="2.5"
        minH="21px"
        fontSize="sm"
        lineHeight="21px"
        color="neutral.900"
      >
        {hasTranscript ? (
          <>
            <Text as="span">{committed}</Text>
            <Text as="span" color={MUTED_TEXT}>
              {interim ? `${committed ? " " : ""}${interim}` : ""}
            </Text>
          </>
        ) : (
          <Text as="span" color={MUTED_TEXT}>
            {t("chat.input.voice.speakHint", { language })}
          </Text>
        )}
      </Box>

      <Flex justify="space-between" align="center" gap="2" mt="2.5">
        <VoiceLanguageMenu
          value={lang}
          onChange={onLangChange}
          // Outlined until something is heard.
          attention={committed.trim() === ""}
        />
        <Flex align="center" gap="2">
          <Button
            type="button"
            onClick={onCancel}
            variant="outline"
            h="32px"
            px="10px"
            rounded="full"
            bg="transparent"
            borderColor={MENU_BORDER}
            color={MENU_SECONDARY_TEXT}
            fontSize="xs"
            fontWeight="medium"
          >
            {t("chat.input.voice.cancel")}
          </Button>
          <Button
            type="button"
            onClick={onStop}
            h="32px"
            pl="1"
            pr="3"
            gap="2"
            rounded="full"
            bg="red.500"
            color="white"
            _hover={{ bg: "red.600" }}
            fontSize="xs"
            fontWeight="semibold"
          >
            <Box
              as="span"
              w="22px"
              h="22px"
              borderRadius="full"
              bg="whiteAlpha.300"
              display="inline-flex"
              alignItems="center"
              justifyContent="center"
            >
              <StopIcon size={11} weight="fill" />
            </Box>
            {t("chat.input.voice.stopAndUse")}
          </Button>
        </Flex>
      </Flex>
    </Flex>
  );
}
