import { useEffect, useRef, useState } from "react";
import { Box, Button, Flex, IconButton, Input, Text } from "@chakra-ui/react";
import {
  CaretLeftIcon,
  CaretRightIcon,
  CheckIcon,
  MagnifyingGlassIcon,
  TranslateIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import useAuthStore from "@/app/store/authStore";
import {
  familyCodes,
  familyForLang,
  labelForLang,
  VOICE_LANGUAGE_CODES,
  type VoiceLanguageFamily,
} from "@/app/utils/speechLang";
import {
  dictationMenuSections,
  searchDictationLanguages,
} from "@/app/utils/dictationLanguageMenu";
import { matchLocale, useTranslation } from "@/src/shared/lib/i18n";
import {
  HAIRLINE,
  MUTED_TEXT,
  SECONDARY_TEXT,
  SELECTED_TINT,
} from "./voiceStyles";

const LANGUAGE_COUNT = VOICE_LANGUAGE_CODES.length;

function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <Text
      fontFamily="mono"
      fontSize="10px"
      fontWeight="medium"
      textTransform="uppercase"
      color={MUTED_TEXT}
      pl="14px"
      pt="10px"
      pb="1"
    >
      {children}
    </Text>
  );
}

/**
 * One language: its own name with the English name beneath (omitted where it
 * would repeat), the "Preferred" tag, and a check when it is the dictation
 * language. The selected language shows its regional variants as chips.
 */
function LanguageOption({
  family,
  value,
  preferred,
  onChange,
}: {
  family: VoiceLanguageFamily;
  value: string;
  preferred: boolean;
  onChange: (code: string) => void;
}) {
  const { t } = useTranslation();
  const codes = familyCodes(family);
  const selected = familyForLang(value) === family;

  return (
    <>
      <Button
        type="button"
        variant="plain"
        w="full"
        h="50px"
        px="14px"
        py="2"
        gap="10px"
        rounded="none"
        justifyContent="space-between"
        fontWeight="normal"
        bg={selected ? SELECTED_TINT : undefined}
        _hover={{ bg: selected ? SELECTED_TINT : "neutral.200" }}
        aria-pressed={selected}
        // The selected row keeps its variant; another row picks its default.
        onClick={() => onChange(selected ? value : codes[0])}
      >
        <Flex flexDir="column" align="flex-start" gap="1px" minW={0}>
          <Flex align="center" gap="2">
            <Text
              as="span"
              lang={codes[0]}
              fontSize="sm"
              lineHeight="18px"
              color={selected ? "fg.link" : "neutral.900"}
              fontWeight={selected ? "medium" : "normal"}
            >
              {family.native}
            </Text>
            {preferred && (
              <Text
                as="span"
                px="6px"
                py="1px"
                rounded="sm"
                borderWidth="1px"
                borderColor={HAIRLINE}
                bg="white"
                color={SECONDARY_TEXT}
                fontSize="10px"
                lineHeight="13px"
                fontWeight="medium"
              >
                {t("header.language.preferred")}
              </Text>
            )}
          </Flex>
          {family.base !== family.native && (
            <Text
              as="span"
              lang="en"
              fontSize="xs"
              lineHeight="16px"
              color={SECONDARY_TEXT}
            >
              {family.base}
            </Text>
          )}
        </Flex>
        {selected && (
          <Box as="span" color="fg.link" display="inline-flex" flexShrink={0}>
            <CheckIcon size={16} />
          </Box>
        )}
      </Button>
      {selected && family.variants && (
        <Flex gap="6px" pl="14px" pt="2px" pb="10px" wrap="wrap">
          {family.variants.map((variant) => {
            const on = variant.code === value;
            return (
              <Button
                key={variant.code}
                type="button"
                variant="plain"
                h="auto"
                minW="0"
                px="2"
                py="2px"
                rounded="full"
                borderWidth="1px"
                borderColor={on ? "primary.solid" : HAIRLINE}
                bg={on ? "primary.solid" : "white"}
                color={on ? "white" : SECONDARY_TEXT}
                fontSize="xs"
                fontWeight="medium"
                lang={variant.code}
                aria-label={labelForLang(variant.code)}
                aria-pressed={on}
                onClick={() => onChange(variant.code)}
              >
                {variant.tag}
              </Button>
            );
          })}
        </Flex>
      )}
    </>
  );
}

/**
 * The dictation language menu's content, in two views: suggested and
 * priority languages with a way into the full list, and the full list A–Z
 * with a search. Choosing a language calls `onChange` with its BCP-47 tag.
 */
export default function DictationLanguagePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (code: string) => void;
}) {
  const { t } = useTranslation();
  const preferred = useAuthStore((s) => matchLocale(s.preferredLanguageCode));
  const [view, setView] = useState<"main" | "all">("main");
  const [query, setQuery] = useState("");
  const allLanguagesRef = useRef<HTMLButtonElement>(null);
  const returningRef = useRef(false);

  // Back from the full list, focus returns to the row that opened it.
  useEffect(() => {
    if (view === "main" && returningRef.current) {
      returningRef.current = false;
      allLanguagesRef.current?.focus();
    }
  }, [view]);

  const option = (family: VoiceLanguageFamily) => (
    <LanguageOption
      key={family.base}
      family={family}
      value={value}
      preferred={!!family.locale && family.locale === preferred}
      onChange={onChange}
    />
  );

  if (view === "all") {
    const results = searchDictationLanguages(query);
    return (
      <Flex flexDir="column" flex="1" minH={0}>
        <Flex align="center" gap="6px" pl="10px" pr="14px" pt="10px">
          <IconButton
            type="button"
            variant="plain"
            size="2xs"
            minW="0"
            h="auto"
            p="0"
            color="neutral.900"
            aria-label={t("chat.input.voice.menu.back")}
            onClick={() => {
              returningRef.current = true;
              setQuery("");
              setView("main");
            }}
          >
            <CaretLeftIcon size={14} />
          </IconButton>
          <Text fontSize="xs" fontWeight="semibold" color="neutral.900">
            {t("chat.input.voice.menu.allLanguagesTitle")}
          </Text>
        </Flex>
        <Box p="10px" borderBottomWidth="1px" borderColor={HAIRLINE}>
          <Flex
            align="center"
            gap="2"
            pl="10px"
            pr="2"
            py="7px"
            bg="white"
            borderWidth="1px"
            borderColor={HAIRLINE}
            rounded="sm"
            _focusWithin={{ borderColor: "primary.focusRing" }}
          >
            <Box as="span" display="inline-flex" color="neutral.500">
              <MagnifyingGlassIcon size={16} />
            </Box>
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("chat.input.voice.menu.search", {
                count: LANGUAGE_COUNT,
              })}
              aria-label={t("chat.input.voice.menu.search", {
                count: LANGUAGE_COUNT,
              })}
              autoFocus
              flex="1"
              minW="0"
              h="auto"
              p="0"
              border="none"
              bg="transparent"
              fontSize="13px"
              _placeholder={{ color: "neutral.500" }}
              _focus={{ outline: "none", boxShadow: "none" }}
              _focusVisible={{ outline: "none", boxShadow: "none" }}
            />
            {query && (
              <IconButton
                type="button"
                variant="plain"
                size="2xs"
                minW="0"
                h="auto"
                p="0"
                color="neutral.500"
                aria-label={t("chat.input.voice.menu.clearSearch")}
                onClick={() => setQuery("")}
              >
                <XCircleIcon size={14} />
              </IconButton>
            )}
          </Flex>
        </Box>
        <Box flex="1" minH={0} overflowY="auto" pb="1">
          {results.length > 0 ? (
            <>
              <GroupLabel>{t("chat.input.voice.menu.aToZ")}</GroupLabel>
              {results.map(option)}
            </>
          ) : (
            <Flex flexDir="column" align="center" py="5" px="3">
              <Box as="span" color="neutral.400">
                <TranslateIcon size={18} />
              </Box>
              <Text
                fontSize="xs"
                color={SECONDARY_TEXT}
                mt="1.5"
                textAlign="center"
              >
                {t("chat.input.voice.menu.noMatch", { query: query.trim() })}
              </Text>
            </Flex>
          )}
        </Box>
      </Flex>
    );
  }

  const { suggested, priority } = dictationMenuSections(value, preferred);
  return (
    <Flex flexDir="column" flex="1" minH={0}>
      <Box
        px="14px"
        pt="10px"
        pb="2"
        borderBottomWidth="1px"
        borderColor={HAIRLINE}
      >
        <Text fontSize="xs" fontWeight="semibold" color="neutral.900">
          {t("chat.input.voice.menu.title")}
        </Text>
        <Text fontSize="xs" lineHeight="15px" color={SECONDARY_TEXT} mt="2px">
          {t("chat.input.voice.menu.subtitle")}
        </Text>
      </Box>
      <Box flex="1" minH={0} overflowY="auto">
        <GroupLabel>{t("chat.input.voice.menu.suggested")}</GroupLabel>
        {suggested.map(option)}
        {priority.length > 0 && (
          <>
            <Box h="1px" mx="14px" bg={HAIRLINE} />
            <GroupLabel>{t("chat.input.voice.menu.priority")}</GroupLabel>
            {priority.map(option)}
          </>
        )}
      </Box>
      <Button
        ref={allLanguagesRef}
        type="button"
        variant="plain"
        w="full"
        h="auto"
        px="14px"
        py="10px"
        rounded="none"
        justifyContent="space-between"
        borderTopWidth="1px"
        borderColor={HAIRLINE}
        color="fg.link"
        fontSize="xs"
        fontWeight="medium"
        _hover={{ bg: "neutral.200" }}
        onClick={() => setView("all")}
      >
        {t("chat.input.voice.menu.allLanguages", { count: LANGUAGE_COUNT })}
        <CaretRightIcon size={12} />
      </Button>
    </Flex>
  );
}
