import {
  Box,
  Button,
  Flex,
  Link as ChakraLink,
  Popover,
  Switch,
  Text,
} from "@chakra-ui/react";
import {
  BellIcon,
  CaretDownIcon,
  CheckIcon,
  InfoIcon,
  LockIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import { toaster } from "@/src/shared/ui/toaster";
import { Tooltip } from "@/src/shared/ui/tooltip";
import { useTranslation } from "@/src/shared/lib/i18n";
import { Link } from "@/src/shared/lib/router";
import { httpDetail } from "../api/http";
import type { Dashboard } from "../api/schemas";
import { NRT_MONITORING, templateOffer } from "../lib/analysis-templates";
import { isEmailOn } from "../model/subscription-rows";
import BetaTag from "./BetaTag";
import {
  useAnalysisTemplates,
  useSetEmailSubscription,
} from "./dashboardQueries";
import {
  useApplyAnalysisTemplate,
  useAppliedAnalysisTemplates,
  usePendingAnalysisTemplates,
} from "./useApplyAnalysisTemplate";

// The design's tint for the button when hovered, open or on. The theme has
// no match: primary.25 is lighter and primary.50 darker.
const ALERTS_TINT = "#F0F4FF";

// Marks the template requests this menu sends, so it can tell its own add
// apart from the banner's and the cards'.
const MENU_SOURCE = "alerts-menu";

/**
 * The header's alerts button and its popover with the email switch for the
 * dashboard's integrated alerts, and a link to all subscriptions. While
 * alerts are off the button invites ("Get alerts"); once on, it reads
 * "Alerts" with the channel. Only the owner gets it (the header checks).
 *
 * Each row keeps its own eligibility: on a dashboard that can't have email
 * for its dataset yet, the row is locked (the switch off and disabled, the
 * reason under it) and offers the section that unlocks it (`SectionUnlock`).
 */
export default function DashboardAlertsMenu({
  dashboard,
}: {
  dashboard: Dashboard;
}) {
  const { t } = useTranslation();
  const areaName = dashboard.aois[0]?.name ?? dashboard.name;
  const emailOn = isEmailOn(dashboard);
  const emailLocked = !dashboard.eligible_for_subscription;
  const emailSwitch = useRef<HTMLInputElement>(null);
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
      { id: dashboard.id, enabled },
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
          <Link href="/subscriptions">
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
        open={tooltipOpen && !emailOn && !menuOpen}
        onOpenChange={(e) => setTooltipOpen(e.open && !emailOn && !menuOpen)}
      >
        <Popover.Trigger asChild>
          <Button
            variant="outline"
            h="24px"
            px="8px"
            gap="6px"
            rounded="sm"
            borderColor="primary.500"
            bg={emailOn ? ALERTS_TINT : "white"}
            fontSize="13px"
            fontWeight="medium"
            color="primary.500"
            _hover={{ bg: ALERTS_TINT }}
            _focusVisible={{ bg: ALERTS_TINT }}
            _expanded={{ bg: ALERTS_TINT }}
            aria-label={emailOn ? undefined : getAlertsLabel}
          >
            <BellIcon size={16} />
            {emailOn
              ? t("dashboards.alertsMenu.button")
              : t("dashboards.alertsMenu.get")}
            {emailOn && (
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
                checked={emailOn}
                disabled={emailLocked || setEmail.isPending}
                onChange={setEmailEnabled}
                lockedReason={
                  emailLocked
                    ? t("dashboards.alertsMenu.email.ineligible")
                    : undefined
                }
                inputRef={emailSwitch}
                action={
                  <SectionUnlock
                    dashboard={dashboard}
                    template={NRT_MONITORING}
                    locked={emailLocked}
                    unlockedFocus={emailSwitch}
                  />
                }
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
                <Link href="/subscriptions">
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
  lockedReason,
  inputRef,
  action,
  children,
}: {
  label: string;
  /** The switch's accessible name, e.g. "Email alerts". */
  switchLabel: string;
  beta?: boolean;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  /** Why the row is locked; shown under the description and describes the switch. */
  lockedReason?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Under the description: the row's way to unlock, or its outcome. */
  action?: ReactNode;
  children: ReactNode;
}) {
  const reasonId = useId();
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
        <Switch.HiddenInput
          ref={inputRef}
          aria-describedby={lockedReason ? reasonId : undefined}
        />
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
        {lockedReason && (
          <Flex
            id={reasonId}
            mt="6px"
            gap="6px"
            align="center"
            fontSize="12px"
            lineHeight="17px"
            fontWeight="medium"
            color="neutral.600"
          >
            <Box flexShrink={0}>
              <LockIcon size={14} />
            </Box>
            {lockedReason}
          </Flex>
        )}
        {action}
      </Flex>
    </Flex>
  );
}

/**
 * A locked row's way to unlock: the button that adds `template`, the alerts
 * banner's action, offered only when the banner would offer it
 * (`templateOffer`). It reads as adding while the request runs, and holds
 * while any template applies to the dashboard, from any surface. Once this
 * menu's add unlocks the row, the button gives way to a confirmation. The
 * page does not scroll to the new section: the menu stays open where it is.
 */
function SectionUnlock({
  dashboard,
  template,
  locked,
  unlockedFocus,
}: {
  dashboard: Dashboard;
  template: string;
  locked: boolean;
  /** Takes focus once this button's add unlocks the row, if focus has fallen to the page. */
  unlockedFocus: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation();
  // The template uses the dashboard's first area; without one it would fail.
  const canAdd = dashboard.aois.length > 0;
  const { data: templates } = useAnalysisTemplates(locked && canAdd);
  const apply = useApplyAnalysisTemplate(dashboard.id, {
    source: MENU_SOURCE,
    scrollToSection: false,
  });
  const pendingTemplates = usePendingAnalysisTemplates(dashboard.id);
  const added = useAppliedAnalysisTemplates(dashboard.id, MENU_SOURCE).includes(
    template
  );
  const offer = locked
    ? templateOffer(template, {
        canAdd,
        templateNames: templates?.map((entry) => entry.name),
        pendingTemplates,
      })
    : undefined;
  // The dashboard a click here added to, so only the header copy that sent
  // the add moves focus (the button that had it is gone once the row
  // unlocks), and never on another dashboard opened meanwhile.
  const focusOnUnlock = useRef<string | null>(null);

  useEffect(() => {
    if (locked || focusOnUnlock.current !== dashboard.id) return;
    focusOnUnlock.current = null;
    if (document.activeElement === document.body) {
      unlockedFocus.current?.focus({ preventScroll: true });
    }
  }, [locked, dashboard.id, unlockedFocus]);

  function add() {
    focusOnUnlock.current = dashboard.id;
    apply.mutate(template, {
      onError: () => {
        focusOnUnlock.current = null;
      },
    });
  }

  return (
    <>
      {offer && (
        <Button
          variant="outline"
          alignSelf="flex-start"
          mt="8px"
          h="24px"
          px="8px"
          gap="4px"
          rounded="sm"
          borderColor="primary.500"
          bg="white"
          fontSize="12px"
          fontWeight="medium"
          color="primary.500"
          _hover={{ bg: ALERTS_TINT }}
          _disabled={{
            opacity: 1,
            borderColor: "primary.200",
            bg: "primary.25",
            color: "primary.400",
          }}
          loading={offer === "building"}
          loadingText={t("dashboards.alertsStrip.adding")}
          disabled={offer !== "idle"}
          onClick={add}
        >
          <PlusIcon size={14} />
          {t("dashboards.alertsStrip.add")}
        </Button>
      )}
      {/* Present before its text arrives, so screen readers announce it. */}
      <Box role="status">
        {!locked && added && (
          <Flex
            mt="6px"
            gap="6px"
            align="center"
            fontSize="12px"
            lineHeight="17px"
            color="neutral.600"
          >
            <Box flexShrink={0} color="green.500">
              <CheckIcon size={14} weight="bold" />
            </Box>
            {t("dashboards.alertsMenu.email.added")}
          </Flex>
        )}
      </Box>
    </>
  );
}
