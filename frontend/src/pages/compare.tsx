import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowRight, Play, Sparkles } from "lucide-react";

import { ObservatoryShell } from "@/components/observatory-shell";
import { ErrorState, LoadingState } from "@/components/state-panel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, type CompareResponse } from "@/lib/api";
import { formatCost, formatLatency, getProviderLabel } from "@/lib/format";

export function ComparePage() {
  const queryClient = useQueryClient();
  const modelsQuery = useQuery({
    queryKey: ["models"],
    queryFn: api.models,
  });

  const availableModels = useMemo(() => modelsQuery.data?.models ?? [], [modelsQuery.data?.models]);

  const [prompt, setPrompt] = useState(
    "Explain what a circuit breaker does in a distributed system, using a simple analogy.",
  );
  const [leftModel, setLeftModel] = useState("");
  const [rightModel, setRightModel] = useState("");
  const [evaluate, setEvaluate] = useState(true);
  const [lastRun, setLastRun] = useState<CompareResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (availableModels.length >= 2 && !leftModel && !rightModel) {
      setLeftModel(availableModels[0] ?? "");
      setRightModel(availableModels[1] ?? "");
    }
  }, [availableModels, leftModel, rightModel]);

  const compareMutation = useMutation({
    mutationFn: api.compare,
    onSuccess: (data) => {
      setLastRun(data);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ["traces"] });
      void queryClient.invalidateQueries({ queryKey: ["metrics"] });
    },
  });

  const traceQueries = useQueries({
    queries: (lastRun?.results ?? []).map((result) => ({
      queryKey: ["trace", result.trace_id],
      queryFn: () => api.trace(result.trace_id),
      enabled: Boolean(lastRun && evaluate && result.status === "success"),
      refetchInterval: (query: { state: { data?: { evaluations: { status: string }[] } } }) => {
        const evals = query.state.data?.evaluations;
        if (!evals || evals.length === 0 || evals.some((ev) => ev.status === "pending")) {
          return 2000;
        }
        return false;
      },
    })),
  });

  function handleRun() {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setFormError("Enter a prompt before running a comparison.");
      return;
    }
    if (!leftModel || !rightModel) {
      setFormError("Choose two models to compare.");
      return;
    }
    if (leftModel === rightModel) {
      setFormError("Choose two different models.");
      return;
    }
    setFormError(null);
    compareMutation.mutate({
      messages: [{ role: "user", content: trimmed }],
      models: [leftModel, rightModel],
      evaluate,
    });
  }

  return (
    <ObservatoryShell>
      <title>Compare · LLM Observatory</title>
      <div className="page-heading">
        <div>
          <p className="eyebrow">EVALUATION</p>
          <h1>Compare models</h1>
          <p className="page-subtitle">
            Send one prompt to two models in parallel and compare output, latency, cost, and judge
            scores.
          </p>
        </div>
      </div>

      {modelsQuery.isLoading ? (
        <section className="panel">
          <LoadingState label="Loading configured models…" />
        </section>
      ) : modelsQuery.isError ? (
        <section className="panel">
          <ErrorState
            title="Could not load models"
            message={modelsQuery.error.message}
            onRetry={() => void modelsQuery.refetch()}
          />
        </section>
      ) : availableModels.length < 2 ? (
        <section className="panel empty-state">
          <h2>Not enough models configured</h2>
          <p>
            Set at least two comma-separated models in <code>MODELS</code> inside <code>.env</code>{" "}
            to run side-by-side comparisons.
          </p>
        </section>
      ) : (
        <>
          <section className="panel compare-prompt-panel">
            <div className="panel-heading compare-panel-heading">
              <div>
                <h2>Comparison prompt</h2>
                <p>Calls run in parallel through the gateway without fallback.</p>
              </div>
              {modelsQuery.data?.mock_llm && <span className="mock-badge">MOCK MODE</span>}
            </div>
            <label className="prompt-label" htmlFor="compare-prompt">
              Prompt
            </label>
            <textarea
              id="compare-prompt"
              className="prompt-textarea"
              value={prompt}
              onChange={(event) => setPrompt(event.currentTarget.value)}
              rows={4}
              placeholder="Write a prompt to compare across both models…"
            />
            <div className="compare-model-row">
              <ModelPicker
                label="Model A"
                value={leftModel}
                models={availableModels}
                onChange={setLeftModel}
              />
              <div className="compare-versus">VS</div>
              <ModelPicker
                label="Model B"
                value={rightModel}
                models={availableModels}
                onChange={setRightModel}
              />
            </div>

            {(formError || compareMutation.isError) && (
              <p className="inline-error" role="alert">
                {formError || compareMutation.error?.message}
              </p>
            )}

            <div className="compare-footer">
              <label className="toggle-chip">
                <input
                  type="checkbox"
                  checked={evaluate}
                  onChange={(event) => setEvaluate(event.currentTarget.checked)}
                />
                <Sparkles size={13} aria-hidden="true" />
                <span>Run LLM-as-a-Judge evaluation</span>
              </label>
              <button
                type="button"
                className="button-primary"
                disabled={compareMutation.isPending}
                onClick={handleRun}
              >
                <Play size={14} aria-hidden="true" />
                {compareMutation.isPending ? "Running comparison…" : "Run comparison"}
              </button>
            </div>
          </section>

          {compareMutation.isPending && (
            <section className="panel compare-state-panel">
              <LoadingState label="Waiting for model responses…" />
            </section>
          )}

          {!compareMutation.isPending && !lastRun && (
            <section className="panel empty-state compare-state-panel">
              <div className="empty-state-icon">
                <Sparkles size={20} />
              </div>
              <h2>Ready to compare</h2>
              <p>Enter a prompt, pick two models, and click Run comparison.</p>
            </section>
          )}

          {!compareMutation.isPending && lastRun && (
            <>
              <div className="results-heading">
                <div>
                  <h2>Results</h2>
                  <p>Request ID: {lastRun.request_id.slice(0, 8)}</p>
                </div>
              </div>
              <section className="comparison-results" aria-label="Comparison results">
                {lastRun.results.map((result, idx) => {
                  const latestEval = traceQueries[idx]?.data?.evaluations.at(-1);
                  return (
                    <article
                      key={result.trace_id}
                      className={`panel result-card ${result.status === "failed" ? "result-failed" : ""}`}
                    >
                      <div className="result-card-header">
                        <div>
                          <span className="result-overline">Model {idx === 0 ? "A" : "B"}</span>
                          <h3>{result.model}</h3>
                          <span className="result-provider">{getProviderLabel(result.model)}</span>
                        </div>
                        <div className="result-badges">
                          {result.is_mock && <span className="mock-badge">MOCK</span>}
                          <span className={`status-pill ${result.status}`}>
                            {result.status === "success" ? "Success" : "Failed"}
                          </span>
                        </div>
                      </div>

                      {result.status === "failed" ? (
                        <div className="detail-error result-error-box">
                          <strong>Model error</strong>
                          <p>{result.error || "Request failed"}</p>
                        </div>
                      ) : (
                        <p className="result-output">{result.output}</p>
                      )}

                      <div className="result-stats">
                        <div>
                          <span>LATENCY</span>
                          <strong>{formatLatency(result.latency_ms)}</strong>
                        </div>
                        <div>
                          <span>TOKENS</span>
                          <strong>
                            {result.input_tokens !== null && result.output_tokens !== null
                              ? (result.input_tokens + result.output_tokens).toLocaleString()
                              : "—"}
                          </strong>
                        </div>
                        <div>
                          <span>EST. COST</span>
                          <strong>{formatCost(result.cost)}</strong>
                        </div>
                        <div>
                          <span>JUDGE</span>
                          <strong className="score-value">
                            {latestEval?.status === "success" &&
                            latestEval.relevance !== null &&
                            latestEval.correctness !== null &&
                            latestEval.completeness !== null
                              ? `${((latestEval.relevance + latestEval.correctness + latestEval.completeness) / 3).toFixed(1)}/5`
                              : evaluate && result.status === "success"
                                ? latestEval?.status === "failed"
                                  ? "Failed"
                                  : "Pending…"
                                : "—"}
                          </strong>
                        </div>
                      </div>

                      {latestEval?.status === "success" && latestEval.reason && (
                        <p className="result-judge-reason">{latestEval.reason}</p>
                      )}

                      <div className="result-card-footer">
                        <Link to={`/traces?trace=${result.trace_id}`} className="text-link">
                          Inspect trace <ArrowRight size={13} />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </section>
            </>
          )}
        </>
      )}
    </ObservatoryShell>
  );
}

function ModelPicker({
  label,
  value,
  models,
  onChange,
}: {
  label: string;
  value: string;
  models: string[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="model-picker">
      <span className="picker-label">{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={`${label} model`} className="model-select">
          <SelectValue placeholder="Choose a model" />
        </SelectTrigger>
        <SelectContent>
          {models.map((model) => (
            <SelectItem key={model} value={model}>
              {model} <span className="select-provider">· {getProviderLabel(model)}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
