import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { MicrophoneIcon } from "@phosphor-icons/react";
import { labelForLang } from "@/app/utils/speechLang";
import { useTranslation } from "@/src/shared/lib/i18n";
import { NUDGE } from "./voiceStyles";

/**
 * The after-stop check, under the textarea: the transcript was committed
 * while it sounded like another language than the one dictated in.
 */
export default function LowConfidenceNote({
  lang,
  onRedo,
  disabled,
}: {
  /** The language the transcript was dictated in. */
  lang: string;
  /** Remove the transcript and listen again with the language menu open. */
  onRedo: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <Flex
      role="status"
      gap="6px"
      align="flex-start"
      my="2"
      color={NUDGE.fg}
      fontSize="xs"
      lineHeight="17px"
    >
      <Box as="span" display="inline-flex" flexShrink={0} mt="1px">
        <MicrophoneIcon size={14} />
      </Box>
      <Text>
        {t("chat.input.voice.lowConfidence", { language: labelForLang(lang) })}{" "}
        <Button
          type="button"
          variant="plain"
          display="inline"
          h="auto"
          minW="0"
          p="0"
          verticalAlign="baseline"
          color="fg.link"
          fontSize="xs"
          lineHeight="17px"
          fontWeight="medium"
          textDecoration="underline"
          onClick={onRedo}
          disabled={disabled}
        >
          {t("chat.input.voice.redo")}
        </Button>
      </Text>
    </Flex>
  );
}
