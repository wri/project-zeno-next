import type { ReactNode } from "react";
import { Button, Flex, Popover, Text } from "@chakra-ui/react";
import { useTranslation } from "@/src/shared/lib/i18n";

/** Mono label above a control, as on the legend chips. */
export const FIELD_LABEL_PROPS = {
  fontFamily: "mono",
  fontSize: "10px",
  color: "#737C94",
  mb: "6px",
  textTransform: "uppercase" as const,
};

/** The pressed look of an option button in the Edit popovers. */
export const PRESSED_OPTION_PROPS = {
  bg: "primary.50",
  color: "primary.700",
  borderColor: "primary.300",
};

/**
 * The frame of the legend's imagery Edit popovers. "Show imagery" adds a new
 * capture and the current one stays (the note says so); Cancel changes
 * nothing.
 */
export function EditCapturePopover(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The aria-label of the popover's content. */
  label: string;
  /** The Edit button, passed to Popover.Trigger asChild. */
  trigger: ReactNode;
  /** The controls, above the note and the buttons. */
  children: ReactNode;
  onApply: () => void;
  applyDisabled: boolean;
  applyLoading?: boolean;
}) {
  const {
    open,
    onOpenChange,
    label,
    trigger,
    children,
    onApply,
    applyDisabled,
    applyLoading,
  } = props;
  const { t } = useTranslation();
  return (
    <Popover.Root
      open={open}
      onOpenChange={(e) => onOpenChange(e.open)}
      positioning={{
        placement: "top",
        strategy: "fixed",
        hideWhenDetached: true,
      }}
      size="xs"
      lazyMount
      unmountOnExit
    >
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Positioner>
        <Popover.Content w="290px" aria-label={label}>
          <Popover.Arrow>
            <Popover.ArrowTip />
          </Popover.Arrow>
          <Popover.Body display="flex" flexDir="column" gap={3} p={3}>
            {children}
            <Text fontSize="xs" color="fg.muted">
              {t("legend.imagery.edit.note")}
            </Text>
            <Flex justifyContent="flex-end" gap={2}>
              <Button
                size="xs"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {t("legend.imagery.edit.cancel")}
              </Button>
              <Button
                size="xs"
                colorPalette="primary"
                loading={applyLoading}
                disabled={applyDisabled}
                onClick={onApply}
              >
                {t("legend.imagery.edit.apply")}
              </Button>
            </Flex>
          </Popover.Body>
        </Popover.Content>
      </Popover.Positioner>
    </Popover.Root>
  );
}
