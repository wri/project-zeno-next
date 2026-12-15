import type { ComponentProps } from "react";
import { Flex, Spinner, Text } from "@chakra-ui/react";
import { ImageBrokenIcon } from "@phosphor-icons/react";
import type { CaptureStatus } from "../model/scenes";
import { useMessageText } from "@/src/shared/lib/i18n";
import { CAPTURE_STATUS_COPY } from "../model/status-copy";

/**
 * Says on the map why a Sentinel-2 capture draws nothing (or that its search
 * still runs), so an empty map does not look like imagery that never loaded.
 * Shared by the explorer's area marker and the dashboard map.
 */
export function ImageryStatusLabel({
  status,
  ...props
}: { status: Exclude<CaptureStatus, "ok"> } & ComponentProps<typeof Flex>) {
  const text = useMessageText();
  return (
    <Flex
      alignItems="center"
      gap={1.5}
      px={2}
      py={1}
      rounded="md"
      bg="white"
      borderWidth="1px"
      borderColor="#DDE2F5"
      boxShadow="sm"
      pointerEvents="none"
      role="status"
      {...props}
    >
      {status === "searching" ? (
        <Spinner size="xs" color="#737C94" />
      ) : (
        <ImageBrokenIcon size={14} color="#3A4048" />
      )}
      <Text fontSize="xs" color="#3A4048">
        {text(CAPTURE_STATUS_COPY[status].map)}
      </Text>
    </Flex>
  );
}
