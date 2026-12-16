import useMapStore from "../store/mapStore";
import {
  AreaUploadDialog,
  type UploadedAreas,
} from "@/src/features/area-upload";
import { addCustomAreaToMap } from "../utils/addCustomAreaToMap";
import { useTranslation } from "@/src/shared/lib/i18n";
import { toaster } from "@/src/shared/ui/toaster";

/** The map areas panel's upload dialog: the shared one, plus map side effects. */
function UploadAreaDialog() {
  const { t } = useTranslation();
  const dialogVisible = useMapStore((s) => s.dialogVisible);
  const toggleUploadAreaDialog = useMapStore((s) => s.toggleUploadAreaDialog);

  const handleUploaded = (result: UploadedAreas) => {
    // Batch-created areas are listed in the Areas panel, not drawn.
    if (result.kind === "batch") {
      toaster.create({
        title: t("areaUpload.uploaded.title", { count: result.areas.length }),
        description: t("areaUpload.uploaded.mapDescription"),
        type: "success",
        duration: 5000,
      });
      return;
    }

    addCustomAreaToMap(result.area);
  };

  return (
    <AreaUploadDialog
      open={dialogVisible}
      onOpenChange={(open) => {
        if (open !== dialogVisible) toggleUploadAreaDialog();
      }}
      onUploaded={handleUploaded}
    />
  );
}

export default UploadAreaDialog;
