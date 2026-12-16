"use client";
import {
  Box,
  Button,
  Flex,
  IconButton,
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import { LightningIcon, XIcon } from "@phosphor-icons/react";

import useZapPanelStore from "../model/zap-panel-store";
import type { ZapDecision, ZapStep, ZapStepStatus } from "../model/zap-plan";
import { ZapStepIcon } from "./ZapStepIcon";

const percent = (p: number) => `${Math.round(p * 100)}%`;

/** The answers of the decider: the question, the value, its source and probability. */
function ZapDecisions({ decisions }: { decisions: ZapDecision[] }) {
  if (decisions.length === 0) {
    return <Text color="fg.subtle">No decisions.</Text>;
  }
  return (
    <Stack gap={0.5} color="fg.subtle" aria-label="Zap decisions">
      {decisions.map((d) => (
        <Flex key={d.question} gap={2} align="center">
          <Text w="20" flexShrink={0}>
            {d.question}
          </Text>
          <Text truncate flex="1" title={d.label}>
            {d.label}
          </Text>
          {d.source && (
            <Text fontSize="2xs" title="Source of the value">
              {d.source}
            </Text>
          )}
          <Text>{percent(d.probability)}</Text>
        </Flex>
      ))}
    </Stack>
  );
}

export interface ZapPlanCardProps {
  /** The prompt of the plan, or of the plan in planning. */
  prompt: string;
  planning: boolean;
  steps: ZapStep[];
  stepStatus: ZapStepStatus[];
  /** The text under a step, e.g. why it was skipped. Else its detail. */
  stepDetail?: (step: ZapStep, status: ZapStepStatus) => string;
  decisions: ZapDecision[];
  /** The notes of the plan and the warnings of its steps. */
  notes: string[];
  /** The text when the plan has no steps. */
  emptyText: string;
  error: string | null;
}

/**
 * The zap plan card: the prompt, then the steps, each marked as it runs.
 * The decisions of the decider, with their probabilities, show only after
 * a click on "Details". The card opens when zap starts and closes when the
 * plan is done (`zap-panel-store`).
 */
export function ZapPlanCard({
  prompt,
  planning,
  steps,
  stepStatus,
  stepDetail,
  decisions,
  notes,
  emptyText,
  error,
}: ZapPlanCardProps) {
  const { details, toggleDetails, hide } = useZapPanelStore();
  const hasPlan = !planning && prompt !== "";

  return (
    <Stack gap={2} px={4} py={3} fontSize="xs" maxH="50vh" overflowY="auto">
      <Flex align="center" gap={1.5} color="fg.muted">
        <LightningIcon size={14} weight="fill" />
        <Text truncate flex="1" fontWeight="medium" color="fg">
          {prompt || "Zap"}
        </Text>
        {hasPlan && (
          <Button
            size="2xs"
            variant="ghost"
            fontWeight="normal"
            onClick={toggleDetails}
            aria-expanded={details}
          >
            {details ? "Hide details" : "Show details"}
          </Button>
        )}
        <IconButton
          aria-label="Close"
          title="Close"
          size="2xs"
          variant="ghost"
          onClick={hide}
        >
          <XIcon />
        </IconButton>
      </Flex>

      {planning && (
        <Flex align="center" gap={2} color="fg.muted">
          <Spinner size="xs" />
          Planning…
        </Flex>
      )}

      {hasPlan && (
        <Stack gap={1.5}>
          {steps.map((step, i) => {
            const status = stepStatus[i] ?? "pending";
            return (
              <Flex key={`${step.kind}-${i}`} gap={2} align="flex-start">
                <Box pt="1px">
                  <ZapStepIcon status={status} />
                </Box>
                <Box minW={0}>
                  <Text
                    fontSize="sm"
                    color={status === "skipped" ? "fg.subtle" : "fg"}
                  >
                    {step.title}
                  </Text>
                  <Text color="fg.muted">
                    {stepDetail ? stepDetail(step, status) : step.detail}
                  </Text>
                </Box>
              </Flex>
            );
          })}
          {steps.length === 0 && <Text color="fg.muted">{emptyText}</Text>}
          {notes.map((note) => (
            <Text key={note} color="fg.warning">
              {note}
            </Text>
          ))}
          {details && (
            <Box pt={1.5} borderTopWidth="1px">
              <ZapDecisions decisions={decisions} />
            </Box>
          )}
        </Stack>
      )}

      {error && <Text color="fg.error">{error}</Text>}
    </Stack>
  );
}
