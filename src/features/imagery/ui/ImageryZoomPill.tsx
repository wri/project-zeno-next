import type { ComponentProps } from "react";
import { Button, Flex, Text } from "@chakra-ui/react";
import { MagnifyingGlassPlusIcon } from "@phosphor-icons/react";
import { useTranslation } from "@/src/shared/lib/i18n";

/**
 * Tells the user to zoom in: nothing draws below the imagery's minimum zoom,
 * so without it the imagery looks like it never loaded. Shared by the explorer
 * and dashboard maps; the button shows only when `onZoomIn` is given.
 */
export function ImageryZoomPill({
  onZoomIn,
  ...props
}: { onZoomIn?: () => void } & ComponentProps<typeof Flex>) {
  const { t } = useTranslation();
  return (
    <Flex
      alignItems="center"
      gap={2}
      pl={3}
      pr={onZoomIn ? 1 : 3}
      py={1}
      bg="bg"
      rounded="full"
      boxShadow="md"
      role="status"
      {...props}
    >
      <MagnifyingGlassPlusIcon size={16} />
      <Text fontSize="sm">{t("imagery.zoomHint.message")}</Text>
      {onZoomIn && (
        <Button
          size="xs"
          rounded="full"
          colorPalette="primary"
          onClick={onZoomIn}
        >
          {t("imagery.zoomHint.zoomIn")}
        </Button>
      )}
    </Flex>
  );
}
