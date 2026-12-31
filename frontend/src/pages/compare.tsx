import { useState } from "react";
import { ArrowRight, RotateCcw, Sparkles, Trophy } from "lucide-react";

import { ObservatoryShell } from "@/components/observatory-shell";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { modelOptions, sampleComparisons } from "@/lib/observatory-data";

const samplePrompt =
  "Explain what a circuit breaker does in a distributed system, using a simple analogy.";

export function ComparePage() {
  const [prompt, setPrompt] = useState(samplePrompt);
  const [leftModel, setLeftModel] = useState("anthropic/claude-sonnet-4");
  const [rightModel, setRightModel] = useState("openai/gpt-4.1");
  const left = sampleComparisons[leftModel] ?? sampleComparisons["anthropic/claude-sonnet-4"]!;
  const right = sampleComparisons[rightModel] ?? sampleComparisons["openai/gpt-4.1"]!;
  const leftOption = modelOptions.find((model) => model.id === leftModel) ?? modelOptions[0];
  const rightOption = modelOptions.find((model) => model.id === rightModel) ?? modelOptions[1];

  function resetSample() {
    setPrompt(samplePrompt);
    setLeftModel("anthropic/claude-sonnet-4");
    setRightModel("openai/gpt-4.1");
  }

  return (
    <ObservatoryShell>
      <title>Compare · LLM Observatory</title>
      <div className="page-heading">
        <div>
          <p className="eyebrow">EVALUATION</p>
          <h1>Compare models</h1>
          <p className="page-subtitle">
            Review sample responses side by side before choosing a model.
          </p>
        </div>
        <button type="button" className="button-quiet" onClick={resetSample}>
          <RotateCcw size={15} /> Reset sample
        </button>
      </div>

      <section className="panel compare-prompt-panel">
        <div className="panel-heading compare-panel-heading">
          <div>
            <h2>Comparison prompt</h2>
            <p>Choose models and inspect the seeded example below.</p>
          </div>
          <span className="static-chip">
            <span /> STATIC SAMPLE
          </span>
        </div>
        <label className="prompt-label" htmlFor="compare-prompt">
          Prompt
        </label>
        <textarea
          id="compare-prompt"
          className="prompt-textarea"
          value={prompt}
          onChange={(event) => setPrompt(event.currentTarget.value)}
          rows={3}
        />
        <div className="compare-model-row">
          <ModelPicker label="Model A" value={leftModel} onChange={setLeftModel} />
          <div className="compare-versus">VS</div>
          <ModelPicker label="Model B" value={rightModel} onChange={setRightModel} />
        </div>
        <div className="compare-footer">
          <p>
            <Sparkles size={14} /> Static sample output. Editing the prompt does not call a model or
            change these saved examples.
          </p>
          <button type="button" className="button-primary" onClick={resetSample}>
            Restore sample run <ArrowRight size={15} />
          </button>
        </div>
      </section>

      <div className="results-heading">
        <div>
          <h2>Sample results</h2>
          <p>Saved example responses for the circuit-breaker prompt</p>
        </div>
        <span className="results-demo-note">Not live model output</span>
      </div>
      <section className="comparison-results" aria-label="Static sample comparison results">
        <ComparisonCard
          label="Model A"
          modelName={leftOption?.name ?? "Model A"}
          provider={leftOption?.provider ?? "Provider"}
          result={left}
          winner={left.score >= right.score}
        />
        <ComparisonCard
          label="Model B"
          modelName={rightOption?.name ?? "Model B"}
          provider={rightOption?.provider ?? "Provider"}
          result={right}
          winner={right.score > left.score}
        />
      </section>
      <section className="panel compare-insight">
        <div className="insight-icon">
          <Trophy size={18} />
        </div>
        <div>
          <h3>Sample quality score</h3>
          <p>
            Scores are illustrative evaluation data, not a live judge result. A real evaluation
            needs connected models and server-side scoring.
          </p>
        </div>
        <span className="insight-badge">
          {Math.max(left.score, right.score)} <small>/ 100</small>
        </span>
      </section>
    </ObservatoryShell>
  );
}

function ModelPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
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
          {modelOptions.map((model) => (
            <SelectItem key={model.id} value={model.id}>
              {model.name} <span className="select-provider">· {model.provider}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ComparisonCard({
  label,
  modelName,
  provider,
  result,
  winner,
}: {
  label: string;
  modelName: string;
  provider: string;
  result: { output: string; latencyMs: number; tokens: number; cost: number; score: number };
  winner: boolean;
}) {
  return (
    <article className={`panel result-card ${winner ? "result-winner" : ""}`}>
      <div className="result-card-header">
        <div>
          <span className="result-overline">{label}</span>
          <h3>{modelName}</h3>
          <span className="result-provider">{provider}</span>
        </div>
        {winner && (
          <span className="winner-pill">
            <Trophy size={12} /> Top sample score
          </span>
        )}
      </div>
      <div className="sample-output-label">
        <span>RESPONSE</span>
        <span className="sample-badge">SAMPLE</span>
      </div>
      <p className="result-output">{result.output}</p>
      <div className="result-stats">
        <div>
          <span>LATENCY</span>
          <strong>
            {result.latencyMs.toLocaleString()} <small>ms</small>
          </strong>
        </div>
        <div>
          <span>OUTPUT TOKENS</span>
          <strong>{result.tokens}</strong>
        </div>
        <div>
          <span>EST. COST</span>
          <strong>${result.cost.toFixed(4)}</strong>
        </div>
        <div>
          <span>QUALITY</span>
          <strong className="score-value">
            {result.score}
            <small>/100</small>
          </strong>
        </div>
      </div>
    </article>
  );
}
