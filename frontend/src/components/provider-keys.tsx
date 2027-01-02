import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LockKeyhole } from "lucide-react";

import { ErrorState, LoadingState } from "@/components/state-panel";
import { api, type ProviderCredential, type ProviderId } from "@/lib/api";
import { getProviderKey } from "@/lib/format";

const PROVIDERS: { id: ProviderId; name: string }[] = [
  { id: "openai", name: "OpenAI" },
  { id: "gemini", name: "Google Gemini" },
  { id: "anthropic", name: "Anthropic" },
  { id: "groq", name: "Groq" },
  { id: "openrouter", name: "OpenRouter" },
];

const QUERY_KEY = ["settings", "providers"];

function ProviderRow({
  id,
  name,
  saved,
}: {
  id: ProviderId;
  name: string;
  saved?: ProviderCredential;
}) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  const test = useMutation({ mutationFn: () => api.testProvider(id), onSettled: refresh });
  const save = useMutation({
    // Called directly so the key is not kept in the mutation cache.
    mutationFn: () => api.saveProvider(id, value.trim()),
    onSuccess: () => {
      setValue("");
      test.mutate();
    },
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: () => api.deleteProvider(id),
    onSuccess: () => {
      save.reset();
      test.reset();
    },
    onSettled: refresh,
  });

  const busy = save.isPending || test.isPending || remove.isPending;
  const error = save.error ?? test.error ?? remove.error;
  const status = !saved
    ? "Not connected"
    : saved.status === "active"
      ? "Connected"
      : saved.status === "invalid"
        ? "Invalid key"
        : "Unreadable";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (value.trim().length >= 8) save.mutate();
  }

  return (
    <article className="provider-row">
      <div className="provider-card">
        <div className={`provider-logo ${getProviderKey(`${id}/m`)}`}>{name.charAt(0)}</div>
        <div className="provider-card-copy">
          <strong>{name}</strong>
          <span>{saved ? saved.masked_key : "No key saved"}</span>
        </div>
        <span className={`provider-status ${saved?.status === "active" ? "configured" : ""}`}>
          {status}
        </span>
      </div>

      <form className="api-key-form" onSubmit={handleSubmit}>
        <input
          type="password"
          autoComplete="off"
          value={value}
          onChange={(event) => setValue(event.currentTarget.value)}
          placeholder={saved ? "Paste a new key to replace" : "Paste API key"}
          aria-label={`${name} API key`}
          minLength={8}
          maxLength={4096}
        />
        <button type="submit" className="button-primary" disabled={busy || value.trim().length < 8}>
          {save.isPending ? "Saving…" : saved ? "Replace key" : "Save key"}
        </button>
        {saved && (
          <>
            <button
              type="button"
              className="button-quiet"
              disabled={busy}
              onClick={() => test.mutate()}
            >
              {test.isPending ? "Testing…" : "Test"}
            </button>
            <button
              type="button"
              className="button-quiet button-danger"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Delete your ${name} key?`)) remove.mutate();
              }}
            >
              Delete
            </button>
          </>
        )}
      </form>

      {error ? (
        <p className="inline-error" role="alert">
          {error.message}
        </p>
      ) : test.data ? (
        <p
          className={test.data.connected === false ? "inline-error" : "provider-message"}
          role="status"
        >
          {test.data.message}
        </p>
      ) : null}
    </article>
  );
}

export function ProviderKeys() {
  const query = useQuery({ queryKey: QUERY_KEY, queryFn: api.providers });

  return (
    <section className="panel settings-section">
      <div className="panel-heading settings-section-heading">
        <div>
          <h2>Provider keys</h2>
          <p>Add your own API keys. Each one is used only for your requests.</p>
        </div>
      </div>
      {query.isLoading ? (
        <LoadingState label="Loading your keys…" />
      ) : query.isError ? (
        <ErrorState
          title="Could not load your keys"
          message={query.error.message}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <div className="provider-list">
            {PROVIDERS.map((provider) => (
              <ProviderRow
                key={provider.id}
                {...provider}
                saved={query.data?.find((item) => item.provider === provider.id)}
              />
            ))}
          </div>
          <div className="credential-note">
            <LockKeyhole size={16} />
            <p>Keys are encrypted before they are stored. Only a masked version is shown here.</p>
          </div>
        </>
      )}
    </section>
  );
}
