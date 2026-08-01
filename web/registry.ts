import { missingApiKey } from "./errors";

export interface ProviderDefinition<T> {
  id: string;
  name: string;
  apiKey: string;
  create(apiKey: string): T;
}
export interface ProviderStatus {
  id: string;
  name: string;
  available: boolean;
}

export class ProviderRegistry<T> {
  private readonly providers = new Map<string, T>();
  private readonly statuses = new Map<string, ProviderStatus>();

  register(definition: ProviderDefinition<T>) {
    const apiKey = definition.apiKey.trim();
    this.statuses.set(definition.id, { id: definition.id, name: definition.name, available: Boolean(apiKey) });
    if (apiKey) this.providers.set(definition.id, definition.create(apiKey));
    return this;
  }

  require(id: string): T {
    const provider = this.providers.get(id);
    if (!provider) throw missingApiKey(this.statuses.get(id)?.name || id);
    return provider;
  }

  status() {
    return [...this.statuses.values()];
  }
}
