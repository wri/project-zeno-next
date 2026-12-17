import { Flex, Box } from "@chakra-ui/react";
import { AnimatePresence, motion } from "framer-motion";

import ChatInput from "./components/ChatInput";
import ChatMessages from "./components/ChatMessages";
import ChatPanelHeader from "./ChatPanelHeader";
import ChatHistoryView from "./ChatHistoryView";
import AvailablePromptsCard from "./components/AvailablePromptsCard";
import ChatPanelDisclaimer from "./ChatPanelDisclaimer";
import PromptQuotaNotice from "./PromptQuotaNotice";
import { chatPanelCardStyle } from "@/src/shared/ui/exploration-panel/chat-panel-shared";
import {
  COMPACT_CHAT_PANEL_WIDTH_PX,
  getCompactChatLeftPx,
} from "@/src/shared/lib/exploration-layout/exploration-layout";
import { usePromptQuota } from "./hooks/usePromptQuota";
import useSidebarStore from "./store/sidebarStore";
import { isAppRoute, isDashboardDetailRoute } from "./utils/threadNavigation";
import { usePathname } from "@/src/shared/lib/router";
import {
  ZapPanel,
  useZapBusy,
  useZapMode,
  useZapPanelStore,
  ZAP_ICON_BAR_PX,
} from "@/src/features/zap";
import { useState, useEffect, useRef, useCallback } from "react";

// Intentionally narrower than the full-size panel (see FULLSIZE_CHAT_PANEL_WIDTH_PX).

// The zap plan card opens and closes above the prompt bar.
const zapCardMotion = {
  initial: { opacity: 0, height: 0 },
  animate: { opacity: 1, height: "auto" },
  exit: { opacity: 0, height: 0 },
  transition: { duration: 0.22, ease: "easeInOut" },
} as const;

// Cap the scrollable message list at ~50vh per design (~440px on a 900px-tall
// viewport). The compact panel is bottom-anchored and grows upward, so when the
// preview DisclaimerPanel banner is showing (a separate top-left map overlay at
// the same left edge) we shrink the cap further so the panel never grows up far
// enough to overlap it.
const MESSAGES_MAX_VH = 0.5;
const DISCLAIMER_CLEARANCE = 12; // px of breathing room below the disclaimer

const cardStyle = {
  w: { base: "full", md: `${COMPACT_CHAT_PANEL_WIDTH_PX}px` } as const,
  ...chatPanelCardStyle,
};

interface ChatPanelCompactProps {
  onToggleSize: () => void;
}

function ChatPanelCompact({ onToggleSize }: ChatPanelCompactProps) {
  const { promptsExhausted } = usePromptQuota();
  const {
    dataCatalogOpen,
    areasPanelOpen,
    insightsPanelOpen,
    isChatCollapsed: isCollapsed,
    setChatCollapsed,
    chatHistoryOpen,
  } = useSidebarStore();
  const pathname = usePathname();
  // On the map, any of the three column panels shifts the compact chat aside.
  // On a dashboard's detail page only the Analyses (insights) pane renders, so
  // the data catalog / areas open state (which can persist from the map) must
  // not push the panel sideways there. On any other surface nothing shifts it.
  const chatLeftPx = getCompactChatLeftPx(
    isAppRoute(pathname)
      ? dataCatalogOpen || areasPanelOpen || insightsPanelOpen
      : isDashboardDetailRoute(pathname) && insightsPanelOpen
  );

  // Zap mode is a prompt bar only. The plan card shows while zap works.
  // Between requests the bar is its icon; it opens on hover or with text.
  const { active: zapMode, dashboardId: zapDashboardId } = useZapMode();
  const zapCardOpen = useZapPanelStore((s) => s.open);
  const zapBusy = useZapBusy(zapDashboardId);
  const [zapHover, setZapHover] = useState(false);
  // Text in the bar keeps it open, not the focus: the browser sends no blur
  // when the text box is disabled while zap works.
  const zapDraft = useZapPanelStore((s) => s.draft);
  const zapBarOpen = !zapMode || zapHover || zapDraft || zapBusy || zapCardOpen;
  const columnWidthPx = zapBarOpen
    ? COMPACT_CHAT_PANEL_WIDTH_PX
    : ZAP_ICON_BAR_PX;
  // The map controls follow the width of the bar.
  const zapBarPx = zapMode ? columnWidthPx : null;
  useEffect(() => {
    useSidebarStore.getState().setZapBarPx(zapBarPx);
  }, [zapBarPx]);
  useEffect(() => () => useSidebarStore.getState().setZapBarPx(null), []);
  // The browser sends no mouse events from a disabled text box, so the
  // pointer can leave the bar while zap works without a mouseleave. While
  // the bar counts as hovered, check the real hover state when the work
  // ends and on each pointer move.
  const zapColumnRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!zapHover) return;
    const check = () => {
      if (!zapColumnRef.current?.matches(":hover")) setZapHover(false);
    };
    document.addEventListener("pointermove", check);
    const timer = zapBusy || zapCardOpen ? undefined : setTimeout(check, 0);
    return () => {
      document.removeEventListener("pointermove", check);
      clearTimeout(timer);
    };
  }, [zapHover, zapBusy, zapCardOpen]);

  const topCardRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const inputCardRef = useRef<HTMLDivElement>(null);
  const [messagesMaxH, setMessagesMaxH] = useState(
    `${MESSAGES_MAX_VH * 100}vh`
  );

  // The disclaimer lives in a sibling map overlay, not in this panel's flex
  // flow, so layout can't keep them apart. Shrink the message list so the whole
  // (bottom-anchored) panel — including the header that sits above the list —
  // stays DISCLAIMER_CLEARANCE px below the disclaimer's bottom edge, capped at
  // the design 50vh.
  const recomputeMaxH = useCallback(() => {
    const messages = messagesRef.current;
    const topCard = topCardRef.current;
    if (!messages || !topCard) return;
    const cap = window.innerHeight * MESSAGES_MAX_VH;
    const messagesRect = messages.getBoundingClientRect();
    // Header + card border above the list. Constant regardless of list height,
    // so panel top = messagesRect.bottom − listHeight − headerOffset.
    const headerOffset = messagesRect.top - topCard.getBoundingClientRect().top;
    const disclaimer = document.getElementById("gnw-disclaimer-panel");
    const disclaimerVisible = !!disclaimer && disclaimer.offsetParent !== null;
    const topLimit = disclaimerVisible
      ? disclaimer.getBoundingClientRect().bottom + DISCLAIMER_CLEARANCE
      : 0;
    const available = messagesRect.bottom - headerOffset - topLimit;
    setMessagesMaxH(`${Math.round(Math.max(0, Math.min(cap, available)))}px`);
  }, []);

  useEffect(() => {
    recomputeMaxH();
    const raf = requestAnimationFrame(recomputeMaxH);
    // Input card height changes (e.g. the quota notice) shift the message
    // list's bottom edge, so re-measure when it resizes.
    const observer = new ResizeObserver(recomputeMaxH);
    if (inputCardRef.current) observer.observe(inputCardRef.current);
    window.addEventListener("resize", recomputeMaxH);
    window.addEventListener("gnw-disclaimer-shown", recomputeMaxH);
    window.addEventListener("gnw-disclaimer-dismissed", recomputeMaxH);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", recomputeMaxH);
      window.removeEventListener("gnw-disclaimer-shown", recomputeMaxH);
      window.removeEventListener("gnw-disclaimer-dismissed", recomputeMaxH);
    };
  }, [recomputeMaxH, isCollapsed, chatHistoryOpen]);

  return (
    <Flex
      flexDir="column"
      justifyContent="flex-end"
      h="100%"
      pt={2}
      pb={1}
      pl={{ base: 0, md: `${chatLeftPx}px` }}
      transition="padding-left 0.2s ease-in-out"
      pointerEvents="none"
    >
      <Flex
        flexDir="column"
        gap="0.5"
        w={{
          base: "full",
          md: `${columnWidthPx}px`,
        }}
        transition="width 0.2s ease-in-out"
        minH={0}
        pointerEvents="auto"
        ref={zapColumnRef}
        {...(zapMode && {
          onMouseEnter: () => setZapHover(true),
          onMouseLeave: () => setZapHover(false),
        })}
      >
        {zapMode ? (
          <AnimatePresence initial={false}>
            {zapCardOpen && (
              <motion.div
                key="zap"
                {...zapCardMotion}
                style={{ overflow: "hidden" }}
              >
                <Flex flexDir="column" {...cardStyle}>
                  <ZapPanel />
                </Flex>
              </motion.div>
            )}
          </AnimatePresence>
        ) : (
          <>
            {/* Top card: header + content. Base (bottom sheet): shrinkable so the
              message list scrolls within the sheet instead of clipping past its
              top edge. Desktop keeps the fixed 50vh-capped height. */}
            <Flex
              ref={topCardRef}
              flexDir="column"
              flex={{ base: "0 1 auto", md: "0 0 auto" }}
              minH={0}
              {...cardStyle}
            >
              <ChatPanelHeader isFullSize={false} onToggleSize={onToggleSize} />
              {/* Animated collapse/expand of message content */}
              <AnimatePresence initial={false}>
                {!isCollapsed && (
                  <motion.div
                    key="messages"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22, ease: "easeInOut" }}
                    style={{
                      overflow: "hidden",
                      display: "flex",
                      flexDirection: "column",
                      minHeight: 0,
                    }}
                  >
                    {/* Top padding is passed to ChatMessages instead of set on
                      this scroller — see ChatMessagesProps.pt. */}
                    <Box
                      ref={messagesRef}
                      overflowY="auto"
                      // The history list carries its own inset.
                      px={chatHistoryOpen ? 0 : 4}
                      pb={4}
                      minH={0}
                      maxH={{ base: "none", md: messagesMaxH }}
                    >
                      {chatHistoryOpen ? (
                        <ChatHistoryView />
                      ) : (
                        <ChatMessages pt={4} />
                      )}
                    </Box>
                    {/* History view: the prompt allowance takes the input's
                      place, inside this card (the input card is hidden). */}
                    {chatHistoryOpen && (
                      <Box px={4} pb={4} flexShrink={0}>
                        <AvailablePromptsCard />
                      </Box>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </Flex>
          </>
        )}

        {/* Bottom card: input — always visible in the chat view, never
            squeezed by the list. The history view swaps it for the prompt
            allowance card above. */}
        {!chatHistoryOpen && (
          <Flex
            ref={inputCardRef}
            flexDir="column"
            flexShrink={0}
            {...cardStyle}
            boxShadow="none"
            overflow="hidden"
            w="full"
          >
            {/* In zap mode the column shrinks to the icon: the input keeps its
              full width and the card clips it. */}
            <Box
              w={{
                base: "full",
                md: zapMode ? `${COMPACT_CHAT_PANEL_WIDTH_PX}px` : "full",
              }}
              flexShrink={0}
            >
              <PromptQuotaNotice px={3} pt={3} />
              <ChatInput
                isChatDisabled={promptsExhausted}
                onAfterSend={
                  isCollapsed ? () => setChatCollapsed(false) : undefined
                }
              />
            </Box>
          </Flex>
        )}
      </Flex>
      {/* Frosted-glass disclaimer — sits just below the input card. Zap
        mode is a prompt bar only, without it. */}
      {!chatHistoryOpen && !zapMode && (
        <ChatPanelDisclaimer variant="frosted" />
      )}
    </Flex>
  );
}

export default ChatPanelCompact;
