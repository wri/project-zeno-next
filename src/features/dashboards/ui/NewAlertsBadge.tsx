import { Box, Flex, Text } from "@chakra-ui/react";

import { useTranslation } from "@/src/shared/lib/i18n";

/**
 * "New alerts": the Figma Badge (sm, pill colour, dot, error) a dashboard
 * card carries when its area had integrated alerts in the summary's period.
 * One badge per dashboard whatever the alert sources; the dashboard itself
 * tells them apart. `sources`, given where fires count too (`?ff=viirs`),
 * makes it read "New alerts this week", with "· 2 sources" for both.
 */
export default function NewAlertsBadge({ sources }: { sources?: number }) {
  const { t } = useTranslation();
  return (
    <Flex
      align="center"
      gap="4px"
      pl="6px"
      pr="8px"
      py="2px"
      bg="#FEF2F2"
      borderWidth="1px"
      borderColor="#F8BABA"
      rounded="4px"
    >
      <Box
        aria-hidden
        flexShrink={0}
        boxSize="6px"
        rounded="full"
        bg="#EF4444"
      />
      <Text
        fontFamily="mono"
        fontSize="10px"
        lineHeight="18px"
        color="#B91C1C"
        // The "this week" labels outgrow a card in several languages.
        whiteSpace={sources ? "normal" : "nowrap"}
      >
        {!sources
          ? t("dashboards.card.newAlerts")
          : sources > 1
            ? t("dashboards.card.newAlertsSources", { count: sources })
            : t("dashboards.card.newAlertsWeek")}
      </Text>
    </Flex>
  );
}
