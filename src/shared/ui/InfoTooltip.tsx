import type { ReactNode } from "react";
import { Box, Text } from "@chakra-ui/react";
import { InfoIcon } from "@phosphor-icons/react";

import { Tooltip } from "@/src/shared/ui/tooltip";
import { useTranslation } from "@/src/shared/lib/i18n";

/**
 * The info icon that opens a dark tooltip, shared by the curated chart titles
 * and the DETAIL/MEASURE pills so glyph, size, colour, delay and placement are
 * decided once. The body is mounted only while open — it is a handful of
 * styled nodes per tooltip and there are several per card.
 */
export function InfoTooltip({
  children,
  about,
  label,
  size = 16,
}: {
  children: ReactNode;
  /** Names the icon for screen readers: "About DETAIL", "About this chart". */
  about?: string;
  /**
   * The icon's whole name, in place of "About {about}", for a subject the
   * template can't take as is (French "À propos de les …" must read "des").
   */
  label?: string;
  /**
   * Glyph size in px. The default matches the headings and pills the icon was
   * introduced on; a caller sitting beside smaller type (the flux tree's 13px
   * row labels) steps it down so the icon reads as an annotation rather than
   * competing with the label.
   */
  size?: number;
}) {
  const { t } = useTranslation();
  return (
    <Tooltip
      content={children}
      variant="dark"
      showArrow
      openDelay={200}
      positioning={{ placement: "bottom" }}
      lazyMount
      unmountOnExit
    >
      <Box
        as="span"
        display="inline-flex"
        cursor="pointer"
        flexShrink={0}
        // Focusable and named, so the tooltip is reachable without a mouse.
        // `img` rather than `button`: the icon has no action of its own, so
        // announcing one would promise a press that does nothing.
        tabIndex={0}
        role="img"
        aria-label={
          label ??
          t("infoTooltip.about", {
            about: about ?? t("infoTooltip.thisChart"),
          })
        }
      >
        <InfoIcon size={size} color="#737C94" />
      </Box>
    </Tooltip>
  );
}

/** The bold heading that opens an info tooltip's body. */
export function InfoTitle({ children }: { children: ReactNode }) {
  return (
    <Text fontWeight="bold" mb="4px">
      {children}
    </Text>
  );
}

/** One "Term: description" row of an info tooltip; rows space themselves. */
export function InfoDefinition({
  term,
  children,
}: {
  term: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Text _notLast={{ mb: "8px" }}>
      <Text as="span" fontWeight="bold">
        {t("infoTooltip.term", { label: term })}
      </Text>{" "}
      {children}
    </Text>
  );
}
