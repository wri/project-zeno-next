import { Button, Dialog, Portal, Text } from "@chakra-ui/react";

import { useTranslation } from "@/src/shared/lib/i18n";

/**
 * Confirmation for removing a whole analysis from a dashboard — the widget
 * DELETE, not a per-chart hide.
 *
 * Shared by every surface that can trigger that delete: the grid module's
 * header X, the Analyses pane card toggle, and the chat-side "On dashboard"
 * button. They used to disagree (the grid confirmed, the toggles removed
 * silently) even though all three discard the same thing.
 */
export default function RemoveAnalysisDialog({
  open,
  onOpenChange,
  customized,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Whether the widget carries hand-arranged config
   * (`hasWidgetCustomization`) — the copy names what the delete throws away,
   * since none of it is recoverable by re-adding the analysis.
   */
  customized: boolean;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(e) => onOpenChange(e.open)}
      size="sm"
      role="alertdialog"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>
                {t("dashboards.removeAnalysis.title")}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Text>
                {t(
                  customized
                    ? "dashboards.removeAnalysis.body.customized"
                    : "dashboards.removeAnalysis.body"
                )}
              </Text>
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.ActionTrigger asChild>
                <Button variant="outline" size="sm">
                  {t("dashboards.action.cancel")}
                </Button>
              </Dialog.ActionTrigger>
              <Button
                colorPalette="red"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  onConfirm();
                }}
              >
                {t("dashboards.action.remove")}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
