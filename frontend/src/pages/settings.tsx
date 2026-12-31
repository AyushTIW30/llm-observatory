import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleHelp,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";

import { ObservatoryShell } from "@/components/observatory-shell";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DEFAULT_FALLBACK_ORDER,
  modelOptions,
  moveFallbackItem,
  readFallbackOrder,
  saveFallbackOrder,
} from "@/lib/observatory-data";

const providers = [
  { name: "Anthropic", letters: "A", tone: "anthropic", models: "Claude family" },
  { name: "OpenAI", letters: "O", tone: "openai", models: "GPT family" },
  { name: "Google AI", letters: "G", tone: "google", models: "Gemini family" },
  { name: "OpenRouter", letters: "R", tone: "openrouter", models: "Multi-provider" },
];

export function SettingsPage() {
  const [fallbackOrder, setFallbackOrder] = useState<string[]>([...DEFAULT_FALLBACK_ORDER]);
  const [saved, setSaved] = useState(true);
  const [providerHelpOpen, setProviderHelpOpen] = useState(false);

  useEffect(() => {
    setFallbackOrder(readFallbackOrder());
  }, []);

  function moveModel(modelId: string, direction: -1 | 1) {
    const next = moveFallbackItem(fallbackOrder, modelId, direction);
    setFallbackOrder(next);
    saveFallbackOrder(next);
    setSaved(true);
  }

  return (
    <ObservatoryShell>
      <title>Settings · LLM Observatory</title>
      <div className="page-heading">
        <div>
          <p className="eyebrow">WORKSPACE</p>
          <h1>Settings</h1>
          <p className="page-subtitle">Manage provider setup and model fallback preferences.</p>
        </div>
        <span className="settings-saved">
          <span className="saved-dot" /> {saved ? "Saved in this browser" : "Unsaved"}
        </span>
      </div>

      <section className="panel settings-section">
        <div className="panel-heading settings-section-heading">
          <div>
            <h2>Provider connections</h2>
            <p>Provider credentials are not collected in this frontend preview.</p>
          </div>
          <button type="button" className="button-quiet" onClick={() => setProviderHelpOpen(true)}>
            <CircleHelp size={15} /> Setup details
          </button>
        </div>
        <div className="provider-grid">
          {providers.map((provider) => (
            <article key={provider.name} className="provider-card">
              <div className={`provider-logo ${provider.tone}`}>{provider.letters}</div>
              <div className="provider-card-copy">
                <strong>{provider.name}</strong>
                <span>{provider.models}</span>
              </div>
              <span className="provider-status">Not connected</span>
            </article>
          ))}
        </div>
        <div className="credential-note">
          <LockKeyhole size={16} />
          <p>
            In a connected release, provider keys belong in server-side secrets. This preview does
            not store API credentials in your browser.
          </p>
        </div>
      </section>

      <section className="panel settings-section fallback-section">
        <div className="panel-heading settings-section-heading">
          <div>
            <h2>Fallback order</h2>
            <p>
              Set which sample model would be tried first if an earlier choice were unavailable.
            </p>
          </div>
          <span className="local-only-chip">LOCAL PREVIEW SETTING</span>
        </div>
        <div className="fallback-list" role="list" aria-label="Fallback model priority order">
          {fallbackOrder.map((modelId, index) => {
            const model = modelOptions.find((option) => option.id === modelId);
            if (!model) return null;
            return (
              <div className="fallback-row" role="listitem" key={model.id}>
                <span className="fallback-rank">{String(index + 1).padStart(2, "0")}</span>
                <span className={`provider-dot ${model.provider.toLowerCase()}`} />
                <div className="fallback-model-copy">
                  <strong>{model.name}</strong>
                  <span>{model.provider}</span>
                </div>
                <span className="fallback-role-label">
                  {index === 0 ? "Primary" : `Fallback ${index}`}
                </span>
                <div className="fallback-actions">
                  <button
                    type="button"
                    className="order-button"
                    aria-label={`Move ${model.name} up`}
                    disabled={index === 0}
                    onClick={() => moveModel(model.id, -1)}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    className="order-button"
                    aria-label={`Move ${model.name} down`}
                    disabled={index === fallbackOrder.length - 1}
                    onClick={() => moveModel(model.id, 1)}
                  >
                    <ArrowDown size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="fallback-footnote">
          <ShieldCheck size={15} />
          <span>
            Order is saved in this browser only. It does not change model routing in this preview.
          </span>
          <Check className="saved-check" size={15} />
        </div>
      </section>

      <section className="panel account-note">
        <div className="account-note-icon">
          <KeyRound size={18} />
        </div>
        <div>
          <h2>Sign-in and API access</h2>
          <p>
            Authentication and API keys require server setup. The preview is open to explore and
            does not accept passwords or create credentials.
          </p>
        </div>
        <span className="not-enabled-badge">Not connected</span>
      </section>

      <Dialog open={providerHelpOpen} onOpenChange={setProviderHelpOpen}>
        <DialogContent className="observatory-dialog">
          <DialogHeader>
            <DialogTitle>Provider setup isn’t connected</DialogTitle>
            <DialogDescription>
              This preview does not collect API keys or send provider requests. In a connected
              release, keys should be stored as server-side secrets and only used by the model
              gateway.
            </DialogDescription>
          </DialogHeader>
          <div className="dialog-note">
            <LockKeyhole size={18} />
            <span>Nothing typed into this preview would be sent or stored as a credential.</span>
          </div>
          <DialogFooter>
            <button
              type="button"
              className="button-primary"
              onClick={() => setProviderHelpOpen(false)}
            >
              Close
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ObservatoryShell>
  );
}
