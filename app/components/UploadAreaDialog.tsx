import useMapStore from "../store/mapStore";
import {
  AreaUploadDialog,
  type UploadedAreas,
} from "@/src/features/area-upload";
import { addCustomAreaToMap } from "../utils/addCustomAreaToMap";
import { fetchCustomArea } from "@/src/entities/custom-area";
import { useTranslation } from "@/src/shared/lib/i18n";
import { toaster } from "@/src/shared/ui/toaster";

/** The map areas panel's upload dialog: the shared one, plus map side effects. */
function UploadAreaDialog() {
  const { t } = useTranslation();
  const dialogVisible = useMapStore((s) => s.dialogVisible);
  const toggleUploadAreaDialog = useMapStore((s) => s.toggleUploadAreaDialog);

  const handleUploaded = async (areas: UploadedAreas) => {
    // One area is drawn as a just-saved area (visible, flown to, in chat
    // scope); several, or one that can't be fetched, are listed in the Areas
    // panel, which the upload has already refreshed.
    if (areas.length === 1) {
      try {
        addCustomAreaToMap(await fetchCustomArea(areas[0].id));
        return;
      } catch (err) {
        console.error("Failed to show the uploaded area:", err);
      }
    }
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
