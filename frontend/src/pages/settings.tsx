import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Check, Copy, KeyRound, LockKeyhole, Plus, Trash2 } from "lucide-react";

import { ObservatoryShell } from "@/components/observatory-shell";
import { ErrorState, LoadingState } from "@/components/state-panel";
import { api, type ApiKeyCreated } from "@/lib/api";
import { formatShortDate, getProviderKey, getProviderLabel, moveItem } from "@/lib/format";

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [keyName, setKeyName] = useState("");
  const [createdKey, setCreatedKey] = useState<ApiKeyCreated | null>(null);
  const [copied, setCopied] = useState(false);

  const fallbackQuery = useQuery({
    queryKey: ["settings", "fallback"],
    queryFn: api.fallbackSettings,
  });

  const apiKeysQuery = useQuery({
    queryKey: ["settings", "api-keys"],
    queryFn: api.apiKeys,
  });

  const saveOrderMutation = useMutation({
    mutationFn: api.saveFallbackOrder,
    onSuccess: (updated) => {
      queryClient.setQueryData(["settings", "fallback"], updated);
      void queryClient.invalidateQueries({ queryKey: ["models"] });
    },
  });

  const createKeyMutation = useMutation({
    mutationFn: api.createApiKey,
    onSuccess: (created) => {
      setCreatedKey(created);
      setKeyName("");
      setCopied(false);
      void queryClient.invalidateQueries({ queryKey: ["settings", "api-keys"] });
    },
  });

  const revokeKeyMutation = useMutation({
    mutationFn: api.revokeApiKey,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["settings", "api-keys"] });
    },
  });

  function handleMove(index: number, direction: -1 | 1) {
    const order = fallbackQuery.data?.fallback_order;
    if (!order) return;
    const next = moveItem(order, index, direction);
    if (next !== order) {
      saveOrderMutation.mutate(next);
    }
  }

  function handleCreateKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = keyName.trim();
    if (!trimmed) return;
    createKeyMutation.mutate(trimmed);
  }

  async function handleCopyKey() {
    if (!createdKey) return;
    try {
      await navigator.clipboard.writeText(createdKey.key);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const settingsData = fallbackQuery.data;
  const keys = apiKeysQuery.data ?? [];

  return (
    <ObservatoryShell>
      <title>Settings · LLM Observatory</title>
      <div className="page-heading">
        <div>
          <p className="eyebrow">WORKSPACE</p>
          <h1>Settings</h1>
          <p className="page-subtitle">
            Manage server-side fallback routing, provider status, and API keys.
          </p>
        </div>
        <span className="settings-saved">
          <span className="saved-dot" />
          {saveOrderMutation.isPending ? "Saving…" : "Synced with server"}
        </span>
      </div>

      <section className="panel settings-section">
        <div className="panel-heading settings-section-heading">
          <div>
            <h2>Provider connections</h2>
            <p>Shows which provider API keys are configured in the backend environment.</p>
          </div>
        </div>
        {fallbackQuery.isLoading ? (
          <LoadingState label="Checking provider configuration…" />
        ) : fallbackQuery.isError ? (
          <ErrorState
            title="Could not load settings"
            message={fallbackQuery.error.message}
            onRetry={() => void fallbackQuery.refetch()}
          />
        ) : settingsData ? (
          <>
            <div className="provider-grid">
              {settingsData.providers.map((provider) => (
                <article key={provider.provider} className="provider-card">
                  <div className={`provider-logo ${getProviderKey(`${provider.provider}/m`)}`}>
                    {provider.name.charAt(0)}
                  </div>
                  <div className="provider-card-copy">
                    <strong>{provider.name}</strong>
                    <span>{provider.provider.toUpperCase()}_API_KEY</span>
                  </div>
                  <span className={`provider-status ${provider.configured ? "configured" : ""}`}>
                    {provider.configured ? "Configured" : "Not set"}
                  </span>
                </article>
              ))}
            </div>
            <div className="credential-note">
              <LockKeyhole size={16} />
              <p>
                Provider credentials stay exclusively on the server in <code>.env</code>. Raw
                provider keys are never sent to the browser.
              </p>
            </div>
          </>
        ) : null}
      </section>

      <section className="panel settings-section fallback-section">
        <div className="panel-heading settings-section-heading">
          <div>
            <h2>Fallback order</h2>
            <p>
              Saved in PostgreSQL and used by <code>POST /chat</code> when no explicit model is
              given (and as the fallback chain after an explicit model).
            </p>
          </div>
          {settingsData?.judge_model && (
            <span className="local-only-chip">JUDGE: {settingsData.judge_model}</span>
          )}
        </div>

        {fallbackQuery.isLoading ? (
          <LoadingState label="Loading fallback order…" />
        ) : fallbackQuery.isError ? (
          <ErrorState
            title="Could not load fallback order"
            message={fallbackQuery.error.message}
            onRetry={() => void fallbackQuery.refetch()}
          />
        ) : settingsData && settingsData.fallback_order.length === 0 ? (
          <div className="empty-state">
            <p>No models configured in MODELS.</p>
          </div>
        ) : settingsData ? (
          <>
            {saveOrderMutation.isError && (
              <p className="inline-error" role="alert">
                {saveOrderMutation.error.message}
              </p>
            )}
            <div className="fallback-list" role="list" aria-label="Fallback model priority order">
              {settingsData.fallback_order.map((modelId, index) => (
                <div className="fallback-row" role="listitem" key={modelId}>
                  <span className="fallback-rank">{String(index + 1).padStart(2, "0")}</span>
                  <span className={`provider-dot ${getProviderKey(modelId)}`} />
                  <div className="fallback-model-copy">
                    <strong>{modelId}</strong>
                    <span>{getProviderLabel(modelId)}</span>
                  </div>
                  <span className="fallback-role-label">
                    {index === 0 ? "Primary" : `Fallback ${index}`}
                  </span>
                  <div className="fallback-actions">
                    <button
                      type="button"
                      className="order-button"
                      aria-label={`Move ${modelId} up`}
                      disabled={index === 0 || saveOrderMutation.isPending}
                      onClick={() => handleMove(index, -1)}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="order-button"
                      aria-label={`Move ${modelId} down`}
                      disabled={
                        index === settingsData.fallback_order.length - 1 ||
                        saveOrderMutation.isPending
                      }
                      onClick={() => handleMove(index, 1)}
                    >
                      <ArrowDown size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="fallback-footnote">
              <Check className="saved-check-inline" size={15} />
              <span>
                {settingsData.updated_at
                  ? `Last updated ${formatShortDate(settingsData.updated_at)}`
                  : "Using default order from FALLBACK_MODELS"}
              </span>
            </div>
          </>
        ) : null}
      </section>

      <section className="panel settings-section">
        <div className="panel-heading settings-section-heading">
          <div>
            <h2>API keys</h2>
            <p>
              Use hashed API keys with <code>X-API-Key</code> or <code>Authorization: Bearer</code>{" "}
              to call <code>POST /chat</code> and <code>POST /compare</code>. Keys cannot read
              traces or change settings.
            </p>
          </div>
          <KeyRound size={18} className="section-icon" aria-hidden="true" />
        </div>

        <form className="api-key-form" onSubmit={handleCreateKey}>
          <input
            type="text"
            value={keyName}
            onChange={(event) => setKeyName(event.currentTarget.value)}
            placeholder="Key name (e.g. production-app)"
            aria-label="API key name"
            maxLength={120}
            required
          />
          <button
            type="submit"
            className="button-primary"
            disabled={createKeyMutation.isPending || !keyName.trim()}
          >
            <Plus size={14} aria-hidden="true" />
            {createKeyMutation.isPending ? "Creating…" : "Create key"}
          </button>
        </form>

        {createKeyMutation.isError && (
          <p className="inline-error" role="alert">
            {createKeyMutation.error.message}
          </p>
        )}

        {createdKey && (
          <div className="created-key-banner" role="status">
            <div>
              <strong>Save this key now — it will not be shown again.</strong>
              <code className="raw-key-value">{createdKey.key}</code>
            </div>
            <div className="created-key-actions">
              <button type="button" className="button-quiet" onClick={handleCopyKey}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "Copied" : "Copy"}
              </button>
              <button type="button" className="button-quiet" onClick={() => setCreatedKey(null)}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        {apiKeysQuery.isLoading ? (
          <LoadingState label="Loading API keys…" />
        ) : apiKeysQuery.isError ? (
          <ErrorState
            title="Could not load API keys"
            message={apiKeysQuery.error.message}
            onRetry={() => void apiKeysQuery.refetch()}
          />
        ) : keys.length === 0 ? (
          <div className="empty-state compact-empty">
            <p>No API keys created yet.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Prefix</th>
                  <th>Created</th>
                  <th>Last used</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {keys.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                    </td>
                    <td className="mono-cell">{item.key_prefix}…</td>
                    <td className="time-cell">{formatShortDate(item.created_at)}</td>
                    <td className="time-cell">
                      {item.last_used_at ? formatShortDate(item.last_used_at) : "Never"}
                    </td>
                    <td>
                      <span className={`status-pill ${item.revoked_at ? "failed" : "success"}`}>
                        {item.revoked_at ? "Revoked" : "Active"}
                      </span>
                    </td>
                    <td className="actions-cell">
                      {!item.revoked_at && (
                        <button
                          type="button"
                          className="button-quiet button-sm button-danger"
                          disabled={revokeKeyMutation.isPending}
                          onClick={() => revokeKeyMutation.mutate(item.id)}
                        >
                          <Trash2 size={13} aria-hidden="true" /> Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </ObservatoryShell>
  );
}
