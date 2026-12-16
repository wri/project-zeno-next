import { useRef, useState } from "react";
import {
  Button,
  Dialog,
  IconButton,
  Input,
  Menu,
  Portal,
} from "@chakra-ui/react";
import {
  DotsThreeVerticalIcon,
  PencilSimpleIcon,
  TrashIcon,
} from "@phosphor-icons/react";

import { toaster } from "@/src/shared/ui/toaster";
import { Trans, useTranslation } from "@/src/shared/lib/i18n";
import type { Dashboard } from "../api/schemas";
import { useDeleteDashboard, useRenameDashboard } from "./dashboardQueries";

export default function DashboardActionsMenu({
  dashboard,
}: {
  dashboard: Dashboard;
}) {
  const { t } = useTranslation();
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const renameDashboard = useRenameDashboard(dashboard.id);
  const deleteDashboard = useDeleteDashboard();

  const onRename = (name: string) => {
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

  const onDelete = () => {
    deleteDashboard.mutate(dashboard.id, {
      onError: () =>
        toaster.create({
          title: t("dashboards.delete.failed.title"),
          description: t("dashboards.delete.failed.description"),
          type: "error",
          duration: 4000,
        }),
    });
  };

  return (
    <>
      <Menu.Root positioning={{ strategy: "fixed", hideWhenDetached: true }}>
        <Menu.Trigger asChild>
          <IconButton
            aria-label={t("dashboards.card.actions", { name: dashboard.name })}
            variant="ghost"
            size="xs"
            rounded="sm"
            color="fg.muted"
            bg="whiteAlpha.500"
            _hover={{ bg: "blackAlpha.50" }}
          >
            <DotsThreeVerticalIcon size={16} weight="bold" />
          </IconButton>
        </Menu.Trigger>
        <Menu.Positioner>
          <Menu.Content>
            <Menu.Item
              value="rename dashboard"
              color="fg.muted"
              onSelect={() => setRenameOpen(true)}
            >
              <PencilSimpleIcon />
              {t("dashboards.action.rename")}
            </Menu.Item>
            <Menu.Item
              value="delete dashboard"
              color="fg.error"
              _hover={{ bg: "bg.error", color: "fg.error" }}
              onSelect={() => setDeleteOpen(true)}
            >
              <TrashIcon />
              {t("dashboards.action.delete")}
            </Menu.Item>
          </Menu.Content>
        </Menu.Positioner>
      </Menu.Root>
      {renameOpen && (
        <DashboardRenameDialog
          name={dashboard.name}
          isOpen={renameOpen}
          onOpenChange={setRenameOpen}
          onRename={onRename}
        />
      )}
      {deleteOpen && (
        <DashboardDeleteDialog
          dashboardName={dashboard.name}
          isOpen={deleteOpen}
          onOpenChange={setDeleteOpen}
          onConfirm={onDelete}
        />
      )}
    </>
  );
}

function DashboardRenameDialog({
  name,
  isOpen,
  onOpenChange,
  onRename,
}: {
  name: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onRename: (newName: string) => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(name);
  // Re-seed the draft from the current name each time the dialog opens
  // (render-time derived state, not an effect, to avoid a cascading render).
  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (isOpen) setDraft(name);
  }

  return (
    <Dialog.Root
      initialFocusEl={() => ref.current}
      open={isOpen}
      onOpenChange={({ open }) => onOpenChange(open)}
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content
            as="form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              onRename(draft.trim());
              onOpenChange(false);
            }}
          >
            <Dialog.Header>
              <Dialog.Title>{t("dashboards.rename.title")}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body pb="4">
              <Input
                ref={ref}
                aria-label={t("dashboards.header.name")}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.ActionTrigger asChild>
                <Button variant="outline">
                  {t("dashboards.action.cancel")}
                </Button>
              </Dialog.ActionTrigger>
              <Button
                colorPalette="blue"
                disabled={!draft.trim()}
                type="submit"
              >
                {t("dashboards.action.save")}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

function DashboardDeleteDialog({
  dashboardName,
  isOpen,
  onOpenChange,
  onConfirm,
}: {
  dashboardName: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog.Root
      role="alertdialog"
      open={isOpen}
      onOpenChange={({ open }) => onOpenChange(open)}
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>{t("dashboards.delete.title")}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <p>
                <Trans
                  i18nKey="dashboards.delete.body"
                  values={{ name: dashboardName }}
                  components={{ strong: <strong /> }}
                />
              </p>
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.ActionTrigger asChild>
                <Button variant="outline">
                  {t("dashboards.action.cancel")}
                </Button>
              </Dialog.ActionTrigger>
              <Dialog.ActionTrigger asChild>
                <Button
                  colorPalette="red"
                  onClick={() => {
                    onOpenChange(false);
                    onConfirm();
                  }}
                >
                  {t("dashboards.action.delete")}
                </Button>
              </Dialog.ActionTrigger>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
