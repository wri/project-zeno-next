import type { ReactNode } from "react";
import { Button, ButtonProps } from "@chakra-ui/react";
import {
  CalendarBlankIcon,
  PolygonIcon,
  StackSimpleIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "@/src/shared/lib/i18n";

export const ChatContextOptions = {
  layer: { icon: <StackSimpleIcon /> },
  area: { icon: <PolygonIcon /> },
  date: { icon: <CalendarBlankIcon /> },
} as const;

export type ChatContextType = keyof typeof ChatContextOptions;

/**
 * Each context's name in the language on show: the composer's buttons, the
 * legend's Datasets button and the context menu's tabs.
 */
export function useChatContextLabels(): Record<ChatContextType, string> {
  const { t } = useTranslation();
  return {
    layer: t("chat.context.datasets"),
    area: t("chat.context.areas"),
    date: t("chat.context.date"),
  };
}

interface PanelToggleButtonProps extends ButtonProps {
  icon: ReactNode;
  label: string;
  /** The panel this button opens is open: primary border/text, aria-expanded. */
  active?: boolean;
}

/** Composer-style outline button that opens a side panel. */
export function PanelToggleButton({
  icon,
  label,
  active,
  ...props
}: PanelToggleButtonProps) {
  return (
    <Button
      size="xs"
      variant="outline"
      borderRadius="sm"
      borderColor={active ? "primary.solid" : "#E0E2E5"}
      color={active ? "primary.solid" : undefined}
      aria-expanded={active}
      borderWidth="1px"
      px="2"
      h="8"
      gap="1"
      fontSize="xs"
      fontWeight="normal"
      aria-label={label}
      {...props}
    >
      {icon}
      {label}
    </Button>
  );
}

interface ContextButtonProps extends ButtonProps {
  contextType?: ChatContextType;
  active?: boolean;
}

function ContextButton({ contextType = "area", ...props }: ContextButtonProps) {
  const label = useChatContextLabels()[contextType];
  return (
    <PanelToggleButton
      icon={ChatContextOptions[contextType].icon}
      label={label}
      {...props}
    />
  );
}
export default ContextButton;
