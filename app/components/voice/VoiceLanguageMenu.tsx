import { useState } from "react";
import { Button, Popover, Portal } from "@chakra-ui/react";
import { CaretDownIcon, MicrophoneIcon } from "@phosphor-icons/react";
import { labelForLang } from "@/app/utils/speechLang";
import { useTranslation } from "@/src/shared/lib/i18n";
import DictationLanguagePicker from "./DictationLanguagePicker";
import {
  MENU_BORDER,
  MENU_SHADOW,
  MENU_SECONDARY_TEXT,
  MENU_SELECTED_TINT,
} from "@/src/shared/ui/language-menu/menu-tokens";

/**
 * The dictation language chip in the listening footer. It opens the
 * dictation language menu upward, since the prompt box sits low on screen.
 * `attention` outlines it while the user should check the language (nothing
 * heard yet, or the mismatch nudge is showing).
 */
export default function VoiceLanguageMenu({
  value,
  onChange,
  attention,
  defaultOpen = false,
}: {
  value: string;
  onChange: (code: string) => void;
  attention: boolean;
  /** Open the menu as the chip mounts ("Redo in another language"). */
  defaultOpen?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const label = labelForLang(value);
  const tinted = open || attention;

  return (
    <Popover.Root
      open={open}
      onOpenChange={(e) => setOpen(e.open)}
      positioning={{ placement: "top-start", strategy: "fixed" }}
      // Each opening starts on the first view with an empty search.
      lazyMount
      unmountOnExit
    >
      <Popover.Trigger asChild>
        <Button
          type="button"
          aria-label={t("chat.input.voice.language", { language: label })}
          variant="plain"
          h="auto"
          minW="0"
          px="6px"
          py="3px"
          gap="1"
          rounded="sm"
          borderWidth="1px"
          borderColor={attention ? "fg.link" : "transparent"}
          bg={tinted ? MENU_SELECTED_TINT : "transparent"}
          color={tinted ? "fg.link" : MENU_SECONDARY_TEXT}
          _hover={{ bg: MENU_SELECTED_TINT, color: "fg.link" }}
          fontSize="xs"
          fontWeight="medium"
        >
          <MicrophoneIcon size={14} />
          <span lang={value}>{label}</span>
          <CaretDownIcon size={8} weight="fill" />
        </Button>
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner>
          <Popover.Content
            w="280px"
            maxW="calc(100vw - 2rem)"
            maxH="min(36rem, var(--available-height))"
            display="flex"
            flexDir="column"
            p="0"
            rounded="lg"
            borderWidth="1px"
            borderColor={MENU_BORDER}
            bg="white"
            boxShadow={MENU_SHADOW}
            overflow="hidden"
          >
            <DictationLanguagePicker
              value={value}
              onChange={(code) => {
                onChange(code);
                setOpen(false);
              }}
            />
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  );
}
