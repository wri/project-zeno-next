import { useCallback, useEffect, useState } from "react";
import { useRouter } from "@/src/shared/lib/router";
import {
  Box,
  Button,
  Container,
  Flex,
  Heading,
  Text,
  Badge,
  Textarea,
  Spinner,
} from "@chakra-ui/react";
import {
  ArrowsClockwiseIcon,
  CaretRightIcon,
  QuestionIcon,
} from "@phosphor-icons/react";
import { Tooltip } from "@/src/shared/ui/tooltip-basic";
import GlobalHeader from "../../../components/GlobalHeader";
import SystemBanner from "../../../components/SystemBanner";

type PromptMarqueeProps = {
  prompts: string[];
  promptIndex: number;
  setPromptIndex: React.Dispatch<React.SetStateAction<number>>;
};

export default function LandingHero({
  prompts,
  promptIndex,
  setPromptIndex,
}: PromptMarqueeProps) {
  const router = useRouter();
  const [promptTimer, setPromptTimer] = useState(10);
  const [animationKey, setAnimationKey] = useState(0);
  const [inputValue, setInputValue] = useState("");
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [ready, setReady] = useState(false);
  const [sendingPrompt, setSendingPrompt] = useState(false);
  const hasPrompts = prompts.length > 0;
  const activePrompt = hasPrompts ? prompts[promptIndex] : "";

  const advancePrompt = useCallback(() => {
    if (!hasPrompts) return;
    setPromptIndex((idx) => (idx + 1) % prompts.length);
  }, [hasPrompts, prompts.length, setPromptIndex]);

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    setSendingPrompt(false);
  }, []);

  useEffect(() => {
    if (!ready || isInputFocused || inputValue.length > 0 || sendingPrompt)
      return; // Pause timer if typing or sendingPrompt
    const interval = setInterval(() => {
      setPromptTimer((prev) => (prev > 1 ? prev - 1 : 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [
    prompts.length,
    setPromptIndex,
    isInputFocused,
    inputValue,
    sendingPrompt,
    advancePrompt,
    ready,
  ]);

  useEffect(() => {
    if (!ready || isInputFocused || inputValue.length > 0 || sendingPrompt)
      return;
    if (promptTimer !== 1) return;
    advancePrompt();
    setAnimationKey((k) => k + 1);
    setPromptTimer(10);
  }, [
    ready,
    isInputFocused,
    inputValue,
    sendingPrompt,
    promptTimer,
    advancePrompt,
  ]);
  // Measure the width of one set of prompts after render

  const LANDING_PAGE_VERSION = import.meta.env.NEXT_PUBLIC_LANDING_PAGE_VERSION;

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

  const submitPrompt = async () => {
    if (sendingPrompt) return;
    setSendingPrompt(true);
    const message = inputValue.trim() || activePrompt;
    localStorage.setItem("bypassWelcomeModal", "true");
    const encodedMessage = encodeURI(message);
    router.push(`/app?prompt=${encodedMessage}`);
  };

  return (
    <Box
      position="relative"
      top="0"
      left="0"
      zIndex="10"
      height="100%"
      overflow="hidden"
      width="100%"
      bg="hsla(225, 52%, 11%, 1)"
      backgroundImage="radial-gradient(circle at 80% 80%, hsl(225deg 70% 15%) 0%, hsl(224deg 65% 11%) 50%)"
    >
      <GlobalHeader />
      {/* Rebrand announcement — full-width, not dismissible on the landing page */}
      <Box position="relative" zIndex={10}>
        <SystemBanner />
      </Box>
      <Box
        width="100%"
        height="100%"
        bg="#0D1429"
        position="absolute"
        top={28}
        zIndex="0"
        pointerEvents="none"
        css={{
          "& > video": {
            height: "100%",
            width: "100%",
            objectFit: "cover",
            objectPosition: "top",
          },
        }}
      >
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          poster="/landing-hero-poster.jpg"
        >
          <source src={"/landing-hero-bg.webm"} type="video/webm" />
          <source src={"/landing-hero-bg.mp4"} type="video/mp4" />
        </video>
      </Box>
      {/* Hero Container */}
      <Box
        py="20"
        pt={{ base: 14, md: 24 }}
        pb={{ base: 24, md: 32 }}
        zIndex="10"
        minH={{ base: "none", xl: "45vh" }}
      >
        <Container
          px={{ base: 6, md: 0 }}
          display="flex"
          flexDirection="column"
          gap={{ base: 8, md: 10 }}
        >
          <Container
            textAlign="center"
            maxW="2xl"
            color="fg.inverted"
            px={0}
            display="flex"
            flexDirection="column"
            gap="2"
          >
            <Heading
              size={{ base: "3xl", md: "5xl" }}
              textShadow="2px 2px 5px hsla(225, 52%, 11%, 0.75)"
              color="fg.inverted"
              mb={0}
            >
              Tackle nature&rsquo;s toughest monitoring challenges
            </Heading>
            <Text
              fontSize="lg"
              textShadow="2px 2px 5px hsla(225, 52%, 11%, 0.75)"
            >
              Global Nature Watch Horizon is an open, AI-powered system that
              transforms cutting-edge land monitoring data into intelligence for
              understanding Earth&rsquo;s landscapes. Explore the preview and
              help shape the future of land monitoring.
            </Text>
          </Container>
          <Container
            maxW="2xl"
            px={0}
            display="flex"
            flexDirection="column"
            gap="3"
          >
            {(LANDING_PAGE_VERSION === "public" ||
              LANDING_PAGE_VERSION === "limited") && (
              <Box rounded="xl" bg="bg" p="4" zIndex="10">
                <Textarea
                  key={
                    !isInputFocused && inputValue === ""
                      ? promptIndex
                      : undefined
                  }
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onFocus={() => setIsInputFocused(true)}
                  onBlur={() => setIsInputFocused(false)}
                  onKeyDown={handleKeyDown}
                  p="0"
                  outline="none"
                  borderWidth="0"
                  size="lg"
                  placeholder={activePrompt}
                  animationName="slide-from-bottom, fade-in"
                  animationDuration="0.32s"
                  animationTimingFunction="ease-in-out"
                  _focusWithin={{
                    animationPlayState: "paused",
                  }}
                  aria-label="Ask a question..."
                  minH="20px"
                  autoresize
                  maxH="3lh"
                  border="none"
                  color={sendingPrompt ? "fg.subtle" : "fg"}
                  _placeholder={{ color: sendingPrompt ? "fg.subtle" : "fg" }}
                  disabled={sendingPrompt}
                  _disabled={{ opacity: 1 }}
                  _focus={{ outline: "none", boxShadow: "none" }}
                />
                <Flex justifyContent="space-between" mt="4" gap={4}>
                  <Flex gap="2" alignItems="flex-start" flexDirection="column">
                    <Button
                      key={animationKey}
                      variant="outline"
                      rounded="lg"
                      _after={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        left: 0,
                        right: 0,
                        content: "''",
                        zIndex: -1,
                        width: "10%",
                        height: "100%",
                        bg: "secondary.100",
                        animation: ready ? "fillWidth" : "none",
                        animationPlayState:
                          isInputFocused ||
                          inputValue.length > 0 ||
                          sendingPrompt
                            ? "paused"
                            : "running",
                      }}
                      onClick={() => {
                        setPromptTimer(10);
                        advancePrompt();
                        setAnimationKey((k) => k + 1);
                      }}
                    >
                      <ArrowsClockwiseIcon />
                      New Suggestion
                    </Button>
                    <Text fontSize="xs" color="fg.subtle">
                      Automatically updating in {promptTimer}s
                    </Text>
                  </Flex>
                  <Button
                    variant="solid"
                    colorPalette="primary"
                    rounded="lg"
                    onClick={submitPrompt}
                    title="Submit prompt to assistant and go to application"
                    disabled={sendingPrompt}
                  >
                    {sendingPrompt ? <Spinner size="sm" mr={2} /> : null}
                    {sendingPrompt ? "Sending" : "Go"}
                    <CaretRightIcon weight="bold" />
                  </Button>
                </Flex>
              </Box>
            )}
            <Box
              display="flex"
              flexWrap="wrap"
              bg="neutral.950/40"
              justifyContent="space-between"
              alignItems={{ base: "flex-start", md: "center" }}
              gap={2}
              rounded="md"
              backdropFilter="blur(4px)"
              fontSize="xs"
              color="fg.inverted"
              zIndex="10"
              px="2"
              py="1"
            >
              <Text>
                <Badge size="xs" fontSize="8px" rounded="4px" mr="1">
                  PREVIEW
                </Badge>
                Global Nature Watch Horizon is
                {LANDING_PAGE_VERSION === "closed"
                  ? " in closed preview."
                  : LANDING_PAGE_VERSION === "limited"
                    ? " in limited preview."
                    : " in preview."}
              </Text>
              <Tooltip
                openDelay={100}
                closeDelay={300}
                content="This is an early version of Global Nature Watch. Our agent may make mistakes and some features are still in development. Your usage and feedback will help us enhance it!"
              >
                <Box
                  color="fg.inverted"
                  textDecoration="underline"
                  textDecorationStyle="dotted"
                  cursor="pointer"
                  display="flex"
                  gap="1"
                  alignItems="center"
                >
                  <QuestionIcon />
                  What does preview mean?
                </Box>
              </Tooltip>
            </Box>
          </Container>
        </Container>
      </Box>
    </Box>
  );
}
