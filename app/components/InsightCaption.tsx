import { Box, Flex, Text, useDisclosure } from "@chakra-ui/react";
import {
  DATASET_CARD_BY_ID,
  type DatasetCardConfig,
} from "@/app/constants/datasets";
import { datasetCardInfo } from "@/app/utils/datasetCardInfo";
import type { AnalyzedDataset } from "@/src/entities/insight";
import { VERIFICATION_EYEBROW } from "@/src/shared/ui/entity-card";
import { Tooltip } from "@/src/shared/ui/tooltip";
import { DatasetInfoModal } from "./DatasetInfoModal";

const AI_DISCLAIMER =
  "This visualization includes AI-generated charts and data summaries. AI models may produce incomplete or incorrect information. Please verify all outputs before using them in your work.";

/**
 * The caption's labels: `source` starts a curated caption that names its
 * dataset ("SOURCE: Tree cover loss"). The onboarding tour's copy imports
 * them, so a rename reaches both.
 */
export const INSIGHT_CAPTION_LABELS = {
  source: "SOURCE",
  sourceData: "SOURCE DATA",
  aiAssisted: "AI-ASSISTED",
} as const;

// A curated chart can sit beside text the model wrote, so the note
// vouches for the charts and figures only, never the whole answer.
function sourceDataNote(datasetName: string | undefined, linked: boolean) {
  const note = `The charts and figures come straight from ${datasetName ?? "the source data"} through a direct data query. No AI model made them.`;
  return linked
    ? `${note} Select the dataset name to see how the data was made.`
    : note;
}

function CaptionTooltip({ heading, body }: { heading: string; body: string }) {
  return (
    <Box display="flex" flexDirection="column" gap="2px" maxW="296px">
      <Text
        fontFamily="body"
        fontSize="12px"
        lineHeight="150%"
        fontWeight="medium"
        color="#FFFFFF"
      >
        {heading}
      </Text>
      <Text
        fontFamily="body"
        fontSize="12px"
        lineHeight="150%"
        fontWeight="normal"
        color="#B2B6BD"
      >
        {body}
      </Text>
    </Box>
  );
}

// A long name truncates; its full text is in the title and the modal.
const NAME_STYLE = {
  display: "inline-block",
  maxW: "28ch",
  truncate: true,
  color: "#3A4048",
  verticalAlign: "bottom",
  letterSpacing: "0.01em",
} as const;

// The caption's link look, shared by the dataset name and "Learn more".
const LINK_STYLE = { color: "fg.link", textDecoration: "underline" } as const;

// The disclosure lives beside its trigger, so only a linked name holds the
// modal state.
function DatasetNameButton({
  name,
  card,
}: {
  name: string;
  card: DatasetCardConfig;
}) {
  const { open, onOpen, onClose } = useDisclosure();
  return (
    <>
      <Box
        as="button"
        {...NAME_STYLE}
        {...LINK_STYLE}
        textUnderlineOffset="2px"
        cursor="pointer"
        title={name}
        aria-haspopup="dialog"
        onClick={onOpen}
        _focusVisible={{
          outlineWidth: "2px",
          outlineStyle: "solid",
          outlineColor: "fg.link",
          outlineOffset: "2px",
          borderRadius: "2px",
        }}
        // Paper cannot open a modal, so the name prints as plain text.
        _print={{ color: NAME_STYLE.color, textDecoration: "none" }}
      >
        {name}
      </Box>
      <DatasetInfoModal
        isOpen={open}
        onClose={onClose}
        {...datasetCardInfo(card)}
      />
    </>
  );
}

/**
 * Caption that says where an insight came from, in the map workspace,
 * the Analyses pane and dashboards. Both variants carry a
 * "Learn more" tooltip; `showLearnMore={false}` drops it for compact badges.
 * It is hidden in print by the caption itself, where nothing can be hovered.
 * curated → green check circle + "SOURCE: <dataset>" (direct data query), or
 *   "SOURCE DATA" when the surface does not know the dataset. Never guess
 *   one: a wrong name is worse than none. The name opens the dataset's
 *   metadata when the catalog has a card for it, else it is plain text.
 * default → gray sparkle + "AI-ASSISTED" (AI-generated, carries a disclaimer)
 */
export default function InsightCaption({
  curated,
  dataset,
  showLearnMore = true,
}: {
  curated?: boolean;
  /**
   * The one dataset a curated insight was computed from, as the backend
   * recorded it. An AI-assisted caption names no dataset, so it ignores this.
   */
  dataset?: AnalyzedDataset;
  showLearnMore?: boolean;
}) {
  // One rule for an empty name, so the label and the note never disagree.
  const named = curated && dataset?.name ? dataset : undefined;
  const name = named?.name;
  // The card is the one the Data catalog opens; with no card (or no recorded
  // id) the name stays plain text.
  const card =
    named?.id !== undefined ? DATASET_CARD_BY_ID[named.id] : undefined;
  const spec = VERIFICATION_EYEBROW[curated ? "verified" : "ai-generated"];
  const BadgeIcon = spec.Icon;
  return (
    <Flex align="center" gap="4px" h="16px">
      {BadgeIcon && (
        <BadgeIcon size={12} weight={spec.iconWeight} color={spec.iconColor} />
      )}
      <Text
        fontSize="10px"
        fontFamily="mono"
        fontWeight="normal"
        lineHeight="16px"
        letterSpacing="0.03em"
        color={spec.color}
        whiteSpace="nowrap"
      >
        {!curated ? (
          INSIGHT_CAPTION_LABELS.aiAssisted
        ) : name ? (
          <>
            {`${INSIGHT_CAPTION_LABELS.source}: `}
            {card ? (
              <DatasetNameButton name={name} card={card} />
            ) : (
              <Box as="span" {...NAME_STYLE} title={name}>
                {name}
              </Box>
            )}
          </>
        ) : (
          INSIGHT_CAPTION_LABELS.sourceData
        )}
        {showLearnMore && (
          // Paper cannot hover, so the whole "Learn more" part is hidden in print.
          <Box as="span" _print={{ display: "none" }}>
            {" · "}
            <Tooltip
              variant="dark"
              content={
                curated ? (
                  <CaptionTooltip
                    heading={INSIGHT_CAPTION_LABELS.sourceData}
                    body={sourceDataNote(name, !!card)}
                  />
                ) : (
                  <CaptionTooltip
                    heading={INSIGHT_CAPTION_LABELS.aiAssisted}
                    body={AI_DISCLAIMER}
                  />
                )
              }
              showArrow
              positioning={{ placement: "bottom" }}
              openDelay={100}
              closeDelay={100}
            >
              <Box
                as="span"
                {...LINK_STYLE}
                cursor="help"
                tabIndex={0}
                aria-label={
                  curated
                    ? "Learn more about source data"
                    : "Learn more about AI-assisted analysis"
                }
              >
                Learn more
              </Box>
            </Tooltip>
          </Box>
        )}
      </Text>
    </Flex>
  );
}
