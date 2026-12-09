import { Button } from "@chakra-ui/react";
import { CheckIcon, SparkleIcon } from "@phosphor-icons/react";
import { AnalyseSuggestion } from "@/src/entities/chat";
import useChatStore from "@/app/store/chatStore";
import { trackEvent } from "@/src/shared/lib/analytics/track-event";
import { runAnalysis } from "@/app/lib/analysis/runAnalysis";

/**
 * The nudge's button text. The onboarding tour's copy builds its label with
 * this, so a rename reaches both.
 */
export const analyseNudgeLabel = (datasetName: string, areaName: string) =>
  `Generate ${datasetName} Insight for ${areaName}`;

export default function AnalyseNudge({
  messageId,
  suggestion,
}: {
  messageId: string;
  suggestion: AnalyseSuggestion;
}) {
  // Accepted state lives on the message so the card survives re-mounts and
  // accepted nudges persist in the thread when a new selection is made.
  const accepted = suggestion.accepted ?? false;

  const handleAnalyse = () => {
    if (accepted) return;
    trackEvent({
      event: "nudge_click",
      nudge_type: "generate_insight",
      dataset_name: suggestion.datasetName,
      area_name: suggestion.areaName,
    });
    useChatStore.getState().acceptAnalyseNudge(messageId);
    runAnalysis(suggestion);
  };

  // Matches the agent prompt wording (buildAnalysisPrompt) so the message the
  // user sends on accept reads identically to the button they clicked.
  const label = analyseNudgeLabel(suggestion.datasetName, suggestion.areaName);

  return (
    <Button
      w="full"
      variant="outline"
      justifyContent="flex-start"
      gap={2}
      px={3}
      py={2}
      h="auto"
      minH={10}
      fontSize="xs"
      fontWeight="light"
      textAlign="left"
      whiteSpace="normal"
      rounded="lg"
      borderColor={accepted ? "primary.500" : "border.emphasized"}
      _hover={
        accepted
          ? undefined
          : { bg: "primary.50", borderColor: "primary.emphasized" }
      }
      onClick={handleAnalyse}
      disabled={accepted}
    >
      {accepted ? (
        <CheckIcon weight="bold" color="var(--chakra-colors-primary-solid)" />
      ) : (
        <SparkleIcon weight="thin" color="var(--chakra-colors-primary-solid)" />
      )}
      {label}
    </Button>
  );
}
