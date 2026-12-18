import { Fragment, useRef, useState } from "react";
import {
  Box,
  Button,
  HStack,
  Link,
  Spinner,
  Text,
  VStack,
  VisuallyHidden,
} from "@chakra-ui/react";

import type { UploadRequirements } from "@/src/entities/custom-area";
import { Trans, useMessageText, useTranslation } from "@/src/shared/lib/i18n";

import type { AreaUpload } from "./useAreaUpload";

/** Where users write when the upload can't be prepared. */
const SUPPORT_EMAIL = "gnw@wri.org";

/**
 * File picker for custom-area uploads: a drag-and-drop zone with the rules
 * the backend publishes under it, or the selected file, plus any error with
 * the backend's per-row details. Until the rules load, the drop zone stays in
 * place but greyed out, with a loading line (or, if they fail, an error with
 * a retry) where the rules go: no rules are hard-coded.
 */
export function AreaUploadDropzone({
  upload,
}: {
  upload: Pick<
    AreaUpload,
    "requirements" | "file" | "error" | "isUploading" | "selectFile" | "clear"
  >;
}) {
  const text = useMessageText();
  const { requirements, file, error, isUploading, selectFile, clear } = upload;

  return (
    <>
      {file ? (
        <SelectedFileBox
          filename={file.name}
          onClear={clear}
          disabled={isUploading}
        />
      ) : (
        <>
          <DropFileZone
            onFile={selectFile}
            extensions={requirements.data?.extensions}
          />
          {requirements.data ? (
            <UploadRules requirements={requirements.data} />
          ) : requirements.isError ? (
            <RequirementsFailed onRetry={() => void requirements.refetch()} />
          ) : (
            <RequirementsLoading />
          )}
        </>
      )}
      {error && (
        <Box
          role="alert"
          color="red.500"
          fontSize="sm"
          maxH="160px"
          overflowY="auto"
        >
          <Text>{text(error.message)}</Text>
          {error.details.length > 0 && (
            <Box as="ul" pl="4" listStyleType="disc">
              {error.details.map((detail, i) => (
                <li key={`${i}-${detail}`}>{detail}</li>
              ))}
            </Box>
          )}
        </Box>
      )}
    </>
  );
}

/** The drop zone; greyed out and inert until the accepted `extensions` load. */
function DropFileZone({
  onFile,
  extensions,
}: {
  onFile: (file: File) => void;
  extensions: string[] | undefined;
}) {
  const { t } = useTranslation();
  const disabled = extensions === undefined;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!disabled) setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const files = e.dataTransfer.files;
    if (!disabled && files.length > 0) {
      onFile(files[0]);
    }
  };

  return (
    <Box
      display="flex"
      flexDirection="column"
      alignItems="center"
      bgGradient="to-br"
      gradientFrom={isDragOver ? "primary.100" : "primary.50"}
      gradientTo={isDragOver ? "secondary.100" : "secondary.50"}
      border={isDragOver ? "1px solid" : "1px dashed"}
      borderColor={isDragOver ? "secondary.400" : "secondary.700"}
      borderRadius="lg"
      gap="8px"
      padding="4"
      transition="all 0.2s ease"
      cursor={disabled ? "not-allowed" : "pointer"}
      opacity={disabled ? 0.5 : 1}
      filter={disabled ? "grayscale(1)" : undefined}
      aria-disabled={disabled}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => fileInputRef.current?.click()}
    >
      <Text lineHeight="20px">
        <Trans i18nKey="areaUpload.drop" components={{ strong: <strong /> }} />
      </Text>
      <Button
        variant="solid"
        size="2xs"
        colorPalette="primary"
        disabled={disabled}
      >
        {t("areaUpload.selectFile")}
      </Button>
      {!disabled && (
        <VisuallyHidden>
          <input
            ref={fileInputRef}
            type="file"
            aria-label={t("areaUpload.fileInput")}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(file);
              // Re-picking the same file after an error must fire onChange.
              e.target.value = "";
            }}
            accept={extensions.join(",")}
          />
        </VisuallyHidden>
      )}
    </Box>
  );
}

/** The published rules, centered under the drop zone. */
function UploadRules({ requirements }: { requirements: UploadRequirements }) {
  const { t } = useTranslation();
  const { extensions, maxFileMb, maxAreas, maxAreaKm2 } = requirements;
  const rules = [
    t("areaUpload.rules.formats", { types: extensions.join(", ") }),
    t("areaUpload.rules.fileSize", { mb: maxFileMb }),
    t("areaUpload.rules.areaCount", { count: maxAreas }),
    t("areaUpload.rules.areaSize", { ha: maxAreaKm2 * 100, km2: maxAreaKm2 }),
  ];
  return (
    <VStack gap="1" fontSize="xs" lineHeight="16px" color="fg.muted">
      <Text textAlign="center">
        {rules.map((rule, i) => (
          <Fragment key={rule}>
            {i > 0 && <span aria-hidden="true"> · </span>}
            <Box as="span" display="inline-block">
              {rule}
            </Box>
          </Fragment>
        ))}
      </Text>
      <Text textAlign="center">
        <Trans
          i18nKey="areaUpload.formatHelp"
          components={{ code: <code /> }}
        />
      </Text>
    </VStack>
  );
}

function RequirementsLoading() {
  const { t } = useTranslation();
  return (
    <HStack gap="2" justify="center" fontSize="xs" color="fg.muted">
      <Spinner size="xs" /> {t("areaUpload.requirements.loading")}
    </HStack>
  );
}

function RequirementsFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <VStack role="alert" gap="2" fontSize="xs" textAlign="center">
      <Text>
        <strong>{t("areaUpload.requirements.failed")}</strong>{" "}
        <Trans
          i18nKey="areaUpload.requirements.failedHelp"
          values={{ email: SUPPORT_EMAIL }}
          components={{
            a: (
              <Link
                href={`mailto:${SUPPORT_EMAIL}`}
                color="fg.link"
                textDecoration="underline"
              />
            ),
          }}
        />
      </Text>
      <Button variant="outline" size="2xs" onClick={onRetry}>
        {t("areaUpload.requirements.retry")}
      </Button>
    </VStack>
  );
}

function SelectedFileBox({
  filename,
  onClear,
  disabled,
}: {
  filename: string;
  onClear: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Box
      border="1px dashed var(--chakra-colors-secondary-500, #8E9954)"
      borderRadius="md"
      padding="4"
      gap="8px"
      display="flex"
      alignItems="center"
      justifyContent="space-between"
    >
      <Text>📂 {filename}</Text>
      <Button
        variant="ghost"
        size="sm"
        onClick={onClear}
        colorPalette="red"
        disabled={disabled}
      >
        {t("areaUpload.clear")}
      </Button>
    </Box>
  );
}
