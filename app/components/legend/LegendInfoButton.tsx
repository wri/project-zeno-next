import { IconButton, useDisclosure } from "@chakra-ui/react";
import type { IconButtonProps } from "@chakra-ui/react";
import { InfoIcon } from "@phosphor-icons/react";

import { DatasetInfoModal } from "@/app/components/DatasetInfoModal";
import type { LegendInfo } from "@/app/components/legend/types";
import { useTranslation } from "@/src/shared/lib/i18n";

/**
 * A map legend row's info button, named "About <title>": it opens the row's
 * `info` (see `LegendInfo`), and a row without one has no button. The rest of
 * the props style the button.
 */
export function LegendInfoButton({
  entry: { title, info },
  ...buttonProps
}: { entry: { title: string; info?: LegendInfo } } & Omit<
  IconButtonProps,
  "aria-label"
>) {
  const { t } = useTranslation();
  const { open, onOpen, onClose } = useDisclosure();
  const label = t("infoTooltip.about", { about: title });

  if (!info) return null;
  const { note, ...card } = info;

  return (
    <>
      <IconButton aria-label={label} onClick={onOpen} {...buttonProps}>
        <InfoIcon />
      </IconButton>
      <DatasetInfoModal
        isOpen={open}
        onClose={onClose}
        {...card}
        onMap={{ note }}
      />
    </>
  );
}
