import { ProviderRegistry } from "../registry";
import type { WebReaderProvider } from "../types";

// Reader/Extract providers deliberately live in a separate registry. Jina,
// Spider, Exa Contents and TinyFish Fetch can be added without changing the
// search contract or any React/chat-flow code.
export function createReaderRegistry() {
  return new ProviderRegistry<WebReaderProvider>();
}
