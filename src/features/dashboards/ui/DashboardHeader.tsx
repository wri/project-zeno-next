import { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Flex,
  Heading,
  IconButton,
  Input,
  Text,
} from "@chakra-ui/react";
import {
  FilePdfIcon,
  PencilSimpleIcon,
  ShareIcon,
} from "@phosphor-icons/react";

import { toaster } from "@/src/shared/ui/toaster";
import {
  useFeatureFlag,
  VIIRS_FEATURE_FLAG,
} from "@/src/shared/lib/feature-flags";
import { useTranslation } from "@/src/shared/lib/i18n";
import type { Dashboard } from "../api/schemas";
import { wasJustCreated } from "../lib/dates";
import DashboardAlertsMenu from "./DashboardAlertsMenu";
import { useRenameDashboard } from "./dashboardQueries";

/** The 30px dashboard title, shared with the report page's document header. */
export const DASHBOARD_TITLE_PROPS = {
  fontSize: "30px",
  lineHeight: "36px",
  fontWeight: "normal",
  color: "#131619",
  // The theme's globalCss gives every h2 a 16px margin-bottom, which would
  // stretch the title row in the condensed variant.
  mb: "0",
} as const;

/** The 24px outline action button, shared with the report page's action bar. */
export const DASHBOARD_ACTION_PROPS = {
  variant: "outline",
  h: "24px",
  px: "8px",
  gap: "4px",
  borderColor: "rgba(19,22,25,0.2)",
  rounded: "sm",
  fontSize: "12px",
  fontWeight: "medium",
  color: "rgba(19,22,25,0.7)",
} as const;

/**
 * Dashboard page header per the Figma "Dashboard default" frame: editable
 * 30px title with a pencil affordance (owner only, revealed on hover or
 * focus), and Export / Share actions top-right. Export opens the printable
 * report (`/dashboards/[id]/report`); Share is a false door — measure
 * interest before building the real flow.
 */
export default function DashboardHeader({
  dashboard,
  isOwner,
  condensed = false,
}: {
  dashboard: Dashboard;
  isOwner: boolean;
  /** Pinned-bar variant: the title truncates with an ellipsis instead of wrapping. */
  condensed?: boolean;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const renameDashboard = useRenameDashboard(dashboard.id);
  const editing = draft !== null;
  // A subscription is the owner's own consent, so superusers, who also
  // receive `subscriptions`, don't get the menu. The owner gets it on every
  // dashboard: on one that can't have email yet, it says why and offers the
  // section that unlocks it.
  const showAlerts = isOwner && !!dashboard.subscriptions;
  // The pinned copy of the header is mounted too; only this one tells.
  useEmailTurnedOffNotice(dashboard, isOwner && !condensed);

  const commit = () => {
    const name = draft?.trim();
    setDraft(null);
    if (!name || name === dashboard.name) return;
    renameDashboard.mutate(name, {
      onError: () =>
        toaster.create({
          title: t("dashboards.rename.failed.title"),
          description: t("dashboards.rename.failed.description"),
          type: "error",
          duration: 4000,
        }),
    });
  };

  const falseDoor = (description: string) => () =>
    toaster.create({
      title: t("dashboards.header.comingSoon"),
      description,
      type: "info",
      duration: 3000,
    });

  // A new tab, so the dashboard stays where the user left it.
  const openReport = () =>
    window.open(`/dashboards/${dashboard.id}/report`, "_blank", "noopener");

  return (
    <Flex justify="space-between" align="flex-start" gap={6}>
      <Box minW={0} flex="1">
        <Flex
          align="center"
          gap="12px"
          minW={0}
          // The pencil shows on hover or keyboard focus; on touch (no hover)
          // it stays visible.
          _hover={{ "& [data-rename]": { opacity: 1 } }}
          _focusWithin={{ "& [data-rename]": { opacity: 1 } }}
        >
          {editing ? (
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit();
                if (e.key === "Escape") setDraft(null);
              }}
              autoFocus
              aria-label={t("dashboards.header.name")}
              variant="flushed"
              fontSize="30px"
              lineHeight="36px"
              h="40px"
              maxW="2xl"
            />
          ) : (
            <Heading
              // The pinned bar duplicates the page title — keep one h1 per page.
              as={condensed ? "h2" : "h1"}
              {...DASHBOARD_TITLE_PROPS}
              {...(condensed
                ? { truncate: true, minW: 0 }
                : { wordBreak: "break-word" as const })}
            >
              {dashboard.name}
            </Heading>
          )}
          {isOwner && !editing && (
            <IconButton
              data-rename
              aria-label={t("dashboards.rename.title")}
              title={t("dashboards.rename.title")}
              size="xs"
              variant="ghost"
              color="fg.muted"
              opacity={0}
              // Hover is the reveal, so a device that has no hover keeps the
              // pencil visible. A viewport breakpoint is the wrong test: a
              // touch-only tablet is wide and would get an invisible control.
              css={{ "@media (hover: none)": { opacity: 1 } }}
              transition="opacity 0.12s"
              onClick={() => setDraft(dashboard.name)}
            >
              <PencilSimpleIcon size={20} />
            </IconButton>
          )}
        </Flex>
        {wasJustCreated(dashboard.created_at) && (
          <Box
            mt="8px"
            display="inline-flex"
            bg="#F0F4B4"
            px="4px"
            rounded="sm"
          >
            <Text
              fontFamily="mono"
              fontSize="10px"
              lineHeight="16px"
              color="#5B5F3A"
            >
              {t("dashboards.header.justCreated")}
            </Text>
          </Box>
        )}
      </Box>

      <Flex gap="12px" align="center" flexShrink={0}>
        {showAlerts && <DashboardAlertsMenu dashboard={dashboard} />}
        <Button {...DASHBOARD_ACTION_PROPS} onClick={openReport}>
          <FilePdfIcon size={16} />
          {t("dashboards.header.export")}
        </Button>
        <Button
          {...DASHBOARD_ACTION_PROPS}
          onClick={falseDoor(t("dashboards.header.share.unavailable"))}
        >
          <ShareIcon size={16} />
          {t("dashboards.header.share")}
        </Button>
      </Flex>
    </Flex>
  );
}

/**
 * Tells the owner which alert emails stopped because the dashboard lost the
 * last chart or map for their dataset: the backend deletes the subscription
 * then, and the switch locks off with it. One toast, even when both go at once.
 */
function useEmailTurnedOffNotice(dashboard: Dashboard, enabled: boolean) {
  const { t } = useTranslation();
  const withFires = useFeatureFlag(VIIRS_FEATURE_FLAG);
  const emailOn = !!dashboard.subscriptions?.emailEnabled;
  const firesOn = withFires && !!dashboard.subscriptions?.firesEmailEnabled;
  const previous = useRef<{
    id: string;
    emailOn: boolean;
    firesOn: boolean;
  } | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = { id: dashboard.id, emailOn, firesOn };
    if (!enabled || before?.id !== dashboard.id) return;

    const lostEmail = before.emailOn && !dashboard.eligible_for_subscription;
    const lostFires =
      before.firesOn && !dashboard.eligible_for_viirs_subscription;
    if (!lostEmail && !lostFires) return;

    // Without the Fires flag there is only one kind of email to name.
    let title = t("dashboards.header.emailOff.title");
    let description = t("dashboards.header.emailOff.description");
    if (lostEmail && lostFires) {
      description = t("dashboards.header.emailOff.both.description");
    } else if (lostFires) {
      title = t("dashboards.header.emailOff.fires.title");
      description = t("dashboards.header.emailOff.fires.description");
    } else if (withFires) {
      title = t("dashboards.header.emailOff.integrated.title");
      description = t("dashboards.header.emailOff.integrated.description");
    }
    toaster.create({ title, description, type: "info", duration: 6000 });
  }, [
    dashboard.id,
    dashboard.eligible_for_subscription,
    dashboard.eligible_for_viirs_subscription,
    emailOn,
    firesOn,
    withFires,
    enabled,
    t,
  ]);
}
