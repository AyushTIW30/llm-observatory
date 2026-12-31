import { AlertTriangle, RotateCcw } from "lucide-react";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="state-box" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({
  title = "Could not load data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="state-box state-error" role="alert">
      <div className="state-icon error">
        <AlertTriangle size={20} aria-hidden="true" />
      </div>
      <h2>{title}</h2>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="button-quiet" onClick={onRetry}>
          <RotateCcw size={14} aria-hidden="true" /> Retry
        </button>
      )}
    </div>
  );
}
