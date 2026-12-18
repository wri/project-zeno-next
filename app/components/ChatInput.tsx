import { useCallback, useRef, useState } from "react";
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
  MicrophoneIcon,
  StopIcon,
} from "@phosphor-icons/react";
import { format } from "date-fns";
import useChatStore from "@/app/store/chatStore";
import ContextButton, {
  ChatContextType,
  PanelToggleButton,
} from "@/src/shared/ui/ContextButton";
import { TOUR_ANCHORS, tourAnchor } from "@/src/shared/lib/tour-anchors";
import ContextTag from "@/src/shared/ui/ContextTag";
import ContextMenu from "./ContextMenu";
import VoiceListeningPanel from "./voice/VoiceListeningPanel";
import VoiceErrorPanel from "./voice/VoiceErrorPanel";
import LowConfidenceNote from "./voice/LowConfidenceNote";
import useMapStore from "../store/mapStore";
import { isAreaLayer } from "../store/layerManagerSlice";
import useSidebarStore from "../store/sidebarStore";
import useSpeechInput from "../hooks/useSpeechInput";
import { useDraftPrompt } from "../hooks/useDraftPrompt";
import usePrefersReducedMotion from "@/src/shared/lib/hooks/use-prefers-reduced-motion";
import { speechLangForLocale } from "../utils/speechLang";
import { useFeatureFlag } from "@/src/shared/lib/feature-flags";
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
  // Another feature (the onboarding tour) can hand us a ready-made question.
  useDraftPrompt(setInputValue);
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
  // Set when the panel that replaced the textarea closes (Cancel, Stop & use,
  // Type instead), so the textarea takes focus back as it remounts.
  const refocusRef = useRef(false);
  const textareaRef = useCallback((el: HTMLTextAreaElement | null) => {
    setFocusEl(el);
    if (el && refocusRef.current) {
      refocusRef.current = false;
      el.focus();
    }
  }, []);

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

  const excludedLayerIds = useChatStore((s) => s.excludedContextLayerIds);
  const excludedSet = new Set(excludedLayerIds);

  // Voice dictation, gated behind the `ff=voice` hidden-feature flag while it's
  // still being rolled out. `speech` is null when the browser lacks the Web
  // Speech API, in which case the mic control is not rendered. The committed
  // transcript is appended to whatever is already typed, so we snapshot that
  // text when a session starts. The Web Speech API can't detect the spoken
  // language, so it follows the language chosen on this device, else the
  // resolved UI locale, with an in-listening menu to change it.
  const voiceInputEnabled = useFeatureFlag("voice");
  const { t } = useTranslation();
  const locale = useLocale();
  const prefersReducedMotion = usePrefersReducedMotion();
  const dictationBaseRef = useRef("");
  // A transcript committed while it sounded like another language: the note
  // under the textarea, until the user edits or sends.
  const [lowConfidence, setLowConfidence] = useState<{
    draft: string;
    lang: string;
  } | null>(null);
  const [langMenuOnStart, setLangMenuOnStart] = useState(false);
  const speech = useSpeechInput({
    initialLang: speechLangForLocale(locale, navigator.languages ?? []),
    onCommit: (transcript, check) => {
      const draft = dictationBaseRef.current.trim();
      setInputValue(dictationBaseRef.current + transcript);
      setLowConfidence(check.mismatch ? { draft, lang: check.lang } : null);
    },
  });

  const startDictation = (draft: string, openLangMenu: boolean) => {
    dictationBaseRef.current = draft.trim() ? `${draft.trim()} ` : "";
    setLowConfidence(null);
    setLangMenuOnStart(openLangMenu);
    speech?.start();
  };

  // "Redo in another language": drop the doubtful transcript, then listen
  // again with the language menu open.
  const redoDictation = (draft: string) => {
    setInputValue(draft);
    startDictation(draft, true);
  };

  const closeVoicePanel = (close: () => void) => {
    refocusRef.current = true;
    close();
  };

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
    if (!inputValue.trim() || isLoading) return;

    const message = inputValue.trim();
    setInputValue("");
    setLowConfidence(null);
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

  const disabled = isLoading || isChatDisabled;
  // The abortController is the authoritative signal that a cancellable chat
  // request is in flight: sendMessage sets it before fetching and nulls it in
  // its finally, and nothing else touches it. We deliberately do NOT gate on
  // isLoading, which is an overloaded flag also set during thread loading (not
  // cancellable) and whose meaning could drift in the future.
  const canCancelRequest = abortController !== null;
  const hasNudge = messages.at(-1)?.type === "nudge";
  const hasConversation = messages.some(
    (m) => m.type === "user" || m.type === "assistant"
  );
  const message = t(
    isLoading
      ? "chat.input.sending"
      : hasNudge
        ? "chat.input.placeholder.nudge"
        : hasConversation
          ? "chat.input.placeholder.followUp"
          : "chat.input.placeholder.start"
  );

  const isButtonDisabled = disabled || !inputValue?.trim();
  const hasPills =
    datasetPillLayers.length > 0 || areaPillLayers.length > 0 || !!dateRange;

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
      {...tourAnchor(TOUR_ANCHORS.chatInput)}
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
      {voiceInputEnabled && speech && speech.phase === "listening" ? (
        <VoiceListeningPanel
          seconds={speech.seconds}
          committed={speech.committed}
          interim={speech.interim}
          lang={speech.lang}
          mismatch={speech.mismatch}
          switchedTo={speech.switchedTo}
          onLangChange={speech.setLang}
          onCancel={() => closeVoicePanel(speech.cancel)}
          onStop={() => closeVoicePanel(speech.stop)}
          reducedMotion={prefersReducedMotion}
          langMenuOpen={langMenuOnStart}
        />
      ) : voiceInputEnabled &&
        speech &&
        speech.phase === "error" &&
        speech.errorType ? (
        <VoiceErrorPanel
          errorType={speech.errorType}
          draft={inputValue.trim()}
          onRetry={speech.retry}
          onDismiss={() => closeVoicePanel(speech.dismissError)}
          reducedMotion={prefersReducedMotion}
        />
      ) : (
        <>
          <Textarea
            ref={textareaRef}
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
            onChange={(e) => {
              setInputValue(e.target.value);
              setLowConfidence(null);
            }}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            _disabled={{ opacity: 1 }}
            _focus={{ outline: "none", boxShadow: "none" }}
            _placeholder={{ color: disabled ? "gray.400" : "gray.600" }}
          />
          {lowConfidence && (
            <LowConfidenceNote
              lang={lowConfidence.lang}
              onRedo={() => redoDictation(lowConfidence.draft)}
              disabled={disabled}
            />
          )}
          <Flex justifyContent="space-between" alignItems="center" w="full">
            <Flex gap="2">
              {/* The pickers these open (catalog / areas panels) only exist in
                  the map layout — hide them on other surfaces (dashboards). */}
              {isAppRoute(pathname) && (
                <>
                  <ContextButton
                    contextType="layer"
                    {...tourAnchor(TOUR_ANCHORS.datasetsButton)}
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
                  onClick={() => startDictation(inputValue, false)}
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
