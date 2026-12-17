import {
  Box,
  Button,
  CloseButton,
  Dialog,
  Link,
  Portal,
  Text,
} from "@chakra-ui/react";
import { UploadSimpleIcon } from "@phosphor-icons/react";
import { useRef } from "react";

import { Trans, useTranslation } from "@/src/shared/lib/i18n";

import type { UploadedAreas } from "../model/uploaded-areas";
import { AreaUploadDropzone } from "./AreaUploadDropzone";
import { useAreaUpload } from "./useAreaUpload";

/**
 * The custom-area upload dialog used by every entry point (map areas panel,
 * new-dashboard screen). It validates, uploads and reports errors; the caller
 * decides what happens to the created areas via `onUploaded`, after which the
 * dialog closes itself.
 */
export function AreaUploadDialog({
  open,
  onOpenChange,
  onUploaded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploaded: (result: UploadedAreas) => void;
}) {
  const { t } = useTranslation();
  const upload = useAreaUpload({ enabled: open });
  const contentRef = useRef<HTMLDivElement>(null);
  const { file, isUploading, clear } = upload;

  const requestOpenChange = (next: boolean) => {
    if (next === open) return;
    // Closing mid-upload would reset the dialog while the request still
    // completes on the backend: a re-upload duplicates the batch, and a late
    // failure writes errors into a closed dialog. Every close path (Cancel,
    // the close button, Esc, an overlay click) comes through here.
    if (!next && isUploading) return;
    if (!next) clear();
    onOpenChange(next);
  };

  const handleUpload = async () => {
    const result = await upload.upload();
    if (!result) return;
    onUploaded(result);
    onOpenChange(false);
  };

  return (
    <Dialog.Root
      // Focus the dialog itself, not its first link or button: the drop zone
      // may still be waiting for the rules, and the terms link isn't where a
      // keyboard user should start.
      initialFocusEl={() => contentRef.current}
      placement="center"
      size="lg"
      open={open}
      onOpenChange={(e) => requestOpenChange(e.open)}
    >
      <Portal>
        {/* Dims the exploration panels, so the dialog doesn't read as part
            of the column it opens beside. Matches the composer's picker. */}
        <Dialog.Backdrop backdropFilter="blur(2px)" />
        <Dialog.Positioner>
          <Dialog.Content ref={contentRef}>
            <Dialog.Header>
              <Dialog.Title>
                {isUploading
                  ? t("areaUpload.title.uploading")
                  : t("areaUpload.title")}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body
              spaceY="2"
              paddingTop="2"
              paddingRight="6"
              paddingBottom="2"
              paddingLeft="6"
            >
              <AreaUploadDropzone upload={upload} />
              <Box
                color="fg.muted"
                fontSize="xs"
                textAlign="center"
                borderTopWidth="1px"
                borderColor="border"
                paddingTop="4"
              >
                <Text>
                  <Trans
                    i18nKey="areaUpload.terms"
                    components={{
                      a: (
                        <Link
                          href="https://www.wri.org/about/legal/general-terms-use"
                          color="fg.link"
                          textDecoration="underline"
                          target="_blank"
                          rel="noopener noreferrer"
                        />
                      ),
                    }}
                  />
                </Text>
              </Box>
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.ActionTrigger asChild>
                <Button
                  variant="outline"
                  colorPalette="gray"
                  disabled={isUploading}
                >
                  {t("areaUpload.cancel")}
                </Button>
              </Dialog.ActionTrigger>
              <Button
                onClick={() => void handleUpload()}
                disabled={!file || isUploading}
                loading={isUploading}
                loadingText={t("areaUpload.uploading")}
                colorPalette="primary"
              >
                <UploadSimpleIcon /> {t("areaUpload.upload")}
              </Button>
            </Dialog.Footer>
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" disabled={isUploading} />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
