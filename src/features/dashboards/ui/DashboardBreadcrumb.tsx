import { Link } from "@/src/shared/lib/router";
import { Flex, Link as ChakraLink, Text } from "@chakra-ui/react";

import { useTranslation } from "@/src/shared/lib/i18n";

/**
 * "Dashboards / <name>" trail shown above the dashboard card — and mirrored
 * inside the pinned condensed header so the trail stays visible mid-scroll.
 */
export default function DashboardBreadcrumb({ name }: { name?: string }) {
  const { t } = useTranslation();
  return (
    <Flex align="center" gap="8px" fontSize="14px" lineHeight="16px">
      <ChakraLink asChild color="#565E7B">
        <Link href="/dashboards">{t("nav.dashboards")}</Link>
      </ChakraLink>
      <Text color="#C2C7D0">/</Text>
      <Text color="#565E7B" truncate>
        {name ?? t("dashboards.breadcrumb.fallback")}
      </Text>
    </Flex>
  );
}
