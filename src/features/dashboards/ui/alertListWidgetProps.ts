import type { Dashboard, DashboardWidget } from "../api/schemas";
import type DashboardWidgetCard from "./DashboardWidgetCard";

type ShellProps = React.ComponentProps<typeof DashboardWidgetCard>;

/** What the grid hands a live alert list card: the widget and the shell's controls. */
export type AlertListWidgetProps = {
  widget: DashboardWidget;
  print?: boolean;
  areaAoi?: Dashboard["aois"][number];
} & Pick<
  ShellProps,
  "isOwner" | "isDouble" | "onArmDrag" | "onToggleSize" | "onRemove"
> &
  Required<Pick<ShellProps, "onRename">>;
