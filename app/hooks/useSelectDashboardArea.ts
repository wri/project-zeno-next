import { useEffect } from "react";

import { useCurrentDashboardArea } from "@/src/features/dashboards";
import { addPlaceToMap } from "@/app/utils/addPlaceToMap";

/**
 * Makes the open dashboard's area the selected area, as if picked on the map:
 * it replaces the previous one, shows in the chat's context chip and is what
 * the agent analyses.
 */
export function useSelectDashboardArea(): void {
  const area = useCurrentDashboardArea();
  const source = area?.aoiSource;
  const srcId = area?.aoiId;
  const subtype = area?.subtype;
  const name = area?.name;

  useEffect(() => {
    if (!source || !srcId || !subtype || !name) return;
    addPlaceToMap({ source, src_id: srcId, subtype, name }).catch((error) =>
      console.error("Could not select the dashboard's area:", error)
    );
  }, [source, srcId, subtype, name]);
}
