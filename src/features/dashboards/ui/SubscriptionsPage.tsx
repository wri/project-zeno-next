import { useState } from "react";
import {
  Box,
  Button,
  Container,
  Flex,
  Heading,
  Link as ChakraLink,
  Switch,
  Text,
} from "@chakra-ui/react";
import { ArrowLeftIcon, InfoIcon } from "@phosphor-icons/react";

import { toaster } from "@/src/shared/ui/toaster";
import { useAuthStore } from "@/src/entities/session";
import { useFeatureFlag, useWithFlags } from "@/src/shared/lib/feature-flags";
import { Link, useRouter } from "@/src/shared/lib/router";
import { httpDetail } from "../api/http";
import type { DatasetDashboardIds } from "../api/schemas";
import { hasEmailOn, toSubscriptionRows } from "../model/subscription-rows";
import BetaTag from "./BetaTag";
import {
  useDashboards,
  useRestoreEmails,
  useSetEmailSubscription,
  useTurnOffAllEmails,
} from "./dashboardQueries";

const INELIGIBLE_REASON = "Needs an integrated alerts chart or map";
const FIRES_INELIGIBLE_REASON = "Needs a fires chart or map";

const anyChanged = (changed: DatasetDashboardIds) =>
  Object.values(changed).some((ids) => ids.length > 0);

const toastError = (title: string, error: unknown) =>
  toaster.create({
    title,
    description: httpDetail(error) ?? "Please try again.",
    type: "error",
    duration: 4000,
  });

/**
 * Every dashboard the user owns, with its email switch, and one button that
 * turns all emails off. The banner that confirms it keeps the exact set it
 * turned off, so Undo turns on those dashboards and no others.
 */
export default function SubscriptionsPage() {
  const router = useRouter();
  const withFlags = useWithFlags();
  // Fires has its own column, copy and note; without the flag the page is
  // the Integrated alerts one.
  const fires = useFeatureFlag("viirs");
  const email = useAuthStore((s) => s.userEmail);
  const { data: dashboards, isLoading, isError } = useDashboards();
  const rows = toSubscriptionRows(dashboards ?? []);
  // The dashboards the last "turn off all" changed, per dataset; set while the
  // banner shows.
  const [undoIds, setUndoIds] = useState<DatasetDashboardIds | null>(null);

  const setEmail = useSetEmailSubscription((error) =>
    toastError("Couldn't update alert emails", error)
  );
  const turnOffAll = useTurnOffAllEmails({
    // A second click that changes nothing keeps the banner and its Undo.
    onSuccess: (changed) => {
      if (anyChanged(changed)) setUndoIds(changed);
    },
    onError: (error) => toastError("Couldn't turn off alert emails", error),
  });
  const restore = useRestoreEmails({
    onSuccess: ({ skipped }) => {
      setUndoIds(null);
      if (skipped.length > 0) {
        toaster.create({
          title: "Some alert emails stayed off",
          description: `${skipped.length} dashboard${skipped.length === 1 ? "" : "s"} couldn't be turned back on.`,
          type: "info",
          duration: 6000,
        });
      }
    },
    onError: (error) => toastError("Couldn't turn alert emails back on", error),
  });
  const busy = setEmail.isPending || turnOffAll.isPending || restore.isPending;

  return (
    <Box bg="#F4F5F6" minH="calc(100vh - 40px)" py="40px">
      <Container maxW="1240px">
        <Flex direction="column" gap="24px">
          <Button
            variant="plain"
            alignSelf="flex-start"
            h="auto"
            p={0}
            gap="4px"
            fontSize="13px"
            fontWeight="normal"
            color="neutral.700"
            onClick={() => router.back(withFlags("/dashboards"))}
          >
            <ArrowLeftIcon size={12} />
            Back
          </Button>

          {undoIds && (
            <Flex
              role="status"
              justify="space-between"
              align="center"
              gap="16px"
              bg="bg.success"
              borderWidth="1px"
              borderColor="border.success"
              rounded="md"
              px="16px"
              py="12px"
              fontSize="14px"
              color="fg.success"
            >
              <Text>
                All alert emails are off. You&apos;ll still see weekly alerts
                inside Horizon.
              </Text>
              <Button
                variant="plain"
                h="auto"
                p={0}
                fontSize="14px"
                textDecoration="underline"
                color="fg.success"
                disabled={restore.isPending}
                onClick={() => restore.mutate(undoIds)}
              >
                Undo
              </Button>
            </Flex>
          )}

          <Box>
            <Heading as="h1" size="2xl" fontWeight="normal">
              Alert subscriptions
            </Heading>
            <Text color="neutral.600" fontSize="14px" mt="4px">
              {fires
                ? "Choose which alert emails you get for each dashboard."
                : "Choose which dashboards notify you about new integrated alerts. Counts update weekly, after each data update."}
            </Text>
          </Box>

          <Flex
            bg="white"
            rounded="lg"
            px="20px"
            py="16px"
            justify="space-between"
            align="center"
            gap="16px"
          >
            <Box>
              <Flex align="center" gap="8px">
                <Text fontWeight="medium" fontSize="14px">
                  {fires ? "Alert emails" : "Weekly alert email"}
                </Text>
                <BetaTag />
              </Flex>
              <Text color="neutral.600" fontSize="12px" mt="4px">
                {fires
                  ? `Two emails${email ? ` to ${email}` : ""}, each only when there's something new: Integrated alerts once a week (Mondays) and Fires once a day.`
                  : `One email a week${email ? ` to ${email}` : ""}, only when your email-on dashboards have new alerts.`}
              </Text>
            </Box>
            <Button
              variant="outline"
              size="sm"
              flexShrink={0}
              disabled={!hasEmailOn(rows) || busy}
              onClick={() => turnOffAll.mutate()}
            >
              Turn off all alert emails
            </Button>
          </Flex>

          {isError ? (
            <Text color="fg.error">Could not load your dashboards.</Text>
          ) : !isLoading && rows.length === 0 ? (
            <Box bg="white" rounded="lg" p="24px">
              <Text color="fg.muted">
                You have no dashboards yet.{" "}
                <ChakraLink asChild textDecoration="underline">
                  <Link href={withFlags("/dashboards")}>Go to Dashboards</Link>
                </ChakraLink>{" "}
                to create one.
              </Text>
            </Box>
          ) : (
            <Box bg="white" rounded="lg" overflow="hidden">
              <Row header fires={fires}>
                <Text>Dashboard</Text>
                <Text>Area</Text>
                {fires ? (
                  <>
                    <ColumnHead title="Integrated alerts">
                      Weekly email · Mondays
                    </ColumnHead>
                    <ColumnHead title="Fires">Daily email</ColumnHead>
                  </>
                ) : (
                  <Flex align="center" gap="8px">
                    Email <BetaTag />
                  </Flex>
                )}
              </Row>
              {rows.map((row) => (
                <Row key={row.id} fires={fires}>
                  <Box minW={0}>
                    <ChakraLink
                      asChild
                      fontWeight="medium"
                      textDecoration="underline"
                      color="primary.600"
                    >
                      <Link href={withFlags(`/dashboards/${row.id}`)}>
                        {row.name}
                      </Link>
                    </ChakraLink>
                    {!fires && !row.eligible && (
                      <Text fontSize="12px" color="neutral.500">
                        {INELIGIBLE_REASON}
                      </Text>
                    )}
                  </Box>
                  <Text color="neutral.600">{row.area}</Text>
                  {fires && !row.eligible ? (
                    <NotAvailable reason={INELIGIBLE_REASON} />
                  ) : (
                    <EmailSwitch
                      label={`Email alerts for ${row.name}`}
                      checked={row.emailOn}
                      disabled={!row.eligible || busy}
                      onChange={(enabled) => {
                        // The banner says every email is off, which a switch
                        // just made untrue (or, turned off, made Undo stale).
                        setUndoIds(null);
                        setEmail.mutate({ id: row.id, enabled });
                      }}
                    />
                  )}
                  {fires &&
                    (row.firesEligible ? (
                      <EmailSwitch
                        label={`Fires email alerts for ${row.name}`}
                        checked={row.firesOn}
                        disabled={busy}
                        onChange={(enabled) => {
                          setUndoIds(null);
                          setEmail.mutate({
                            id: row.id,
                            enabled,
                            dataset: "viirs",
                          });
                        }}
                      />
                    ) : (
                      <NotAvailable reason={FIRES_INELIGIBLE_REASON} />
                    ))}
                </Row>
              ))}
            </Box>
          )}

          <Flex gap="8px" align="flex-start" color="neutral.600">
            <Box flexShrink={0} mt="1px">
              <InfoIcon size={16} />
            </Box>
            <Text fontSize="12px" lineHeight="17px">
              {fires
                ? "Integrated alerts emails are weekly and Fires emails are daily; you can't change these yet. Also following an area on myGFW? You may get two emails about the same alerts. Deleted dashboards stop sending emails."
                : "Also following an area on myGFW? You may get two emails about the same alerts. Deleted dashboards are removed from this list and stop sending emails."}
            </Text>
          </Flex>
        </Flex>
      </Container>
    </Box>
  );
}

function Row({
  header = false,
  fires = false,
  children,
}: {
  header?: boolean;
  /** One more switch column, for Fires. */
  fires?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Box
      display="grid"
      gridTemplateColumns={
        fires
          ? "minmax(0, 1fr) 190px 200px 200px"
          : "minmax(0, 3fr) minmax(0, 1.4fr) 150px"
      }
      alignItems="center"
      gap="16px"
      px="20px"
      py={header ? "12px" : "10px"}
      fontSize={header ? "12px" : "14px"}
      color={header ? "neutral.600" : undefined}
      borderTopWidth={header ? 0 : "1px"}
      borderColor="neutral.200"
    >
      {children}
    </Box>
  );
}

function ColumnHead({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Box>
      <Text fontWeight="medium">{title}</Text>
      <Text fontSize="11px" fontWeight="normal">
        {children}
      </Text>
    </Box>
  );
}

function EmailSwitch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Switch.Root
      size="sm"
      checked={checked}
      onCheckedChange={(e) => onChange(e.checked)}
      disabled={disabled}
      colorPalette="primary"
    >
      <Switch.HiddenInput aria-label={label} />
      <Switch.Control>
        <Switch.Thumb bg="white" />
      </Switch.Control>
    </Switch.Root>
  );
}

function NotAvailable({ reason }: { reason: string }) {
  return (
    <Box color="neutral.700">
      <Text fontSize="12px" fontWeight="medium">
        Not available
      </Text>
      <Text fontSize="10px" lineHeight="17px">
        {reason}
      </Text>
    </Box>
  );
}
