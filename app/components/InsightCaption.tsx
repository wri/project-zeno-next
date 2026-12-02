import { Box, Flex, Text, useDisclosure } from "@chakra-ui/react";
import {
  DATASET_CARD_BY_ID,
  type DatasetCardConfig,
} from "@/app/constants/datasets";
import type { AnalyzedDataset } from "@/src/entities/insight";
import { VERIFICATION_EYEBROW } from "@/src/shared/ui/entity-card";
import { Tooltip } from "@/src/shared/ui/tooltip";
import { DatasetInfoModal } from "./DatasetInfoModal";

const AI_DISCLAIMER =
  "This visualization includes AI-generated charts and data summaries. AI models may produce incomplete or incorrect information. Please verify all outputs before using them in your work.";

// A curated chart can sit beside text the model wrote, so the note
// vouches for the charts and figures only, never the whole answer.
function sourceDataNote(datasetName: string | undefined, linked: boolean) {
  const note = `The charts and figures come straight from ${datasetName ?? "the source data"} through a direct data query. No AI model made them.`;
  return linked
    ? `${note} Select the dataset name to see how the data was made.`
    : note;
}

// Ids already logged, so a dashboard full of captions logs each one once.
const idsWithoutCard = new Set<number>();

/**
 * The catalog card whose metadata the dataset name opens: the same card the
 * Data catalog opens. No card means no metadata to open, so the name stays
 * plain text. A recorded id with no card means the frontend catalog lags the
 * backend, which is logged.
 */
function catalogCard(dataset: AnalyzedDataset): DatasetCardConfig | undefined {
  if (dataset.id === undefined) return undefined;
  const card: DatasetCardConfig | undefined = DATASET_CARD_BY_ID[dataset.id];
  if (!card && !idsWithoutCard.has(dataset.id)) {
    idsWithoutCard.add(dataset.id);
    console.warn(
      `[InsightCaption] no catalog card for dataset ${dataset.id} (${dataset.name})`
    );
  }
  return card;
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
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  verticalAlign: "bottom",
  letterSpacing: "0.01em",
} as const;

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
  const { open, onOpen, onClose } = useDisclosure();
  // One rule for an empty name, so the label and the note never disagree.
  const named = curated && dataset?.name ? dataset : undefined;
  const name = named?.name;
  const card = named ? catalogCard(named) : undefined;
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
          "AI-ASSISTED"
        ) : name ? (
          <>
            {"SOURCE: "}
            {card ? (
              <Box
                as="button"
                {...NAME_STYLE}
                fontFamily="inherit"
                fontSize="inherit"
                lineHeight="inherit"
                fontWeight="inherit"
                p="0"
                bg="transparent"
                color="#0049AA"
                textDecoration="underline"
                textUnderlineOffset="2px"
                cursor="pointer"
                title={name}
                aria-haspopup="dialog"
                // The caption can sit inside a clickable card.
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen();
                }}
                _focusVisible={{
                  outline: "2px solid #0049AA",
                  outlineOffset: "2px",
                  borderRadius: "2px",
                }}
                // Paper cannot open a modal, so the name prints as plain text.
                _print={{ color: "#3A4048", textDecoration: "none" }}
              >
                {name}
              </Box>
            ) : (
              <Box as="span" {...NAME_STYLE} color="#3A4048" title={name}>
                {name}
              </Box>
            )}
          </>
        ) : (
          "SOURCE DATA"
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
                    heading="SOURCE DATA"
                    body={sourceDataNote(name, !!card)}
                  />
                ) : (
                  <CaptionTooltip heading="AI-ASSISTED" body={AI_DISCLAIMER} />
                )
              }
              showArrow
              positioning={{ placement: "bottom" }}
              openDelay={100}
              closeDelay={100}
            >
              <Box
                as="span"
                color="#0049AA"
                textDecoration="underline"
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
      {card && (
        <DatasetInfoModal isOpen={open} onClose={onClose} dataset={card} />
      )}
    </Flex>
  );
}
