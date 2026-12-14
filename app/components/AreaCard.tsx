import { Image } from "@chakra-ui/react";
import { CrosshairIcon, PolygonIcon } from "@phosphor-icons/react";
import { AOISelection } from "@/src/entities/aoi";
import { Tooltip } from "@/src/shared/ui/tooltip";
import { InfoCard } from "@/src/shared/ui/InfoCard";
import useMapStore from "@/app/store/mapStore";
import {
  aoiFeatureRef,
  findRegistryEntry,
} from "@/app/store/layerManagerSlice";
import { unionAoiBboxes } from "@/src/shared/lib/bbox/bbox-utils";
import { buildStaticMapUrl } from "@/app/utils/areaStaticMapUrl";
import { ENTITY_KINDS } from "@/src/shared/ui/entity-card";
import { useState } from "react";

function getAreaTypeLabel(aoiSelection: AOISelection): string {
  const aoi = aoiSelection.aois[0];
  if (!aoi) return "";
  if (aoi.subtype === "custom-area") return "Custom Polygon";
  switch (aoi.source) {
    case "gadm":
      return "Administrative Areas";
    case "kba":
      return "Key Biodiversity Areas";
    case "wdpa":
      return "Protected Areas";
    case "landmark":
      return "Indigenous Territories";
    case "oil_palm":
      return "Oil Palm Concessions";
    case "rspo_oil_palm":
      return "RSPO Oil Palm Concessions";
    case "logging":
      return "Logging Concessions";
    case "mining":
      return "Mining Concessions";
    case "wood_fiber":
      return "Wood Fiber Concessions";
    default:
      return aoi.source
        ? aoi.source.charAt(0).toUpperCase() + aoi.source.slice(1)
        : "";
  }
}

export interface AreaCardProps {
  aoiSelection: AOISelection;
}

export function AreaCard({ aoiSelection }: AreaCardProps) {
  const { flyToBounds, flyToGeoJsonWithRetry, geoJsonRegistry } = useMapStore();
  const [imgError, setImgError] = useState(false);

  const registryEntry = aoiSelection.aois
    .map((aoi) => findRegistryEntry(geoJsonRegistry, aoiFeatureRef(aoi)))
    .find(Boolean);
  const geometry =
    registryEntry?.data ?? aoiSelection.aois[0]?.geometry ?? null;

  const staticMapUrl = buildStaticMapUrl(aoiSelection, geometry);
  const showMap = staticMapUrl && !imgError;

  const handleLocate = () => {
    const unionBbox = unionAoiBboxes(aoiSelection.aois);
    if (unionBbox) {
      let east = unionBbox[2];
      if (east > 180) east -= 360;
      flyToBounds([
        [unionBbox[0], unionBbox[1]],
        [east, unionBbox[3]],
      ]);
      return;
    }
    const fallbackGeom = aoiSelection.aois[0]?.geometry;
    if (fallbackGeom) {
      flyToGeoJsonWithRetry(fallbackGeom);
    }
  };

  const areaTypeLabel = getAreaTypeLabel(aoiSelection);

  const thumbnail = showMap ? (
    <Image
      src={staticMapUrl!}
      alt={aoiSelection.name}
      width="80px"
      height="80px"
      objectFit="cover"
      onError={() => setImgError(true)}
    />
  ) : (
    <PolygonIcon size={32} color="#656E7B" />
  );

  const locateAction = (
    <Tooltip
      content="Center on map"
      positioning={{ placement: "top" }}
      showArrow
      variant="dark"
    >
      <button
        type="button"
        aria-label="Center on map"
        onClick={handleLocate}
        style={{
          display: "inline-flex",
          alignItems: "center",
          cursor: "pointer",
          flexShrink: 0,
          background: "transparent",
          border: "none",
          padding: 0,
        }}
      >
        <CrosshairIcon size={16} color="#656E7B" />
      </button>
    </Tooltip>
  );

  return (
    <InfoCard
      thumbnail={thumbnail}
      thumbnailBg="gray.100"
      typeLabel={ENTITY_KINDS.area.label}
      typeLabelColor="#2D6BE4"
      title={aoiSelection.name}
      description={areaTypeLabel || undefined}
      titleActions={locateAction}
    />
  );
}
