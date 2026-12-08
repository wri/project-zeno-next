import useMapStore from "../store/mapStore";
import {
  AreaUploadDialog,
  type UploadedAreas,
} from "@/src/features/area-upload";
import { addUploadedAreasToMap } from "../utils/addUploadedAreasToMap";
import { useTranslation } from "@/src/shared/lib/i18n";
import { toaster } from "@/src/shared/ui/toaster";

/** The map areas panel's upload dialog: the shared one, plus map side effects. */
function UploadAreaDialog() {
  const { t } = useTranslation();
  const dialogVisible = useMapStore((s) => s.dialogVisible);
  const toggleUploadAreaDialog = useMapStore((s) => s.toggleUploadAreaDialog);

  const handleUploaded = async (areas: UploadedAreas) => {
    if (await addUploadedAreasToMap(areas)) return;
    // Areas that weren't drawn are listed in the Areas panel.
    toaster.create({
      title: t("areaUpload.uploaded.title", { count: areas.length }),
      description: t("areaUpload.uploaded.mapDescription"),
      type: "success",
      duration: 5000,
    });
  };

  return (
    <AreaUploadDialog
      open={dialogVisible}
      onOpenChange={(open) => {
        if (open !== dialogVisible) toggleUploadAreaDialog();
      }}
      onUploaded={(areas) => void handleUploaded(areas)}
    />
  );
}

export default UploadAreaDialog;
