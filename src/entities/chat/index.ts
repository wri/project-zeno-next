/**
 * Public API of the `chat` entity (FSD slice).
 *
 * The conversation wire and message types: stream messages, chat messages,
 * the `ui_context` sent with a message, and the agent's nudges. Types only for
 * now; runtime code moves in later migration steps. Consumers import ONLY from
 * this barrel.
 */
export type {
  AnalyseSuggestion,
  ChatAPIRequest,
  ChatMessage,
  ChatPrompt,
  CreateDashboardSuggestion,
  LangChainContent,
  LangChainResponse,
  LangChainUpdate,
  MessageContext,
  Nudge,
  QueryType,
  StreamMessage,
  ToolStepData,
  UiContext,
  ViewAnalysisSuggestion,
} from "./model/types";
