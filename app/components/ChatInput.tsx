import { useEffect, useRef, useState } from "react";
import {
  Button,
  Flex,
  Textarea,
  useBreakpointValue,
  useDisclosure,
  Dialog,
  Text,
  Portal,
} from "@chakra-ui/react";
import {
  ArrowBendRightUpIcon,
  ChartLineIcon,
  LightningIcon,
  MicrophoneIcon,
  StopIcon,
} from "@phosphor-icons/react";
import { format } from "date-fns";
import useChatStore from "@/app/store/chatStore";
import ContextButton, {
  ChatContextType,
  PanelToggleButton,
} from "@/src/shared/ui/ContextButton";
import ContextTag from "@/src/shared/ui/ContextTag";
import ContextMenu from "./ContextMenu";
import VoiceListeningPanel from "./voice/VoiceListeningPanel";
import VoiceErrorPanel from "./voice/VoiceErrorPanel";
import useMapStore from "../store/mapStore";
import { isAreaLayer } from "../store/layerManagerSlice";
import useSidebarStore from "../store/sidebarStore";
import useSpeechInput from "../hooks/useSpeechInput";
import usePrefersReducedMotion from "@/src/shared/lib/hooks/use-prefers-reduced-motion";
import { speechLangForLocale } from "../utils/speechLang";
import { useFeatureFlag } from "@/src/shared/lib/feature-flags";
import {
  ZapBarActions,
  submitZap,
  useZapBusy,
  useZapMode,
  useZapPanelStore,
  useZapStore,
  ZAP_ICON_BAR_PX,
} from "@/src/features/zap";
import { useLocale, useTranslation } from "@/src/shared/lib/i18n";
import { useRouter, usePathname } from "@/src/shared/lib/router";
import {
  firstMessageRedirectPath,
  isAppRoute,
  isDashboardDetailRoute,
} from "../utils/threadNavigation";

export default function ChatInput({
  isChatDisabled,
  bordered,
  onAfterSend,
}: {
  isChatDisabled?: boolean;
  /** Render the input box as a standalone rounded card (conversation panel) */
  bordered?: boolean;
  /** Called immediately before sending, e.g. to expand a collapsed panel */
  onAfterSend?: () => void;
}) {
  const [inputValue, setInputValue] = useState("");
  const [contextModalOpen, setContextModalOpen] = useState(false);
  const [selectedContextType, setSelectedContextType] =
    useState<ChatContextType | null>(null);

  const router = useRouter();
  const pathname = usePathname();

  // Hooks for responsive modal behavior
  const isMobile = useBreakpointValue({ base: true, md: false });
  const {
    open: inputModalOpen,
    onOpen: onInputModalOpen,
    onClose: onInputModalClose,
  } = useDisclosure();

  const [focusEl, setFocusEl] = useState<HTMLTextAreaElement | null>(null);

  const {
    sendMessage,
    isLoading,
    cancelRequest,
    abortController,
    messages,
    dateRange,
    clearDateRange,
    excludeLayerFromContext,
  } = useChatStore();
  const { layers } = useMapStore();
  const {
    dataCatalogOpen,
    toggleDataCatalog,
    areasPanelOpen,
    toggleAreasPanel,
    insightsPanelOpen,
    toggleInsightsPanel,
  } = useSidebarStore();

  // Zap mode: the prompt goes to the zap planner, not the agent. On the map
  // and on a dashboard that the user owns.
  const {
    available: zapAvailable,
    active: zapMode,
    dashboardId: zapDashboardId,
  } = useZapMode();
  const zapBusy = useZapBusy(zapDashboardId);
  // Text that is not sent yet keeps the zap bar open.
  const zapDraft = zapMode && inputValue.trim() !== "";
  // The collapsed bar shows only the zap icon: hide the text next to it.
  const zapCollapsed = useZapPanelStore(
    (s) => zapMode && s.barWidthPx === ZAP_ICON_BAR_PX
  );
  useEffect(() => {
    useZapPanelStore.getState().setDraft(zapDraft);
  }, [zapDraft]);
  const toggleZap = () => {
    useZapStore.getState().setMode(zapMode ? "chat" : "zap");
    // The zap panel lives in the compact chat panel.
    if (!zapMode) useSidebarStore.getState().setChatFullSize(false);
  };

  const excludedLayerIds = useChatStore((s) => s.excludedContextLayerIds);
  const excludedSet = new Set(excludedLayerIds);

  // Voice dictation, gated behind the `ff=voice` hidden-feature flag while it's
  // still being rolled out. `speech` is null when the browser lacks the Web
  // Speech API, in which case the mic control is not rendered. The committed
  // transcript is appended to whatever is already typed, so we snapshot that
  // text when a session starts. The Web Speech API can't detect the spoken
  // language, so it follows the resolved UI locale, with an in-listening
  // override menu.
  const voiceInputEnabled = useFeatureFlag("voice");
  const { t } = useTranslation();
  const locale = useLocale();
  const prefersReducedMotion = usePrefersReducedMotion();
  const dictationBaseRef = useRef("");
  const speech = useSpeechInput({
    initialLang: speechLangForLocale(locale, navigator.languages ?? []),
    onStart: () => {
      dictationBaseRef.current = inputValue.trim()
        ? `${inputValue.trim()} `
        : "";
    },
    onCommit: (transcript) =>
      setInputValue(dictationBaseRef.current + transcript),
  });

  // Pills reflect layers/dates active in chat context. Dismissing a pill
  // removes it from context only; the map layer stays visible.
  const datasetPillLayers = layers.filter(
    (l) =>
      typeof l.datasetId === "number" &&
      !l.parentLayerId &&
      !excludedSet.has(l.id)
  );
  const areaPillLayers = layers.filter(
    (l) => l.visible && isAreaLayer(l) && !excludedSet.has(l.id)
  );

  const openContextMenu = (type: ChatContextType) => {
    setSelectedContextType(type);
    setContextModalOpen(true);
  };

  const openLayerPicker = () => {
    if (isMobile) {
      openContextMenu("layer");
      return;
    }
    toggleDataCatalog();
  };

  const openAreaPicker = () => {
    if (isMobile) {
      openContextMenu("area");
      return;
    }
    toggleAreasPanel();
  };

  // Insights is a desktop-only exploration panel (no mobile context-modal
  // equivalent), so its toggle button is hidden on mobile.
  const openInsightsPanel = () => toggleInsightsPanel();

  const handleContextModalOpenChange = (e: { open: boolean }) => {
    setContextModalOpen(e.open);
    if (!e.open) setSelectedContextType(null);
  };

  const submitPrompt = async () => {
    if (zapMode) {
      if (!inputValue.trim() || zapBusy) return;
      const prompt = inputValue.trim();
      setInputValue("");
      await submitZap(prompt, zapDashboardId);
      return;
    }
    if (!inputValue.trim() || isLoading) return;

    const message = inputValue.trim();
    setInputValue("");
    onAfterSend?.();

    // Close the modal on mobile after sending a message
    if (isMobile) {
      onInputModalClose();
    }

    const result = await sendMessage(message);
    if (result.isNew) {
      const redirect = firstMessageRedirectPath(
        pathname,
        result.id,
        window.location.search
      );
      if (redirect) router.replace(redirect);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Submit on Enter (without Shift) or Command+Enter
    if (
      (e.key === "Enter" && !e.shiftKey && !e.metaKey) ||
      (e.key === "Enter" && e.metaKey)
    ) {
      e.preventDefault(); // Prevents newline
      submitPrompt();
    }
    // If Shift+Enter, do nothing: allow newline
  };

  const disabled = zapMode ? zapBusy : isLoading || isChatDisabled;
  // The abortController is the authoritative signal that a cancellable chat
  // request is in flight: sendMessage sets it before fetching and nulls it in
  // its finally, and nothing else touches it. We deliberately do NOT gate on
  // isLoading, which is an overloaded flag also set during thread loading (not
  // cancellable) and whose meaning could drift in the future.
  const canCancelRequest = abortController !== null && !zapMode;
  const hasNudge = messages.at(-1)?.type === "nudge";
  const hasConversation = messages.some(
    (m) => m.type === "user" || m.type === "assistant"
  );
  // Zap mode has its own hints: it plans changes, it does not answer.
  const message = zapMode
    ? zapDashboardId
      ? "Ask for an addition to this dashboard…"
      : "Ask for data on the map…"
    : t(
        isLoading
          ? "chat.input.sending"
          : hasNudge
            ? "chat.input.placeholder.nudge"
            : hasConversation
              ? "chat.input.placeholder.followUp"
              : "chat.input.placeholder.start"
      );

  const isButtonDisabled = disabled || !inputValue?.trim();
  // Zap mode reads the map itself, so the context chips are hidden.
  const hasPills =
    !zapMode &&
    (datasetPillLayers.length > 0 || areaPillLayers.length > 0 || !!dateRange);

  const zapToggle = zapAvailable && !bordered && (
    <Button
      p="0"
      size="xs"
      w="8"
      h="8"
      flexShrink={0}
      variant={zapMode ? "solid" : "outline"}
      colorPalette={zapMode ? "primary" : undefined}
      borderRadius="sm"
      borderWidth="1px"
      borderColor={zapMode ? "primary.solid" : "#E0E2E5"}
      onClick={toggleZap}
      aria-pressed={zapMode}
      aria-label="Zap mode"
      title={
        zapMode
          ? "Back to the conversation"
          : zapDashboardId
            ? "Zap: straight to this dashboard, no conversation"
            : "Zap: straight to the map, no conversation"
      }
    >
      <LightningIcon weight={zapMode ? "fill" : "regular"} />
    </Button>
  );

  const sendButton = (
    <Button
      p="0"
      borderRadius="full"
      variant="solid"
      colorPalette="primary"
      _disabled={{
        opacity: 0.36,
      }}
      type="button"
      size="xs"
      aria-label={t("chat.input.send")}
      onClick={submitPrompt}
      disabled={isButtonDisabled}
    >
      <ArrowBendRightUpIcon weight="bold" />
    </Button>
  );

  // The core UI of the chat input is defined here so it can be reused
  // for both the desktop view and within the mobile modal.
  const chatInputUI = (
    <Flex
      flexDir="column"
      position="relative"
      m={0}
      p={4}
      bg={bordered ? "#F4F5F6" : "gray.100"}
      borderWidth={bordered ? "1px" : 0}
      borderColor={bordered ? "#E0E2E5" : undefined}
      borderRadius={bordered ? "sm" : undefined}
      className="group"
      transition="all 0.32s ease-in-out"
      _focusWithin={
        bordered
          ? { borderColor: "primary.focusRing", outline: "none" }
          : undefined
      }
    >
      {hasPills && (
        <Flex gap={1} wrap="wrap" mb={1}>
          {datasetPillLayers.map((l) => (
            <ContextTag
              key={l.id}
              contextType="layer"
              content={l.name}
              onClose={() => excludeLayerFromContext(l.id)}
              closeable
            />
          ))}
          {areaPillLayers.map((l) => (
            <ContextTag
              key={l.id}
              contextType="area"
              content={l.selectionName ?? l.name}
              onClose={() => excludeLayerFromContext(l.id)}
              closeable
            />
          ))}
          {dateRange && (
            <ContextTag
              contextType="date"
              content={`${format(dateRange.start, "yyyy-MM-dd")} — ${format(
                dateRange.end,
                "yyyy-MM-dd"
              )}`}
              onClose={clearDateRange}
              closeable
            />
          )}
        </Flex>
      )}
      {zapMode ? (
        // Zap mode: one row — toggle, one-line prompt, send.
        <Flex align="center" gap="2">
          {zapToggle}
          <Textarea
            ref={setFocusEl}
            aria-label="Zap prompt"
            placeholder={message}
            fontSize={{ base: "md", md: "sm" }}
            rows={1}
            minH="20px"
            h="20px"
            resize="none"
            whiteSpace="nowrap"
            overflow="hidden"
            border="none"
            p={0}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            opacity={zapCollapsed ? 0 : 1}
            transition="opacity 0.15s ease-in-out"
            _disabled={{ opacity: zapCollapsed ? 0 : 1 }}
            _focus={{ outline: "none", boxShadow: "none" }}
            _placeholder={{ color: disabled ? "gray.400" : "gray.600" }}
          />
          <ZapBarActions dashboardId={zapDashboardId} />
          {sendButton}
        </Flex>
      ) : voiceInputEnabled && speech && speech.phase === "listening" ? (
        <VoiceListeningPanel
          seconds={speech.seconds}
          committed={speech.committed}
          interim={speech.interim}
          lang={speech.lang}
          onLangChange={speech.setLang}
          onStop={speech.stop}
          reducedMotion={prefersReducedMotion}
        />
      ) : voiceInputEnabled &&
        speech &&
        speech.phase === "error" &&
        speech.errorType ? (
        <VoiceErrorPanel
          errorType={speech.errorType}
          onRetry={speech.retry}
          onDismiss={speech.dismissError}
          reducedMotion={prefersReducedMotion}
        />
      ) : (
        <>
          <Textarea
            ref={setFocusEl}
            aria-label={t("chat.input.label")}
            placeholder={message}
            // 16px on mobile — iOS Safari auto-zooms focused inputs below 16px.
            fontSize={{ base: "md", md: "sm" }}
            minH="20px"
            autoresize
            maxH="10lh"
            border="none"
            p={0}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            _disabled={{ opacity: 1 }}
            _focus={{ outline: "none", boxShadow: "none" }}
            _placeholder={{ color: disabled ? "gray.400" : "gray.600" }}
          />
          <Flex justifyContent="space-between" alignItems="center" w="full">
            <Flex gap="2">
              {zapToggle}
              {/* The pickers these open (catalog / areas panels) only exist in
                  the map layout — hide them on other surfaces (dashboards). */}
              {isAppRoute(pathname) && (
                <>
                  <ContextButton
                    contextType="layer"
                    onClick={openLayerPicker}
                    disabled={disabled}
                    active={dataCatalogOpen}
                  />
                  <ContextButton
                    contextType="area"
                    onClick={openAreaPicker}
                    disabled={disabled}
                    active={areasPanelOpen}
                  />
                </>
              )}
              {/* The Analyses pane is mounted on the map and on a dashboard's
                  detail page, so its opener shows on both (unlike the map-only
                  pickers above). */}
              {(isAppRoute(pathname) || isDashboardDetailRoute(pathname)) &&
                !isMobile && (
                  <PanelToggleButton
                    icon={<ChartLineIcon />}
                    label={t("chat.input.analyses")}
                    onClick={openInsightsPanel}
                    disabled={disabled}
                    active={insightsPanelOpen}
                  />
                )}
            </Flex>
            <Flex gap="2" ml="auto" alignItems="center">
              {voiceInputEnabled && speech && (
                <Button
                  p="0"
                  borderRadius="full"
                  variant="outline"
                  bg="white"
                  borderColor="#E0E2E5"
                  color="gray.700"
                  type="button"
                  size="xs"
                  aria-label={t("chat.input.startVoice")}
                  title={t("chat.input.startVoice")}
                  onClick={speech.start}
                  disabled={disabled}
                >
                  <MicrophoneIcon />
                </Button>
              )}
              {canCancelRequest ? (
                <Button
                  p="0"
                  borderRadius="full"
                  variant="solid"
                  colorPalette="primary"
                  type="button"
                  size="xs"
                  aria-label={t("chat.input.cancel")}
                  onClick={cancelRequest}
                  title={t("chat.input.cancel")}
                >
                  <StopIcon weight="fill" />
                </Button>
              ) : (
                sendButton
              )}
            </Flex>
          </Flex>
        </>
      )}
    </Flex>
  );

  const contextMenu = selectedContextType && (
    <Portal>
      <ContextMenu
        contextType={selectedContextType}
        open={contextModalOpen}
        onOpenChange={handleContextModalOpenChange}
      />
    </Portal>
  );

  // For desktop, return the UI directly.
  if (!isMobile) {
    return (
      <>
        {chatInputUI}
        {contextMenu}
      </>
    );
  }

  // For mobile, return a trigger and a modal containing the UI.
  return (
    <>
      {/* Mobile Trigger Bar */}
      <Flex
        onClick={onInputModalOpen}
        flexDir="column"
        align="flex-start"
        justifyContent="space-between"
        m={0}
        p={3}
        bg="gray.100"
        maxH="7rem"
        overflowY="auto"
        borderTopWidth="1px"
        borderColor="gray.300"
        cursor="pointer"
        position="relative"
        borderRadius="lg"
        borderWidth="1px"
        className="group"
        transition="all 0.32s ease-in-out"
        _active={{
          borderColor: "primary.focusRing",
        }}
        _focusWithin={{
          borderColor: "primary.focusRing",
        }}
      >
        <Text
          fontSize="sm"
          color={inputValue ? "fg" : "fg.subtle"}
          wordBreak="break-word"
        >
          {inputValue || message}
        </Text>
        <Flex justifyContent="space-between" alignItems="center" w="full">
          <Flex gap="2">
            <ContextButton
              contextType="layer"
              onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
                e.stopPropagation();
                openLayerPicker();
              }}
              disabled={disabled}
              active={
                isMobile
                  ? contextModalOpen && selectedContextType === "layer"
                  : dataCatalogOpen
              }
            />
            <ContextButton
              contextType="area"
              onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
                e.stopPropagation();
                openAreaPicker();
              }}
              disabled={disabled}
              active={
                isMobile
                  ? contextModalOpen && selectedContextType === "area"
                  : areasPanelOpen
              }
            />
          </Flex>
          {canCancelRequest ? (
            <Button
              p={0}
              flexShrink={0}
              colorPalette="primary"
              title={t("chat.input.cancel")}
              aria-label={t("chat.input.cancel")}
              ml="auto"
              borderRadius="full"
              variant="solid"
              type="button"
              size="xs"
              onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
                e.stopPropagation();
                cancelRequest();
              }}
            >
              <StopIcon weight="fill" />
            </Button>
          ) : (
            <Button
              p={0}
              flexShrink={0}
              colorPalette="primary"
              title={t("chat.input.send")}
              aria-label={t("chat.input.send")}
              aria-hidden
              ml="auto"
              borderRadius="full"
              variant="solid"
              _disabled={{ opacity: 0.36, cursor: "not-allowed" }}
              type="button"
              size="xs"
              onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
                e.stopPropagation();
                submitPrompt();
              }}
              disabled={isButtonDisabled}
            >
              <ArrowBendRightUpIcon weight="bold" />
            </Button>
          )}
        </Flex>
      </Flex>
      {contextMenu}
      {/* Input Modal appears on tap when on mobile device */}
      <Dialog.Root
        open={inputModalOpen}
        onOpenChange={onInputModalClose}
        initialFocusEl={focusEl ? () => focusEl : undefined}
        placement="center"
        motionPreset="slide-in-bottom"
        scrollBehavior="inside"
      >
        <Portal>
          <Dialog.Backdrop bg="blackAlpha.400" backdropFilter="blur(2px)" />
          <Dialog.Positioner>
            <Dialog.Content
              bg="transparent"
              boxShadow="none"
              position="fixed"
              w="full"
              maxW="calc(100vw - 1rem)"
            >
              {chatInputUI}
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  );
}
