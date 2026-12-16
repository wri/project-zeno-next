import { Button, Dialog, Portal, Text } from "@chakra-ui/react";

import { useTranslation } from "@/src/shared/lib/i18n";

/**
 * Confirmation for deleting a section that holds modules. The backend can
 * delete the section alone, dropping its modules to the top of the dashboard,
 * or delete them with it; the owner picks. An empty section has nothing to
 * lose, so its X deletes without asking.
 */
export default function DeleteSectionDialog({
  open,
  onOpenChange,
  title,
  moduleCount,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  moduleCount: number;
  onConfirm: (deleteWidgets: boolean) => void;
}) {
  const { t } = useTranslation();
  const confirm = (deleteWidgets: boolean) => {
    onOpenChange(false);
    onConfirm(deleteWidgets);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(e) => onOpenChange(e.open)}
      size="md"
      role="alertdialog"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>
                {t("dashboards.section.deleteDialog.title")}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Text>
                {t("dashboards.section.deleteDialog.body", {
                  title,
                  count: moduleCount,
                })}
              </Text>
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.ActionTrigger asChild>
                <Button variant="outline" size="sm">
                  {t("dashboards.action.cancel")}
                </Button>
              </Dialog.ActionTrigger>
              <Button
                variant="outline"
                size="sm"
                onClick={() => confirm(false)}
              >
                {t("dashboards.section.deleteDialog.keep")}
              </Button>
              <Button
                colorPalette="red"
                size="sm"
                onClick={() => confirm(true)}
              >
                {t("dashboards.section.deleteDialog.deleteAll")}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
