/** Stable key for a widget's view state; ids are set by `chartsToWidgets`. */
export function widgetViewKey(widget: { id?: string; title: string }): string {
  return widget.id ?? widget.title;
}
