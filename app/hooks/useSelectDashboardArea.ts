import { useEffect } from "react";

import { useCurrentDashboardAoi } from "@/src/features/dashboards";
import { addPlaceToMap } from "@/app/utils/addPlaceToMap";

/**
 * Makes the open dashboard's area the selected area, as if picked on the map:
 * it replaces the previous one, shows in the chat's context chip and is what
 * the agent analyses.
 */
export function useSelectDashboardArea(): void {
  const aoi = useCurrentDashboardAoi();

  useEffect(() => {
    if (!aoi) return;
    addPlaceToMap(aoi).catch((error) =>
      console.error("Could not select the dashboard's area:", error)
    );
  }, [aoi]);
}
