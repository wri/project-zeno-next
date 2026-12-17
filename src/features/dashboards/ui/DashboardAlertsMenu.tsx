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
import {
  useFeatureFlag,
  VIIRS_FEATURE_FLAG,
} from "@/src/shared/lib/feature-flags";
import { useTranslation, type MessageKey } from "@/src/shared/lib/i18n";
import { Link } from "@/src/shared/lib/router";
import { httpDetail } from "../api/http";
import type { Dashboard, SubscriptionDataset } from "../api/schemas";
import {
  FIRES_NRT_MONITORING,
  NRT_MONITORING,
} from "../lib/analysis-templates";
import BetaTag from "./BetaTag";
import { useSetEmailSubscription } from "./dashboardQueries";
import {
  useApplyAnalysisTemplate,
  useAppliedAnalysisTemplates,
  useTemplateOffer,
} from "./useApplyAnalysisTemplate";

// The design's tint for the button when hovered, open or on. The theme has
// no match: primary.25 is lighter and primary.50 darker.
const ALERTS_TINT = "#F0F4FF";

// Marks the template requests this menu sends, so it can tell its own add
// apart from the banner's and the cards'.
const MENU_SOURCE = "alerts-menu";

// What each row knows about its dataset: the template whose section unlocks
// its emails, the unlock button's text, the note once the add worked, and the
// toast title that confirms an email (named per dataset only with the Fires
// row, see `confirmAlertsOn`).
const ROW_COPY = {
  integrated_alerts: {
    template: NRT_MONITORING,
    addKey: "dashboards.alertsStrip.add",
    addedKey: "dashboards.alertsMenu.email.added",
    onTitleKey: "dashboards.alertsMenu.integrated.on.title",
  },
  viirs: {
    template: FIRES_NRT_MONITORING,
    addKey: "dashboards.alertsMenu.fires.add",
    addedKey: "dashboards.alertsMenu.fires.added",
    onTitleKey: "dashboards.alertsMenu.fires.on.title",
  },
} satisfies Record<
  SubscriptionDataset,
  {
    template: string;
    addKey: MessageKey;
    addedKey: MessageKey;
    onTitleKey: MessageKey;
  }
>;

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
  // Fires is a second row, with its own switch and eligibility, behind its flag.
  const withFires = useFeatureFlag(VIIRS_FEATURE_FLAG);
  const integratedOn = !!dashboard.subscriptions?.emailEnabled;
  const firesOn = withFires && !!dashboard.subscriptions?.firesEmailEnabled;
  const emailOn = integratedOn || firesOn;
  const emailLocked = !dashboard.eligible_for_subscription;
  const firesLocked = !dashboard.eligible_for_viirs_subscription;
  const emailSwitch = useRef<HTMLInputElement>(null);
  const firesSwitch = useRef<HTMLInputElement>(null);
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

  function setEmailEnabled(
    enabled: boolean,
    dataset: SubscriptionDataset = "integrated_alerts"
  ) {
    setEmail.mutate(
      { id: dashboard.id, enabled, dataset },
      // Only off to on is confirmed: Undo and the switch turn it off quietly.
      { onSuccess: enabled ? () => confirmAlertsOn(dataset) : undefined }
    );
  }

  function confirmAlertsOn(dataset: SubscriptionDataset) {
    const titleKey = withFires
      ? ROW_COPY[dataset].onTitleKey
      : "dashboards.alertsMenu.on.title";
    toaster.create({
      type: "success",
      title: t(titleKey, { area: areaName }),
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
        onClick: () => setEmailEnabled(false, dataset),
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
                  {withFires
                    ? t(
                        integratedOn && firesOn
                          ? "dashboards.alertsMenu.both"
                          : integratedOn
                            ? "dashboards.alertsMenu.integrated.short"
                            : "dashboards.alertsMenu.fires"
                      )
                    : t("dashboards.alertsMenu.email")}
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
                label={t(
                  withFires
                    ? "dashboards.alertsMenu.integrated"
                    : "dashboards.alertsMenu.email"
                )}
                switchLabel={t(
                  withFires
                    ? "dashboards.alertsMenu.integrated"
                    : "dashboards.alertsMenu.email.switch"
                )}
                beta
                checked={integratedOn}
                disabled={setEmail.isPending}
                onChange={(enabled) => setEmailEnabled(enabled)}
                frequency={
                  withFires ? t("dashboards.alertsMenu.weekly") : undefined
                }
                lockedReason={
                  emailLocked
                    ? t("dashboards.alertsMenu.email.ineligible")
                    : undefined
                }
                inputRef={emailSwitch}
                action={
                  <SectionUnlock
                    dashboard={dashboard}
                    dataset="integrated_alerts"
                    locked={emailLocked}
                    unlockedFocus={emailSwitch}
                  />
                }
              >
                {t("dashboards.alertsMenu.email.description")}
              </AlertRow>
              {withFires && (
                <AlertRow
                  label={t("dashboards.alertsMenu.fires")}
                  switchLabel={t("dashboards.alertsMenu.fires")}
                  beta
                  checked={firesOn}
                  disabled={setEmail.isPending}
                  onChange={(enabled) => setEmailEnabled(enabled, "viirs")}
                  frequency={t("dashboards.alertsMenu.daily")}
                  lockedReason={
                    firesLocked
                      ? t("dashboards.alertsMenu.fires.ineligible")
                      : undefined
                  }
                  inputRef={firesSwitch}
                  action={
                    <SectionUnlock
                      dashboard={dashboard}
                      dataset="viirs"
                      locked={firesLocked}
                      unlockedFocus={firesSwitch}
                    />
                  }
                >
                  {t("dashboards.alertsMenu.fires.description")}
                </AlertRow>
              )}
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
  frequency,
  children,
}: {
  label: string;
  /** The switch's accessible name, e.g. "Email alerts". */
  switchLabel: string;
  beta?: boolean;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  /** Why the row is locked; shown under the description and describes the switch. A reason disables the switch. */
  lockedReason?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Under the description: the row's way to unlock, or its outcome. */
  action?: ReactNode;
  /** How often the email comes, e.g. "Sent weekly". */
  frequency?: string;
  children: ReactNode;
}) {
  const reasonId = useId();
  return (
    <Flex gap="12px" align="flex-start">
      <Switch.Root
        size="sm"
        checked={checked}
        onCheckedChange={(e) => onChange(e.checked)}
        disabled={disabled || lockedReason !== undefined}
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
        {frequency && (
          <Text
            fontSize="13px"
            fontWeight="medium"
            color="neutral.600"
            pt="4px"
          >
            {frequency}
          </Text>
        )}
        {lockedReason && (
          <RowNote
            id={reasonId}
            fontWeight="medium"
            icon={<LockIcon size={14} />}
          >
            {lockedReason}
          </RowNote>
        )}
        {action}
      </Flex>
    </Flex>
  );
}

/** A caption line under a row's description: an icon and a short text. */
function RowNote({
  icon,
  iconColor,
  id,
  fontWeight,
  children,
}: {
  icon: ReactNode;
  iconColor?: string;
  id?: string;
  fontWeight?: "medium";
  children: ReactNode;
}) {
  return (
    <Flex
      id={id}
      mt="6px"
      gap="6px"
      align="center"
      fontSize="12px"
      lineHeight="17px"
      fontWeight={fontWeight}
      color="neutral.600"
    >
      <Box flexShrink={0} color={iconColor}>
        {icon}
      </Box>
      {children}
    </Flex>
  );
}

/**
 * A locked row's way to unlock: the button that adds the row's template
 * (`ROW_COPY`), the section that makes the dashboard eligible for the row's
 * emails. Offered only where a single add button offers that template
 * (`useTemplateOffer`). The note shows only after this menu's own add of that
 * template. The page does not scroll to the new section: the menu stays open
 * where it is.
 */
function SectionUnlock({
  dashboard,
  dataset,
  locked,
  unlockedFocus,
}: {
  dashboard: Dashboard;
  /** The row's dataset: its template and copy come from `ROW_COPY`. */
  dataset: SubscriptionDataset;
  locked: boolean;
  /** Takes focus once this button's add unlocks the row, if focus has fallen to the page. */
  unlockedFocus: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation();
  const { template, addKey, addedKey } = ROW_COPY[dataset];
  const offer = useTemplateOffer(dashboard, template, locked);
  const apply = useApplyAnalysisTemplate(dashboard.id, {
    source: MENU_SOURCE,
    scrollToSection: false,
  });
  const added = useAppliedAnalysisTemplates(dashboard.id, MENU_SOURCE).includes(
    template
  );

  // The mutation belongs to the header copy that clicked (and resets when the
  // dashboard changes), so only that copy moves focus, once the button that
  // had it is gone.
  useEffect(() => {
    if (
      !locked &&
      apply.isSuccess &&
      document.activeElement === document.body
    ) {
      unlockedFocus.current?.focus({ preventScroll: true });
    }
  }, [locked, apply.isSuccess, unlockedFocus]);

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
          onClick={() => apply.mutate(template)}
        >
          <PlusIcon size={14} />
          {t(addKey)}
        </Button>
      )}
      {/* Present before its text arrives, so screen readers announce it. */}
      <Box role="status">
        {!locked && added && (
          <RowNote
            iconColor="green.500"
            icon={<CheckIcon size={14} weight="bold" />}
          >
            {t(addedKey)}
          </RowNote>
        )}
      </Box>
    </>
  );
}
