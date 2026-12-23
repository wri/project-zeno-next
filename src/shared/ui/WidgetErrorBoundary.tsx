import { Component, type ReactNode } from "react";
import { Box, Flex, Text } from "@chakra-ui/react";
import { WarningIcon } from "@phosphor-icons/react";

import { useTranslation } from "@/src/shared/lib/i18n";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/** A function component, so the text follows the language: a class has no hooks. */
function WidgetErrorMessage({ title }: { title?: string }) {
  const { t } = useTranslation();
  return (
    <Box
      p={4}
      border="1px solid"
      borderColor="border.error"
      borderRadius="md"
      bg="bg.error"
    >
      <Flex align="center" gap={2} mb={1}>
        <WarningIcon weight="fill" />
        <Text fontSize="sm" fontWeight="medium">
          {title ?? t("analysis.error.visualization")}
        </Text>
      </Flex>
      <Text fontSize="xs" color="fg.muted">
        {t("analysis.error.description")}
      </Text>
    </Box>
  );
}

export default class WidgetErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Widget rendering error:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return <WidgetErrorMessage title={this.props.fallbackTitle} />;
    }

    return this.props.children;
  }
}
