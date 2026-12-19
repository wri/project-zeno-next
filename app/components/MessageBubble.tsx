import {
  Box,
  useClipboard,
  Flex,
  IconButton,
  Textarea,
  Button,
  HStack,
  Popover,
  Portal,
} from "@chakra-ui/react";
import { Tooltip } from "@/src/shared/ui/tooltip";
import { Link } from "@/src/shared/lib/router";
import { ChatMessage } from "@/src/entities/chat";
import WidgetMessage from "./WidgetMessage";
import { AnalysisCard } from "./AnalysisCard";
import { AreaCard } from "./AreaCard";
import { DashboardChatCard } from "./DashboardChatCard";
import Markdown, { type Components } from "react-markdown";
import {
  ArrowBendDownRightIcon,
  CheckIcon,
  CopyIcon,
  InfoIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from "@phosphor-icons/react";
import LclLogo from "@/src/shared/ui/LclLogo";
import ContextTag from "@/src/shared/ui/ContextTag";
import { useEffect, useState, useCallback, useMemo, ReactNode } from "react";
import remarkBreaks from "remark-breaks";
import { useTranslation } from "@/src/shared/lib/i18n";
import { WarningIcon } from "@phosphor-icons/react";
import useChatStore from "../store/chatStore";
import { toaster } from "@/src/shared/ui/toaster";
import { apiFetch } from "@/src/shared/api/api-client";
import CopySelectionTooltip from "@/src/shared/ui/CopySelectionTooltip";
import ChatNudge from "./ChatNudge";
import AnalyseNudge from "./AnalyseNudge";
import { ViewAnalysisNudge } from "@/src/features/analysis";
import { CreateDashboardNudge } from "@/src/features/dashboards";
import {
  ProfileNudgeMessage,
  ProfilePromptMessage,
} from "@/src/features/front-door";
import BlogCitation from "./BlogCitation";
import BlogCitationsList from "./BlogCitationsList";
import {
  getCitedArticleRefsInOrder,
  isBlogCitation,
  resolveCitedArticle,
} from "@/app/lib/blog-citations";
import { TOUR_ANCHORS, tourAnchor } from "@/src/shared/lib/tour-anchors";

function nodeToText(children: ReactNode): string {
  if (typeof children === "string" || typeof children === "number") {
    return String(children);
  }
  if (Array.isArray(children)) {
    return children.map(nodeToText).join("");
  }
  return "";
}

interface MessageBubbleProps {
  message: ChatMessage;
  isConsecutive?: boolean; // Whether this message is consecutive to the previous one of the same type
  isFirst?: boolean;
  isLast?: boolean;
  /** Attached to the bubble's root so ChatMessages can track its position. */
  bubbleRef?: React.Ref<HTMLDivElement>;
}

function MessageBubble({
  message,
  isConsecutive = false,
  isFirst = false,
  isLast = false,
  bubbleRef,
}: MessageBubbleProps) {
  const { t } = useTranslation();
  const [formattedTimestamp, setFormattedTimestamp] = useState("");
  const clipboard = useClipboard({ value: message.message });
  const [isRating, setIsRating] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackText, setFeedbackText] = useState("");
  const { currentThreadId, citedArticlesBySlug } = useChatStore();

  useEffect(() => {
    // This has to be done by a useEffect, otherwise there will be a hydration
    // mismatch because the timestamp is different on the server and client
    const date = new Date(message.timestamp);
    const time = date.toLocaleString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    const day = date.toLocaleDateString([], {
      year: "numeric",
      day: "2-digit",
      month: "short",
    });
    setFormattedTimestamp(`${time} on ${day}`);
  }, [message.timestamp]);

  const rateMessage = useCallback(
    async (ratingValue: 1 | -1, comment?: string) => {
      if (isRating) return;
      try {
        setIsRating(true);
        const threadId = currentThreadId || "";
        if (!threadId) {
          toaster.create({
            title: "Unable to rate",
            description: "No active thread.",
            type: "error",
          });
          return;
        }
        // Only attempt rating for assistant messages with a traceId
        if (!message.traceId) return;
        const res = await apiFetch(`/api/threads/${threadId}/rating`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            trace_id: message.traceId,
            rating: ratingValue,
            comment,
          }),
        });
        if (!res.ok) {
          const text = await res.text();
          console.error("Failed to submit rating", text);
          toaster.create({
            title: "Rating failed",
            description: "Please try again.",
            type: "error",
          });
        } else {
          if (ratingValue === 1) {
            toaster.create({
              title: "Thanks for the feedback",
              description: "Glad it helped!",
              duration: 2500,
              type: "success",
            });
          } else {
            const hasComment =
              typeof comment === "string" && comment.trim().length > 0;
            toaster.create({
              title: hasComment ? "Feedback sent" : "Marked as not helpful",
              description: hasComment
                ? "Thanks for helping us improve."
                : "You can add a comment.",
              duration: 2500,
              type: "success",
            });
          }
        }
      } finally {
        setIsRating(false);
      }
    },
    [isRating, message.traceId, currentThreadId]
  );

  const submitFeedback = useCallback(async () => {
    if (!feedbackText.trim()) {
      setFeedbackOpen(false);
      return;
    }
    await rateMessage(-1, feedbackText.trim());
    setFeedbackText("");
    setFeedbackOpen(false);
  }, [feedbackText, rateMessage]);

  const isUser = message.type === "user";
  const isWidget = message.type === "widget";
  const isAreaCard = message.type === "area-card";
  const isSystem = message.type === "system";
  const isError = message.type === "error";
  const isWarning = message.type === "warning";
  const isStopped = message.type === "stopped";
  const isAssistant = message.type === "assistant";
  const citedArticleRefs = useMemo(
    () =>
      isAssistant
        ? getCitedArticleRefsInOrder(message.message, citedArticlesBySlug)
        : [],
    [isAssistant, message.message, citedArticlesBySlug]
  );

  const markdownComponents = useMemo<Components>(
    () => ({
      a: ({ node, href, children, ...rest }) => {
        void node; // not forwarded to the DOM element
        const label = nodeToText(children);
        if (href && isBlogCitation(href, label)) {
          return (
            <BlogCitation
              number={label}
              url={href}
              article={resolveCitedArticle(href, citedArticlesBySlug)}
            />
          );
        }
        // A path of the app opens in place, keeping the conversation.
        if (href?.startsWith("/") && !href.startsWith("//")) {
          return (
            <Link href={href} {...rest}>
              {children}
            </Link>
          );
        }
        return (
          <a href={href} {...rest}>
            {children}
          </a>
        );
      },
    }),
    [citedArticlesBySlug]
  );
  const analysisWidgets = isAssistant
    ? (message.widgets ?? []).filter(
        (w) => w.type !== "dataset-card" && w.type !== "imagery-card"
      )
    : [];
  const context = isUser ? message.context : undefined;
  const hasContext =
    !!context &&
    ((context.areas?.length ?? 0) > 0 ||
      (context.datasets?.length ?? 0) > 0 ||
      !!context.daterange);
  const showFooter =
    !isUser &&
    !isAreaCard &&
    !isError &&
    !isWarning &&
    !isStopped &&
    !isFirst &&
    !message.suppressFooter &&
    (!isConsecutive || analysisWidgets.length > 0 || isLast);

  if (isSystem) {
    return (
      <Box
        mb={4}
        css={{
          "& p": { fontSize: "12px", lineHeight: "1.5" },
          "& p:first-of-type > strong": {
            display: "block",
            fontSize: "16px",
            fontWeight: "500",
            color: "fg.link",
            lineHeight: "1.5",
            marginBottom: "8px",
          },
          "& > p:not(:last-of-type)": { marginBottom: "8px" },
          "& a": {
            textDecoration: "underline",
            color: "fg.link",
          },
        }}
      >
        <Markdown remarkPlugins={[remarkBreaks]}>{t("chat.welcome")}</Markdown>
      </Box>
    );
  }

  if (isAreaCard && message.aoiSelection) {
    return (
      <Box my={2} width="100%">
        <AreaCard aoiSelection={message.aoiSelection} />
      </Box>
    );
  }

  if (message.type === "dashboard-card" && message.dashboardId) {
    return (
      <Box my={2} width="100%">
        <DashboardChatCard
          dashboardId={message.dashboardId}
          dashboardName={message.dashboardName}
        />
      </Box>
    );
  }

  if (message.type === "nudge" && message.nudge) {
    return (
      <Box my={2}>
        <ChatNudge nudge={message.nudge} />
      </Box>
    );
  }

  if (message.type === "analyse-nudge" && message.analyseSuggestion) {
    // An accepted nudge is a past choice — leave a larger gap below it so a new
    // nudge block (for another area) reads as separate from it.
    return (
      <Box mt={2} mb={message.analyseSuggestion.accepted ? 6 : 2}>
        <AnalyseNudge
          messageId={message.id}
          suggestion={message.analyseSuggestion}
        />
      </Box>
    );
  }

  if (
    message.type === "view-analysis-nudge" &&
    message.viewAnalysisSuggestion
  ) {
    return (
      <Box
        mt={2}
        mb={message.viewAnalysisSuggestion.accepted ? 6 : 2}
        {...tourAnchor(TOUR_ANCHORS.viewAnalysisNudge)}
      >
        <ViewAnalysisNudge
          messageId={message.id}
          suggestion={message.viewAnalysisSuggestion}
        />
      </Box>
    );
  }

  if (
    message.type === "create-dashboard-nudge" &&
    message.createDashboardSuggestion
  ) {
    return (
      <Box mt={2} mb={2}>
        <CreateDashboardNudge suggestion={message.createDashboardSuggestion} />
      </Box>
    );
  }

  // Front door: the in-chat profile card and the later banner leading to it
  // (client-only, never replayed).
  if (message.type === "profile-prompt") {
    return (
      <Box my={2}>
        <ProfilePromptMessage messageId={message.id} />
      </Box>
    );
  }

  if (message.type === "profile-nudge") {
    return (
      <Box my={2}>
        <ProfileNudgeMessage messageId={message.id} />
      </Box>
    );
  }

  // For widget messages, render them in a full-width container
  if (isWidget && message.widgets) {
    return message.widgets.map((widget, idx) => (
      <Box
        my={4}
        key={`${widget.title} ${message.id}`}
        id={`widget-${message.id}-${idx}`}
        scrollMarginTop="32px"
      >
        <WidgetMessage widget={widget} />
      </Box>
    ));
  }

  return (
    <Box
      ref={bubbleRef}
      display="flex"
      justifyContent={isUser ? "flex-end" : "flex-start"}
      mb={isConsecutive || message.suppressFooter ? 1 : 4}
      // Driven by the isFirst prop rather than a :first-child selector so the
      // PinnedPrompt overlay (rendered as the list's first child) can't
      // disturb the spacing.
      mt={isFirst ? { base: 3, md: 6 } : undefined}
    >
      <Box
        display="flex"
        flexDir="column"
        alignItems={isUser ? "flex-end" : "flex-start"}
        w={isUser ? "fit-content" : "100%"}
        maxW={isUser ? "80%" : "none"}
        bg={
          isError
            ? "red.50"
            : isStopped
              ? "gray.50"
              : isWarning
                ? "white"
                : isUser
                  ? "primary.100"
                  : "transparent"
        }
        color={isError ? "red.800" : isStopped || isWarning ? "fg.muted" : "fg"}
        fontSize={isWarning ? "xs" : undefined}
        fontStyle={isWarning ? "italic" : undefined}
        px={isUser || isError || isWarning || isStopped ? 4 : 0}
        py={isUser || isError || isWarning || isStopped ? 3 : 0}
        borderRadius="lg"
        borderBottomRightRadius={isUser ? "sm" : "lg"}
        borderBottomLeftRadius={isUser ? "lg" : "sm"}
        border={isError || isWarning || isStopped ? "1px solid" : "none"}
        borderColor={
          isError
            ? "red.200"
            : isWarning || isStopped
              ? "gray.200"
              : "transparent"
        }
      >
        {hasContext && context && (
          <Flex gap="2" wrap="wrap" mb="1">
            <Flex gap="1" fontSize="xs" color="fg.muted">
              <ArrowBendDownRightIcon /> Context:
            </Flex>
            {context.datasets?.map((name) => (
              <ContextTag
                key={`ds-${name}`}
                contextType="layer"
                content={name}
              />
            ))}
            {context.areas?.map((name) => (
              <ContextTag
                key={`area-${name}`}
                contextType="area"
                content={name}
              />
            ))}
            {context.daterange && (
              <ContextTag
                contextType="date"
                content={`${context.daterange.start_date} — ${context.daterange.end_date}`}
              />
            )}
          </Flex>
        )}
        {isError ? (
          <Flex alignItems="center" gap="2">
            <WarningIcon weight="fill" color="red" />
            <Box
              css={{
                "& > p:not(:last-of-type)": { mb: 2 },
                "& > h1, & > h2, & > h3, & > h4, & > h5, & > h6": {
                  borderBottom: "1px solid",
                  borderColor: "bg.muted",
                  pb: 2,
                },
              }}
            >
              <Markdown remarkPlugins={[remarkBreaks]}>
                {message.message}
              </Markdown>
            </Box>
          </Flex>
        ) : isWarning ? (
          <Flex alignItems="center" gap="2">
            <WarningIcon />
            <Box>{message.message}</Box>
          </Flex>
        ) : isStopped ? (
          <Flex alignItems="center" gap="2">
            <InfoIcon weight="regular" />
            <Box>{message.message}</Box>
          </Flex>
        ) : (
          <Box
            css={{
              "& > p:not(:last-of-type)": { mb: 2 },
              "& > h1, & > h2, & > h3, & > h4, & > h5, & > h6": {
                borderBottom: "1px solid",
                borderColor: "bg.muted",
                pb: 2,
              },
              "& a:not([data-citation])": {
                textDecoration: "underline",
                color: "primary.solid",
                transition: "all 0.24s ease",
              },
              "& a:not([data-citation]):hover": {
                opacity: 0.64,
              },
            }}
          >
            <CopySelectionTooltip enabled={!isUser}>
              <Markdown
                remarkPlugins={[remarkBreaks]}
                components={markdownComponents}
              >
                {message.message}
              </Markdown>
            </CopySelectionTooltip>
          </Box>
        )}
        {analysisWidgets.length > 0 && (
          <Flex direction="column" gap="2" mt="2" w="100%">
            {analysisWidgets.map((widget, idx) => (
              <AnalysisCard
                key={`${message.id}-analysis-${idx}`}
                widget={widget}
                timestamp={message.timestamp}
              />
            ))}
          </Flex>
        )}
        {citedArticleRefs.length > 0 && (
          <BlogCitationsList refs={citedArticleRefs} />
        )}
        {showFooter && (
          <Flex
            alignItems="center"
            w="full"
            justifyContent="space-between"
            gap="2"
            transition="all 0.32s ease-in-out"
            opacity={0.5}
            _hover={{ opacity: 1 }}
          >
            <Flex
              fontSize="xs"
              color="fg.muted"
              gap="2"
              textAlign={isUser ? "right" : "left"}
            >
              <LclLogo width={11} avatarOnly />
              {formattedTimestamp}
            </Flex>
            <Flex>
              <Tooltip
                content={
                  clipboard.copied
                    ? "Response copied to clipboard"
                    : "Copy response"
                }
              >
                <IconButton
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    clipboard.copy();
                  }}
                >
                  {clipboard.copied ? <CheckIcon /> : <CopyIcon />}
                </IconButton>
              </Tooltip>
              <Tooltip content="Good response">
                <IconButton
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    rateMessage(1);
                  }}
                  disabled={isRating || !message.traceId}
                >
                  <ThumbsUpIcon />
                </IconButton>
              </Tooltip>
              <Popover.Root
                open={feedbackOpen}
                onOpenChange={(e) => setFeedbackOpen(e.open)}
                positioning={{ placement: "bottom-end" }}
              >
                <Tooltip content="Bad response">
                  <Box display="inline-block">
                    <Popover.Trigger asChild>
                      <IconButton
                        variant="ghost"
                        size="xs"
                        disabled={isRating || !message.traceId}
                        onClick={async () => {
                          await rateMessage(-1);
                          setFeedbackOpen(true);
                        }}
                      >
                        <ThumbsDownIcon />
                      </IconButton>
                    </Popover.Trigger>
                  </Box>
                </Tooltip>
                <Portal>
                  <Popover.Positioner>
                    <Popover.Content>
                      <Popover.Body>
                        <Textarea
                          value={feedbackText}
                          onChange={(e) => setFeedbackText(e.target.value)}
                          placeholder="Tell us what went wrong (optional)"
                          size="sm"
                          rows={3}
                        />
                        <HStack justify="flex-end" mt="2" gap="2">
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => {
                              setFeedbackOpen(false);
                              setFeedbackText("");
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="xs"
                            disabled={isRating}
                            colorPalette="primary"
                            onClick={submitFeedback}
                          >
                            Send feedback
                          </Button>
                        </HStack>
                      </Popover.Body>
                      <Popover.CloseTrigger />
                    </Popover.Content>
                  </Popover.Positioner>
                </Portal>
              </Popover.Root>
            </Flex>
          </Flex>
        )}
      </Box>
    </Box>
  );
}

export default MessageBubble;
