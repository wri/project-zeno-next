import type { ReactNode } from "react";
import {
  Dialog,
  Portal,
  Button,
  Stack,
  StackSeparator,
  Heading,
  Box,
  Flex,
  Image,
  Link,
  Text,
  useClipboard,
} from "@chakra-ui/react";
import { CheckIcon, CopyIcon, XIcon } from "@phosphor-icons/react";
import type { DatasetCardInfo } from "@/app/utils/datasetCardInfo";
import { DATASET_FACTS } from "@/app/utils/datasetMeta";
import { ENTITY_KINDS, EYEBROW_TEXT_STYLE } from "@/src/shared/ui/entity-card";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";

interface DatasetInfoModalProps extends DatasetCardInfo {
  isOpen: boolean;
  onClose: () => void;
  /**
   * Set when opened from the map legend: the eyebrow says the data is on the
   * map, and `note` says how the map uses it (an "On this map" section).
   */
  onMap?: { note?: string };
}

/**
 * Source links in catalog prose. Without this the markdown links the catalog
 * already writes (David's LGMS sources, tree_cover.yml, global_land_cover.yml,
 * …) render in the body text colour with no underline, and follow in the same
 * tab — navigating the app away and losing chat state.
 */
export const markdownComponents: Components = {
  a: ({ href, children }) => (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      color="blue.600"
      textDecoration="underline"
      wordBreak="break-word"
    >
      {children}
    </Link>
  ),
};

export function DatasetInfoModal({
  isOpen,
  onClose,
  dataset,
  img,
  onMap,
}: DatasetInfoModalProps) {
  const facts = DATASET_FACTS.flatMap(({ field, label }) => {
    const value = dataset[field];
    return value ? [{ label, value }] : [];
  });

  const sections: { title: string; body?: string; action?: ReactNode }[] = [
    { title: "On this map", body: onMap?.note },
    { title: "Description", body: dataset.description },
    { title: "Methodology", body: dataset.methodology },
    { title: "Cautions", body: dataset.cautions },
    {
      title: "Citation",
      body: dataset.citation,
      action: dataset.citation && (
        <CopyCitationButton citation={dataset.citation} />
      ),
    },
  ];

  return (
    // lazyMount + unmountOnExit: a closed modal mounts nothing, before the
    // first open and after each close. Every catalog row and every source
    // caption holds one, and most are never opened.
    // scrollBehavior="inside" caps the box to the viewport; only the sections
    // scroll, so the header and facts stay in view on a short window.
    <Dialog.Root
      lazyMount
      unmountOnExit
      scrollBehavior="inside"
      open={isOpen}
      onOpenChange={(e) => !e.open && onClose()}
    >
      <Portal>
        <Dialog.Backdrop backdropFilter="blur(8px)" />
        <Dialog.Positioner zIndex={1600}>
          <Dialog.Content maxW="3xl" p="10" borderRadius="8px">
            <Flex gap="4" align="flex-start" mb="5" pr="6">
              {img && (
                <Image
                  src={img}
                  alt=""
                  boxSize="64px"
                  flexShrink={0}
                  objectFit="cover"
                  borderRadius="6px"
                  border="1px solid"
                  borderColor="border"
                />
              )}
              <Box minW={0}>
                <Text
                  {...EYEBROW_TEXT_STYLE}
                  color={ENTITY_KINDS.dataset.color}
                >
                  {ENTITY_KINDS.dataset.label}
                  {onMap && " · On the map"}
                </Text>
                <Dialog.Title fontSize="xl" fontWeight="bold">
                  {dataset.dataset_name}
                </Dialog.Title>
                {dataset.summary && (
                  <Text mt="1" color="gray.600" fontSize="md">
                    {dataset.summary}
                  </Text>
                )}
              </Box>
            </Flex>
            {facts.length > 0 && (
              // The 1px gap over a border-coloured ground draws the dividers.
              // flexShrink: overflow="hidden" would let the capped dialog
              // squash this row instead of scrolling the sections.
              <Flex
                as="dl"
                flexShrink={0}
                wrap="wrap"
                gap="1px"
                mb="5"
                mr="6"
                bg="border"
                border="1px solid"
                borderColor="border"
                borderRadius="6px"
                overflow="hidden"
              >
                {facts.map(({ label, value }) => (
                  <Box
                    key={label}
                    flex="1 1 120px"
                    bg="primary.25"
                    px="3"
                    py="2.5"
                  >
                    <Text as="dt" {...EYEBROW_TEXT_STYLE} color="fg.muted">
                      {label}
                    </Text>
                    <Text
                      as="dd"
                      fontSize="sm"
                      fontWeight="semibold"
                      css={{
                        "&::first-letter": { textTransform: "uppercase" },
                      }}
                    >
                      {value}
                    </Text>
                  </Box>
                ))}
              </Flex>
            )}
            {/* remark-breaks already turns each newline into a <br>, so no
                pre-wrap here: it showed the newline as well, an empty line
                after every break. Long URLs in the text still wrap. */}
            <Dialog.Description
              asChild
              css={{ "& p, & li": { overflowWrap: "break-word" } }}
            >
              <Stack
                gap="5"
                separator={<StackSeparator />}
                flex="1"
                minH={0}
                overflowY="auto"
                pr="6"
                pb="6"
              >
                {sections
                  .filter((s) => s.body)
                  .map(({ title, body, action }) => (
                    <Box key={title}>
                      <Flex
                        justify="space-between"
                        align="center"
                        gap="2"
                        mb="3"
                      >
                        <Heading size="sm" color="gray.500">
                          {title}
                        </Heading>
                        {action}
                      </Flex>
                      <ReactMarkdown
                        remarkPlugins={[remarkBreaks]}
                        components={markdownComponents}
                      >
                        {body}
                      </ReactMarkdown>
                    </Box>
                  ))}
              </Stack>
            </Dialog.Description>
            <Dialog.CloseTrigger asChild pos="absolute" top="2" right="2">
              <Button variant="ghost" size="sm" p="2" aria-label="Close">
                <XIcon size={16} />
              </Button>
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

/**
 * Copies the citation as plain text: a markdown link keeps its URL, as the
 * URL alone when the link text is the URL and as `text (url)` when the text
 * is a name, and emphasis marks go.
 */
function CopyCitationButton({ citation }: { citation: string }) {
  const clipboard = useClipboard({
    value: citation
      .replace(/\[([^\]]*)\]\(([^)]*)\)/g, (_, text: string, url: string) =>
        !url || text === url ? text : `${text} (${url})`
      )
      .replace(/\*/g, ""),
  });

  return (
    <Button size="xs" variant="outline" onClick={() => clipboard.copy()}>
      {clipboard.copied ? <CheckIcon /> : <CopyIcon />}
      {clipboard.copied ? "Copied" : "Copy citation"}
    </Button>
  );
}
