// @vitest-environment happy-dom
/**
 * Links in an assistant answer: a link to a page of the app opens it in place,
 * keeping the conversation, while a link to another site stays a plain link.
 */
import { ChakraProvider } from "@chakra-ui/react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import system from "@/src/shared/ui/theme";
import { ChatMessage } from "@/src/entities/chat";

vi.mock("@/src/shared/lib/router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  // React Router's Link needs a router; marking the anchor is enough here.
  Link: ({ href, ...rest }: { href: string } & React.ComponentProps<"a">) => (
    <a href={href} data-in-app="true" {...rest} />
  ),
}));

import MessageBubble from "../MessageBubble";

function assistantMessage(text: string): ChatMessage {
  return {
    id: "m1",
    type: "assistant",
    message: text,
    timestamp: "2026-12-15T10:00:00.000Z",
  };
}

function renderAnswer(text: string) {
  render(
    <ChakraProvider value={system}>
      <MessageBubble message={assistantMessage(text)} />
    </ChakraProvider>
  );
}

describe("MessageBubble links", () => {
  it("opens a page of the app in place", () => {
    renderAnswer("See [Pará](/dashboards/abc) for details.");
    const link = screen.getByRole("link", { name: "Pará" });
    expect(link.getAttribute("href")).toBe("/dashboards/abc");
    expect(link.getAttribute("data-in-app")).toBe("true");
  });

  it("keeps a link to another site as a plain link", () => {
    renderAnswer("Read [the report](https://example.org/report).");
    const link = screen.getByRole("link", { name: "the report" });
    expect(link.getAttribute("href")).toBe("https://example.org/report");
    expect(link.getAttribute("data-in-app")).toBeNull();
  });

  it("keeps a protocol-relative link as a plain link", () => {
    renderAnswer("See [the mirror](//example.org/report).");
    const link = screen.getByRole("link", { name: "the mirror" });
    expect(link.getAttribute("href")).toBe("//example.org/report");
    expect(link.getAttribute("data-in-app")).toBeNull();
  });
});
