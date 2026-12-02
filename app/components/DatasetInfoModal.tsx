import {
  Dialog,
  Portal,
  Button,
  VStack,
  Heading,
  Box,
  Separator,
  Link,
  Text,
} from "@chakra-ui/react";
import { XIcon } from "@phosphor-icons/react";
import type { DatasetDetails } from "@/app/types/chat";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";

interface DatasetInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  dataset: DatasetDetails;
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
}: DatasetInfoModalProps) {
  return (
    // lazyMount + unmountOnExit: a closed modal mounts nothing, before the
    // first open and after each close. Every catalog row and every source
    // caption holds one, and most are never opened.
    <Dialog.Root
      lazyMount
      unmountOnExit
      open={isOpen}
      onOpenChange={(e) => !e.open && onClose()}
    >
      <Portal>
        <Dialog.Backdrop backdropFilter="blur(8px)" />
        <Dialog.Positioner zIndex={1600}>
          <Dialog.Content maxW="3xl" p="10" borderRadius="8px">
            <Dialog.Title
              mb={dataset.summary ? "2" : "4"}
              fontSize="xl"
              fontWeight="bold"
              pr="6"
            >
              {dataset.dataset_name}
            </Dialog.Title>
            {dataset.summary && (
              <Text mb="4" pr="6" color="gray.600" fontSize="md">
                {dataset.summary}
              </Text>
            )}
            <Dialog.Description
              asChild
              css={{ "& p": { whiteSpace: "pre-wrap" } }}
            >
              <VStack
                gap="5"
                align="stretch"
                maxH="70vh"
                overflowY="auto"
                pr="6"
                pb="6"
              >
                <Box>
                  <Heading size="sm" mb={3} color="gray.500">
                    Description
                  </Heading>
                  <Box>
                    <ReactMarkdown
                      remarkPlugins={[remarkBreaks]}
                      components={markdownComponents}
                    >
                      {dataset.description ?? ""}
                    </ReactMarkdown>
                  </Box>
                </Box>
                <Separator />
                {dataset.methodology && (
                  <Box>
                    <Heading size="sm" mb={3} color="gray.500">
                      Methodology
                    </Heading>
                    <Box>
                      <ReactMarkdown
                        remarkPlugins={[remarkBreaks]}
                        components={markdownComponents}
                      >
                        {dataset.methodology}
                      </ReactMarkdown>
                    </Box>
                  </Box>
                )}
                {dataset.methodology && <Separator />}
                {dataset.cautions && (
                  <Box>
                    <Heading size="sm" mb={3} color="gray.500">
                      Cautions
                    </Heading>
                    <Box>
                      <ReactMarkdown
                        remarkPlugins={[remarkBreaks]}
                        components={markdownComponents}
                      >
                        {dataset.cautions}
                      </ReactMarkdown>
                    </Box>
                  </Box>
                )}
                {dataset.cautions && <Separator />}
                {dataset.citation && (
                  <Box>
                    <Heading size="sm" mb={3} color="gray.500">
                      Citation
                    </Heading>
                    <Box>
                      <ReactMarkdown
                        remarkPlugins={[remarkBreaks]}
                        components={markdownComponents}
                      >
                        {dataset.citation}
                      </ReactMarkdown>
                    </Box>
                  </Box>
                )}
              </VStack>
            </Dialog.Description>
            <Dialog.CloseTrigger asChild pos="absolute" top="2" right="2">
              <Button variant="ghost" size="sm" p="2">
                <XIcon size={16} />
              </Button>
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
