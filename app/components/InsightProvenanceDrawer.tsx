import {
  Box,
  Drawer,
  Flex,
  Heading,
  Image,
  Text,
  useClipboard,
  Code,
  Separator,
  Portal,
  Link,
  IconButton,
  Button,
} from "@chakra-ui/react";
import {
  DownloadSimpleIcon as DownloadSimple,
  CopyIcon as Copy,
  CheckIcon as Check,
  TerminalWindowIcon as Terminal,
  XIcon as X,
} from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import type { InsightGeneration } from "@/src/entities/insight";
import Markdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vs } from "react-syntax-highlighter/dist/esm/styles/prism";
import { useTranslation } from "@/src/shared/lib/i18n";
import { Tooltip } from "@/src/shared/ui/tooltip";
import {
  buildProvenanceMarkdown,
  provenanceFilename,
} from "@/app/utils/provenanceRecord";
import JSZip from "jszip";

interface InsightProvenanceDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  generation?: InsightGeneration;
  title?: string;
}

// Helper to safely decode base64 strings (utf-8)
function safeBase64Decode(str: string): string {
  try {
    const binary = atob(str);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    // Return original string if decoding fails
    return str;
  }
}

// --- Data Fetching & CSV Conversion ---

async function fetchAndConvertToCsv(
  url: string
): Promise<{ csv: string; filename: string }> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch: ${res.status} ${res.statusText}`);
  }
  const json = await res.json();

  // Access nested result structure
  const result = json.data?.result;
  if (!result) throw new Error("Invalid data format");

  // Convert column-oriented to CSV
  const columns = Object.keys(result);
  if (columns.length === 0) throw new Error("No data found");

  const rowCount = result[columns[0]].length;

  const csvRows = [columns.join(",")];

  for (let i = 0; i < rowCount; i++) {
    const row = columns.map((col) => {
      const val = result[col][i];
      if (val === null || val === undefined) return "";
      const strVal = String(val);
      if (strVal.includes(",")) return `"${strVal}"`;
      return strVal;
    });
    csvRows.push(row.join(","));
  }

  const csv = csvRows.join("\n");
  let filename = url.split("/").pop() || "data";
  if (!filename.endsWith(".csv")) {
    filename += ".csv";
  }
  return { csv, filename };
}

function triggerDownload(blob: Blob, filename: string) {
  const link = document.createElement("a");
  const urlObj = URL.createObjectURL(blob);
  link.setAttribute("href", urlObj);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(urlObj);
}

// Regex to find http/https URLs inside quotes
function extractDataUrls(code: string): string[] {
  const urlRegex = /(?:["'])(https?:\/\/[^"'\s]+)(?:["'])/g;
  const matches = [];
  let match;
  while ((match = urlRegex.exec(code)) !== null) {
    matches.push(match[1]);
  }
  return Array.from(new Set(matches));
}

// --- Components ---

function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation();
  const { copy, copied } = useClipboard({ value });
  return (
    <Tooltip content={t("analysis.provenance.copy")}>
      <IconButton size="xs" variant="outline" onClick={copy} aria-label={label}>
        {copied ? <Check /> : <Copy />}
      </IconButton>
    </Tooltip>
  );
}

function CodeBlockViewer({ code, step }: { code: string; step?: number }) {
  const { t } = useTranslation();
  const [downloading, setDownloading] = useState(false);

  const dataUrls = useMemo(() => extractDataUrls(code), [code]);

  const handleDownload = async () => {
    if (dataUrls.length === 0) return;
    setDownloading(true);
    try {
      if (dataUrls.length === 1) {
        // Single file download
        const { csv, filename } = await fetchAndConvertToCsv(dataUrls[0]);
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        triggerDownload(blob, filename);
      } else {
        // Multiple files - ZIP
        const zip = new JSZip();
        const results = await Promise.all(
          dataUrls.map((url) => fetchAndConvertToCsv(url))
        );

        results.forEach(({ csv, filename }) => {
          zip.file(filename, csv);
        });

        const zipBlob = await zip.generateAsync({ type: "blob" });
        triggerDownload(zipBlob, "source_files.zip");
      }
    } catch (err) {
      console.error("Download error:", err);
      alert(t("analysis.provenance.downloadFailed"));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Box
      border="1px solid"
      borderColor="neutral.300"
      rounded="md"
      overflow="hidden"
    >
      <Flex
        justify="space-between"
        align="center"
        bg="neutral.50"
        px={3}
        py={2}
        borderBottomWidth="1px"
        borderColor="neutral.300"
      >
        <Flex gap={2} align="center">
          <Image src="/python-logo.svg" alt="Python" w="14px" h="14px" />
          <Text fontSize="xs" color="neutral.600">
            {t("analysis.provenance.code")}
            {step !== undefined && (
              <Text as="span" color="neutral.500" fontFamily="mono" ml={1}>
                · {t("analysis.provenance.step", { step })}
              </Text>
            )}
          </Text>
        </Flex>
        <Flex gap={2}>
          {dataUrls.length > 0 && (
            <Tooltip content={t("analysis.provenance.downloadSources")}>
              <IconButton
                size="xs"
                variant="outline"
                onClick={handleDownload}
                disabled={downloading}
                aria-label={t("analysis.provenance.downloadSources")}
              >
                <DownloadSimple />
              </IconButton>
            </Tooltip>
          )}
          <CopyButton value={code} label={t("analysis.provenance.copyCode")} />
        </Flex>
      </Flex>
      <Box m={0} p={0} bg="white" overflowX="auto">
        <SyntaxHighlighter
          language="python"
          style={vs}
          customStyle={{
            margin: 0,
            padding: "1rem",
            fontSize: "0.875rem",
            backgroundColor: "transparent",
            border: "none",
          }}
          wrapLongLines
        >
          {code}
        </SyntaxHighlighter>
      </Box>
    </Box>
  );
}

export default function InsightProvenanceDrawer({
  isOpen,
  onClose,
  generation,
  title,
}: InsightProvenanceDrawerProps) {
  const { t } = useTranslation();
  const parts = generation?.codeact_parts || [];

  const handleDownloadRecord = () => {
    const markdown = buildProvenanceMarkdown({
      title,
      parts: parts.map((part) => ({
        type: part.type,
        content: safeBase64Decode(part.content),
      })),
      sourceUrls: generation?.source_urls,
    });
    const blob = new Blob([markdown], {
      type: "text/markdown;charset=utf-8;",
    });
    triggerDownload(blob, provenanceFilename(title));
  };

  return (
    <Drawer.Root
      open={isOpen}
      onOpenChange={(e) => !e.open && onClose()}
      size="md"
      placement="end"
    >
      <Portal>
        <Drawer.Backdrop zIndex={1000} top={{ md: 10 }} />
        <Drawer.Positioner zIndex={1200} top={{ md: 10 }}>
          <Drawer.Content bg="neutral.200" maxH="calc(100vh - 40px)">
            <Drawer.Header
              display="flex"
              justifyContent="space-between"
              alignItems="flex-start"
              pt={5}
              pb={3}
            >
              <Box maxW="calc(100% - 160px)">
                <Heading size="sm" m={0}>
                  {title || t("analysis.provenance.title")}
                </Heading>
                <Text
                  fontSize="10px"
                  fontFamily="mono"
                  letterSpacing="0.03em"
                  color="neutral.500"
                  mt={1}
                >
                  {t("analysis.provenance.eyebrow")}
                </Text>
              </Box>
              <Flex gap={2}>
                {parts.length > 0 && (
                  <Tooltip
                    content={t("analysis.provenance.saveRecord.tooltip")}
                  >
                    <Button
                      size="xs"
                      variant="outline"
                      color="neutral.600"
                      borderColor="neutral.300"
                      bg="white"
                      h={6}
                      rounded="sm"
                      onClick={handleDownloadRecord}
                    >
                      <DownloadSimple />
                      {t("analysis.provenance.saveRecord")}
                    </Button>
                  </Tooltip>
                )}
                {/* position=static overrides the drawer recipe's absolute
                    top-right placement so Close sits inline next to Save */}
                <Drawer.CloseTrigger asChild position="static">
                  <Button
                    size="xs"
                    variant="outline"
                    color="neutral.600"
                    borderColor="neutral.300"
                    bg="white"
                    h={6}
                    rounded="sm"
                  >
                    <X />
                    {t("analysis.provenance.close")}
                  </Button>
                </Drawer.CloseTrigger>
              </Flex>
            </Drawer.Header>
            <Drawer.Body bg="neutral.200" pt={0}>
              {parts.length === 0 ? (
                <Text fontSize="sm" color="neutral.600">
                  {t("analysis.provenance.empty")}
                </Text>
              ) : (
                <Flex direction="column" gap={6}>
                  {parts.map((part, i) => {
                    const content = safeBase64Decode(part.content);

                    return (
                      <Box key={i}>
                        <Flex direction="column" gap={3}>
                          {part.type === "text_output" && (
                            <Box>
                              <Box
                                fontSize="sm"
                                css={{
                                  "& p": { mb: 2 },
                                  "& ul, & ol": { pl: 4, mb: 2 },
                                }}
                              >
                                <Markdown
                                  remarkPlugins={[remarkBreaks]}
                                  components={{
                                    h1: ({ ...props }) => (
                                      <>
                                        <Separator
                                          my={4}
                                          borderColor="neutral.300"
                                        />
                                        <Heading
                                          as="h1"
                                          size="sm"
                                          mb={2}
                                          {...props}
                                        />
                                      </>
                                    ),
                                    h2: ({ ...props }) => (
                                      <>
                                        <Separator
                                          my={4}
                                          borderColor="neutral.300"
                                        />
                                        <Heading
                                          as="h2"
                                          size="xs"
                                          mb={2}
                                          {...props}
                                        />
                                      </>
                                    ),
                                    h3: ({ ...props }) => (
                                      <>
                                        <Separator
                                          my={4}
                                          borderColor="neutral.300"
                                        />
                                        <Heading
                                          as="h3"
                                          size="xs"
                                          mb={2}
                                          {...props}
                                        />
                                      </>
                                    ),
                                  }}
                                >
                                  {content}
                                </Markdown>
                              </Box>
                            </Box>
                          )}
                          {part.type === "code_block" && (
                            <CodeBlockViewer code={content} step={i + 1} />
                          )}
                          {part.type === "execution_output" && (
                            <Box
                              border="1px solid"
                              borderColor="neutral.300"
                              rounded="md"
                              overflow="hidden"
                            >
                              <Flex
                                justify="space-between"
                                align="center"
                                bg="neutral.50"
                                px={3}
                                py={2}
                                borderBottomWidth="1px"
                                borderColor="neutral.300"
                              >
                                <Flex gap={2} align="center">
                                  <Terminal size={14} />
                                  <Text fontSize="xs" color="neutral.600">
                                    {t("analysis.provenance.output")}
                                    <Text
                                      as="span"
                                      color="neutral.500"
                                      fontFamily="mono"
                                      ml={1}
                                    >
                                      ·{" "}
                                      {t("analysis.provenance.step", {
                                        step: i + 1,
                                      })}
                                    </Text>
                                  </Text>
                                </Flex>
                                <Flex gap={2}>
                                  <CopyButton
                                    value={content}
                                    label={t("analysis.provenance.copyOutput")}
                                  />
                                </Flex>
                              </Flex>
                              <Box
                                as="pre"
                                m={0}
                                p={3}
                                bg="white"
                                overflowX="auto"
                              >
                                <Code
                                  whiteSpace="pre"
                                  bg="transparent"
                                  display="block"
                                >
                                  {content}
                                </Code>
                              </Box>
                            </Box>
                          )}
                        </Flex>
                      </Box>
                    );
                  })}
                  {generation?.source_urls &&
                    generation.source_urls.length > 0 && (
                      <Box>
                        <Heading size="xs" mb={2}>
                          {t("analysis.provenance.sources")}
                        </Heading>
                        <Flex direction="column" gap={1} as="ol" pl={0} m={0}>
                          {generation.source_urls.map((url, idx) => (
                            <Flex as="li" key={idx} gap={2} align="baseline">
                              <Text
                                fontSize="xs"
                                fontFamily="mono"
                                color="neutral.500"
                                flexShrink={0}
                              >
                                {idx + 1}.
                              </Text>
                              <Link
                                fontSize="xs"
                                color="blue.600"
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                wordBreak="break-all"
                              >
                                {url}
                              </Link>
                            </Flex>
                          ))}
                        </Flex>
                      </Box>
                    )}
                </Flex>
              )}
            </Drawer.Body>
          </Drawer.Content>
        </Drawer.Positioner>
      </Portal>
    </Drawer.Root>
  );
}
