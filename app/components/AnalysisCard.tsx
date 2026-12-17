import { Flex, Text } from "@chakra-ui/react";
import { formatDistanceToNow } from "date-fns";
import { insightTitle, type InsightWidget } from "@/src/entities/insight";
import { WidgetIconComponent } from "@/app/utils/widgetIcons";
import { widgetVerification } from "@/src/entities/insight";
import { VERIFICATION_EYEBROW } from "@/src/shared/ui/entity-card";
import { formatTimeAgo } from "@/src/shared/lib/format-date";
import { useLocale, useTranslation, type Locale } from "@/src/shared/lib/i18n";
import { InfoCard } from "@/src/shared/ui/InfoCard";

function formatRelativeTime(timestamp: string, locale: Locale): string | null {
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return null;
  return locale === "en"
    ? formatDistanceToNow(date, { addSuffix: true })
    : formatTimeAgo(date, locale);
}

interface AnalysisCardProps {
  widget: InsightWidget;
  onClick?: () => void;
  selected?: boolean;
  /** Message timestamp, surfaced as a relative time (e.g. "1 day ago"). */
  timestamp?: string;
}

export function AnalysisCard({
  widget,
  onClick,
  selected,
  timestamp,
}: AnalysisCardProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const Icon = WidgetIconComponent[widget.type];
  const eyebrow = VERIFICATION_EYEBROW[widgetVerification(widget)];
  const EyebrowIcon = eyebrow.Icon;
  const relativeTime = timestamp ? formatRelativeTime(timestamp, locale) : null;

  return (
    <Flex direction="column" gap="4px" w="100%">
      <InfoCard
        thumbnail={<Icon size={32} color="#0049AA" />}
        thumbnailBg="#F7F9FF"
        typeLabel={t(eyebrow.labelKey)}
        typeLabelColor={eyebrow.color}
        typeLabelIcon={
          EyebrowIcon && (
            <EyebrowIcon
              size={12}
              weight={eyebrow.iconWeight}
              color={eyebrow.iconColor}
            />
          )
        }
        title={insightTitle(widget)}
        description={relativeTime ?? undefined}
        onClick={onClick}
        selected={selected}
      />
      {widget.datasetName && (
        <Flex align="center" px="12px" py="8px" bg="lime.100" rounded="8px">
          <Text
            fontFamily="body"
            fontSize="10px"
            lineHeight="150%"
            color="#23271A"
            whiteSpace="nowrap"
            overflow="hidden"
            textOverflow="ellipsis"
          >
            {t("analysis.card.source", { dataset: widget.datasetName })}
          </Text>
        </Flex>
      )}
    </Flex>
  );
}
