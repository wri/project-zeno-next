import { Box, Flex, Heading, Text } from "@chakra-ui/react";

import useChatStore from "@/app/store/chatStore";
import { trackEvent } from "@/src/shared/lib/analytics/track-event";
import useViewContextStore from "@/app/store/viewContextStore";
import {
  englishT,
  useTranslation,
  type MessageKey,
} from "@/src/shared/lib/i18n";
import { useDashboard } from "./dashboardQueries";

/**
 * The dashboard surface's chat greeting (Figma node 1317-4279), rendered in
 * place of the map welcome message. Copy is deliberately generic — no
 * dataset/AOI templating yet — and every chip maps to an action the
 * experimental agent profile can actually take (generate_insights +
 * add_to_dashboard, show_imagery + add_map_widget, inspect_view_context,
 * search_blogs). The variant flips on widget count: an empty dashboard gets
 * "start building" framing, a populated one "refine".
 */
const NUDGE_VARIANTS: Record<
  "build" | "refine",
  { headingKey: MessageKey; bodyKey: MessageKey; chipKeys: MessageKey[] }
> = {
  build: {
    headingKey: "dashboards.nudges.build.heading",
    bodyKey: "dashboards.nudges.build.body",
    chipKeys: [
      "dashboards.nudges.chip.treeCoverLoss",
      "dashboards.nudges.chip.imagery",
      "dashboards.nudges.chip.forestLossDrivers",
    ],
  },
  refine: {
    headingKey: "dashboards.nudges.refine.heading",
    bodyKey: "dashboards.nudges.refine.body",
    chipKeys: [
      "dashboards.nudges.chip.summarize",
      "dashboards.nudges.chip.landCover",
      "dashboards.nudges.chip.imagery",
    ],
  },
};

interface DashboardChatNudgesProps {
  /**
   * Chips belong to the naked (pre-first-prompt) state only; the greeting
   * itself persists as the conversation's first block, like the map welcome.
   */
  showChips: boolean;
}

export default function DashboardChatNudges({
  showChips,
}: DashboardChatNudgesProps) {
  const viewContext = useViewContextStore((s) => s.viewContext);
  const dashboardId =
    viewContext?.page === "dashboard" ? viewContext.dashboard_id : "";
  const { data: dashboard } = useDashboard(dashboardId);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const { t } = useTranslation();

  // The detail page's own useDashboard call keeps this cache warm; until it
  // resolves neither variant is right, so render nothing rather than flash.
  if (!dashboard) return null;

  const variant =
    dashboard.widgets.length === 0
      ? NUDGE_VARIANTS.build
      : NUDGE_VARIANTS.refine;

  return (
    <Flex direction="column" gap={4} mt={2} mb={2}>
      <Box>
        {/* blue/blue-70 per the Figma page shell, as elsewhere in the feature */}
        <Heading
          as="h2"
          fontSize="md"
          fontWeight="medium"
          color="#0049AA"
          mb={2}
        >
          {t(variant.headingKey)}
        </Heading>
        <Text fontSize="xs">{t(variant.bodyKey)}</Text>
      </Box>
      {showChips && (
        <Flex direction="column" gap={3}>
          <Text fontSize="xs" color="fg.muted">
            {t("dashboards.nudges.suggestions")}
          </Text>
          <Flex direction="column" gap={2}>
            {variant.chipKeys.map((chip) => (
              <Box
                as="button"
                key={chip}
                px={3}
                py={2}
                rounded="lg"
                border="1px solid"
                borderColor="border.emphasized"
                fontSize="xs"
                textAlign="left"
                bg="bg"
                transition="all 0.24s ease"
                _hover={{
                  cursor: "pointer",
                  bg: "bg.subtle",
                  borderColor: "primary.solid",
                }}
                onClick={() => {
                  // English in analytics, whatever the UI language.
                  trackEvent({
                    event: "nudge_click",
                    nudge_type: "dashboard_chip",
                    chip_text: englishT(chip),
                  });
                  void sendMessage(t(chip));
                }}
              >
                {t(chip)}
              </Box>
            ))}
          </Flex>
        </Flex>
      )}
    </Flex>
  );
}
