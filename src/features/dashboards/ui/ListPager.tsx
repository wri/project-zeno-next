import { useState } from "react";
import { Button, Flex, Text } from "@chakra-ui/react";

import { useTranslation } from "@/src/shared/lib/i18n";
import { pageNumbers } from "../lib/pagination";

/** Days per page in the alert lists' tables. */
export const PAGE_SIZE = 10;

/**
 * The page of a paged list, back to 1 whenever `key` changes: the key names
 * what the page indexes (a period, a tier, a filter). Reconciled during
 * render, not in an effect, so the list never paints a stale page first.
 */
export function usePageFor(key: string): [number, (page: number) => void] {
  const [paging, setPaging] = useState({ key, page: 1 });
  const page = paging.key === key ? paging.page : 1;
  return [page, (next) => setPaging({ key, page: next })];
}

/** The pager's ‹ › arrows: plain text buttons in the footer's grey. */
const pagerArrowProps = {
  size: "xs",
  variant: "plain",
  px: 0,
  minW: "auto",
  h: "18px",
  fontSize: "13px",
  color: "#565E7B",
} as const;

/**
 * The numbered pager of the alert lists' footers: the arrows, the page
 * numbers with gaps, and the current page marked. Render it only when there
 * is more than one page.
 */
export function ListPager({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <Flex
      align="center"
      gap="10px"
      aria-label={t("dashboards.alertsList.pages")}
    >
      <Button
        {...pagerArrowProps}
        aria-label={t("dashboards.list.pagination.previous")}
        disabled={page === 1}
        onClick={() => onPage(page - 1)}
      >
        ‹
      </Button>
      {pageNumbers(page, totalPages).map((entry, index) =>
        entry === "…" ? (
          <Text
            key={`gap-${index}`}
            as="span"
            fontSize="12px"
            color="#565E7B"
            aria-hidden
          >
            …
          </Text>
        ) : (
          <Button
            key={entry}
            size="xs"
            variant="plain"
            px={0}
            minW="auto"
            h="17px"
            fontSize="12px"
            fontWeight={entry === page ? "medium" : "normal"}
            color={entry === page ? "#0049AA" : "#565E7B"}
            aria-label={t("dashboards.list.pagination.page", {
              page: entry,
            })}
            aria-current={entry === page ? "page" : undefined}
            onClick={() => onPage(entry)}
          >
            {entry}
          </Button>
        )
      )}
      <Button
        {...pagerArrowProps}
        aria-label={t("dashboards.list.pagination.next")}
        disabled={page === totalPages}
        onClick={() => onPage(page + 1)}
      >
        ›
      </Button>
    </Flex>
  );
}
