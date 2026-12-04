import {
  Box,
  Button,
  Flex,
  Link as ChakraLink,
  Popover,
  Switch,
  Text,
} from "@chakra-ui/react";
import { BellIcon, CaretDownIcon, InfoIcon } from "@phosphor-icons/react";
import { useId, useState, type ReactNode } from "react";

import { toaster } from "@/src/shared/ui/toaster";
import { Tooltip } from "@/src/shared/ui/tooltip";
import { useWithFlags } from "@/src/shared/lib/feature-flags";
import { useTranslation } from "@/src/shared/lib/i18n";
import { Link } from "@/src/shared/lib/router";
import { httpDetail } from "../api/http";
import BetaTag from "./BetaTag";
import { useSetEmailSubscription } from "./dashboardQueries";

// The design's tint for the button when hovered, open or on. The theme has
// no match: primary.25 is lighter and primary.50 darker.
const ALERTS_TINT = "#F0F4FF";

/**
 * The header's alerts button and its popover with the email switch for the
 * dashboard's integrated alerts, and a link to all subscriptions. While
 * alerts are off the button invites ("Get alerts"); once on, it reads
 * "Alerts" with the channel.
 */
export default function DashboardAlertsMenu({
  dashboardId,
  areaName,
  emailEnabled,
}: {
  dashboardId: string;
  areaName: string;
  emailEnabled: boolean;
}) {
  const { t } = useTranslation();
  const withFlags = useWithFlags();
  // One trigger for the popover and the tooltip.
  const triggerId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const setEmail = useSetEmailSubscription((error) =>
    toaster.create({
      title: t("dashboards.alertsMenu.failed"),
      description: httpDetail(error) ?? t("dashboards.tryAgain"),
      type: "error",
      duration: 4000,
    })
  );
  const getAlertsLabel = t("dashboards.alertsMenu.get.label", {
    area: areaName,
  });

  function setEmailEnabled(enabled: boolean) {
    setEmail.mutate(
      { id: dashboardId, enabled },
      // Only off to on is confirmed: Undo and the switch turn it off quietly.
      { onSuccess: enabled ? confirmAlertsOn : undefined }
    );
  }

  function confirmAlertsOn() {
    toaster.create({
      type: "success",
      title: t("dashboards.alertsMenu.on.title", { area: areaName }),
      description: (
        <ChakraLink asChild color="primary.600" textDecoration="underline">
          <Link href={withFlags("/subscriptions")}>
            {t("dashboards.alertsMenu.on.manage")}
          </Link>
        </ChakraLink>
      ),
      duration: 6000,
      action: {
        label: t("dashboards.alertsMenu.undo"),
        onClick: () => setEmailEnabled(false),
      },
    });
  }

  return (
    <Popover.Root
      ids={{ trigger: triggerId }}
      positioning={{ placement: "bottom-end" }}
      lazyMount
      onOpenChange={(e) => setMenuOpen(e.open)}
    >
      <Tooltip
        ids={{ trigger: triggerId }}
        content={getAlertsLabel}
        variant="dark"
        contentProps={{ color: "white", px: "10px", py: "6px", rounded: "6px" }}
        // Only the invitation names the area. Hidden over the open menu,
        // whose title names it. While held shut, the tooltip still reports a
        // keyboard-focus open but never a close, so that request is not stored.
        open={tooltipOpen && !emailEnabled && !menuOpen}
        onOpenChange={(e) =>
          setTooltipOpen(e.open && !emailEnabled && !menuOpen)
        }
      >
        <Popover.Trigger asChild>
          <Button
            variant="outline"
            h="24px"
            px="8px"
            gap="6px"
            rounded="sm"
            borderColor="primary.500"
            bg={emailEnabled ? ALERTS_TINT : "white"}
            fontSize="13px"
            fontWeight="medium"
            color="primary.500"
            _hover={{ bg: ALERTS_TINT }}
            _focusVisible={{ bg: ALERTS_TINT }}
            _expanded={{ bg: ALERTS_TINT }}
            aria-label={emailEnabled ? undefined : getAlertsLabel}
          >
            <BellIcon size={16} />
            {emailEnabled
              ? t("dashboards.alertsMenu.button")
              : t("dashboards.alertsMenu.get")}
            {emailEnabled && (
              <Box as="span" bg="white" rounded="lg" px="6px">
                <Text
                  as="span"
                  fontSize="11px"
                  fontWeight="normal"
                  color="neutral.600"
                >
                  {t("dashboards.alertsMenu.email")}
                </Text>
              </Box>
            )}
            <CaretDownIcon size={12} />
          </Button>
        </Popover.Trigger>
      </Tooltip>
      <Popover.Positioner>
        <Popover.Content
          width="360px"
          rounded="lg"
          borderWidth="1px"
          borderColor="neutral.300"
          boxShadow="0px 8px 24px 0px rgba(18,23,26,0.12)"
        >
          <Popover.Body p="16px">
            <Flex direction="column" gap="14px">
              <Text fontSize="14px" fontWeight="semibold" color="neutral.900">
                {t("dashboards.alertsMenu.title", { area: areaName })}
              </Text>
              <AlertRow
                label={t("dashboards.alertsMenu.email")}
                switchLabel={t("dashboards.alertsMenu.email.switch")}
                beta
                checked={emailEnabled}
                disabled={setEmail.isPending}
                onChange={setEmailEnabled}
              >
                {t("dashboards.alertsMenu.email.description")}
              </AlertRow>
              <Box h="1px" bg="neutral.300" />
              <Flex gap="8px" align="flex-start" color="neutral.500">
                <Box flexShrink={0}>
                  <InfoIcon size={16} />
                </Box>
                <Text fontSize="12px" lineHeight="17px">
                  {t("dashboards.alertsMenu.myGfw")}
                </Text>
              </Flex>
              <ChakraLink
                asChild
                fontSize="12px"
                textDecoration="underline"
                color="primary.600"
              >
                <Link href={withFlags("/subscriptions")}>
                  {t("dashboards.alertsMenu.manage")}
                </Link>
              </ChakraLink>
            </Flex>
          </Popover.Body>
        </Popover.Content>
      </Popover.Positioner>
    </Popover.Root>
  );
}

function AlertRow({
  label,
  switchLabel,
  beta = false,
  checked,
  disabled,
  onChange,
  children,
}: {
  label: string;
  /** The switch's accessible name, e.g. "Email alerts". */
  switchLabel: string;
  beta?: boolean;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Flex gap="12px" align="flex-start">
      <Switch.Root
        size="sm"
        checked={checked}
        onCheckedChange={(e) => onChange(e.checked)}
        disabled={disabled}
        colorPalette="primary"
        aria-label={switchLabel}
      >
        <Switch.HiddenInput />
        <Switch.Control>
          <Switch.Thumb bg="white" />
        </Switch.Control>
      </Switch.Root>
      <Flex direction="column" gap="2px" flex="1" minW={0}>
        <Flex align="center" gap="6px">
          <Text fontSize="14px" fontWeight="medium" color="neutral.900">
            {label}
          </Text>
          {beta && <BetaTag />}
        </Flex>
        <Text fontSize="12px" lineHeight="17px" color="neutral.500">
          {children}
        </Text>
      </Flex>
    </Flex>
  );
}
