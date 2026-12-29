import { Flex, Text, useDisclosure } from "@chakra-ui/react";
import {
  AxeIcon,
  BirdIcon,
  LogIcon,
  MapTrifoldIcon,
  SealCheckIcon,
  ShieldCheckIcon,
  ShovelIcon,
  TreePalmIcon,
  UsersThreeIcon,
  type Icon,
} from "@phosphor-icons/react";

import useMapStore from "@/app/store/mapStore";
import { BOUNDARY_LAYER_INFO } from "@/app/utils/boundaryLayerInfo";
import {
  CONCESSION_STYLES,
  type LayerId,
  selectLayerOptions,
} from "@/src/entities/map";
import {
  ENTITY_KINDS,
  EntityCard,
  KIND_INFO_LABEL,
} from "@/src/shared/ui/entity-card";

import { DatasetInfoModal } from "@/src/entities/dataset";
import { PanelList } from "@/src/shared/ui/panel-list/PanelList";

// Phosphor has no pickaxe or palm-oil icon: mining is a shovel, and RSPO
// oil palm is a seal for its certification.
const BOUNDARY_ICONS: Record<LayerId, Icon> = {
  GADM: MapTrifoldIcon,
  KBA: BirdIcon,
  WDPA: ShieldCheckIcon,
  LandMark: UsersThreeIcon,
  LOGGING: AxeIcon,
  MINING: ShovelIcon,
  OIL_PALM: TreePalmIcon,
  RSPO_OIL_PALM: SealCheckIcon,
  WOOD_FIBER: LogIcon,
};

const boundaryOptions = selectLayerOptions.filter(
  ({ id }) => !CONCESSION_STYLES[id]
);
const commodityOptions = selectLayerOptions.filter(
  ({ id }) => CONCESSION_STYLES[id]
);

/**
 * "Boundaries" tab of the Areas panel: one card per boundary layer. Only one
 * boundary layer can be on the map at a time, so switching one on replaces
 * the previous. Showing a boundary layer only makes its features pickable —
 * it is not an area selection and adds nothing to the chat context. Each
 * card but Administrative Areas has an (i) that opens the layer's text.
 */
export function BoundariesList() {
  const selectAreaLayer = useMapStore((s) => s.selectAreaLayer);
  const renderCard = (option: (typeof selectLayerOptions)[number]) => (
    <BoundaryCard
      key={option.id}
      id={option.id}
      name={option.name}
      source={option.source}
      isActive={selectAreaLayer === option.id}
    />
  );

  return (
    <>
      <Text fontSize="xs" color="fg.muted" flexShrink={0}>
        Show a boundary layer on the map, then click an area to select it.
      </Text>
      <PanelList>
        {boundaryOptions.map(renderCard)}
        {/* Grouped as on the GNW concessions map. */}
        <Text
          fontSize="xs"
          fontFamily="mono"
          letterSpacing="wider"
          textTransform="uppercase"
          color="fg.muted"
          flexShrink={0}
          mt={2}
        >
          Commodities
        </Text>
        {commodityOptions.map(renderCard)}
      </PanelList>
    </>
  );
}

function BoundaryCard({
  id,
  name,
  source,
  isActive,
}: {
  id: LayerId;
  name: string;
  source: string;
  isActive: boolean;
}) {
  const setSelectAreaLayer = useMapStore((s) => s.setSelectAreaLayer);
  const { open, onOpen, onClose } = useDisclosure();
  const info = BOUNDARY_LAYER_INFO[id];

  return (
    <>
      {info && <DatasetInfoModal isOpen={open} onClose={onClose} {...info} />}
      <EntityCard
        kind="area"
        thumbnail={<BoundaryThumbnail id={id} />}
        title={name}
        meta={source}
        interaction={{
          mode: "toggle",
          checked: isActive,
          onChange: (checked) => setSelectAreaLayer(checked ? id : null),
          dataPanel: "areas-boundaries",
        }}
        onInfo={info ? onOpen : undefined}
        // The (i) opens the dataset info modal, so it reads as the Data
        // catalog's does.
        infoLabel={KIND_INFO_LABEL.dataset}
      />
    </>
  );
}

function BoundaryThumbnail({ id }: { id: LayerId }) {
  const IconComponent = BOUNDARY_ICONS[id];
  // A concession's icon takes its layer's accent, so the card matches the
  // colour of the layer on the map.
  const color = CONCESSION_STYLES[id]?.accent ?? ENTITY_KINDS.area.color;
  return (
    <Flex
      w="100%"
      h="100%"
      align="center"
      justify="center"
      bg={ENTITY_KINDS.area.tint}
      aria-hidden
    >
      <IconComponent size={28} color={color} weight="light" />
    </Flex>
  );
}
