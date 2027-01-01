import { Box, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "@/src/shared/lib/i18n";
import { MENU_BORDER, MENU_SECONDARY_TEXT } from "./menu-tokens";

/**
 * The text of a language row in a language menu: its own name, a "Preferred"
 * badge when `preferred`, and the English name beneath (omitted where it
 * would repeat). `selected` tints the own name.
 */
export default function LanguageRowLabel({
  native,
  english,
  selected,
  preferred,
  nativeLang,
}: {
  native: string;
  english: string;
  selected: boolean;
  /** Shows the "Preferred" badge. */
  preferred?: boolean;
  /** Language of `native` when the row does not already carry it. */
  nativeLang?: string;
}) {
  const { t } = useTranslation();
  return (
    <Box flex="1" minW={0} textAlign="start">
      <Flex align="center" gap="2">
        <Text
          lang={nativeLang}
          fontSize="sm"
          lineHeight="18px"
          color={selected ? "fg.link" : "neutral.900"}
          fontWeight={selected ? "medium" : "normal"}
        >
          {native}
        </Text>
        {preferred && (
          <Text
            as="span"
            px="6px"
            py="1px"
            rounded="sm"
            borderWidth="1px"
            borderColor={MENU_BORDER}
            bg="white"
            color={MENU_SECONDARY_TEXT}
            fontSize="10px"
            lineHeight="13px"
            fontWeight="medium"
          >
            {t("header.language.preferred")}
          </Text>
        )}
      </Flex>
      {english !== native && (
        <Text
          fontSize="xs"
          lineHeight="16px"
          color={MENU_SECONDARY_TEXT}
          lang="en"
        >
          {english}
        </Text>
      )}
    </Box>
  );
}
