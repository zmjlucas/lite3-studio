import { useId } from "react";
import { useSession } from "../session";
import "./status.css";

export function fixed(value: unknown, precision = 2) {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(precision) : "—";
}

export function Age({ sample }: { sample?: { age_s?: number; fresh?: boolean } }) {
  if (sample?.fresh) return null;
  return <span className="badge mono status-age warn">
    {sample?.age_s == null ? "No feedback" :
      `Stale · ${fixed(sample.age_s)} s`}
  </span>;
}

const operations = ["action", "posture_action", "crawl_action", "autonomous_action", "sequence"] as const;

export default function DogStatus() {
  const { state } = useSession();
  const dog = state.status?.dog;
  const feedback = dog?.feedback;
  const angles = feedback?.orientation_deg;
  const balance = feedback?.balanced;
  const activeOps = operations.flatMap(key => {
    const op = dog?.[key];
    return op ? [{ key, op }] : [];
  });

  const operationsId = useId();
  const current = activeOps.find(({ op }) => op.phase === "running") ?? activeOps[0];

  return <div className="panel stack status-panel dog-status">
    <div className="status-summary">
      <div className="status-head">
        <span className="status-eyebrow">State</span>
        {dog?.stand_still && <span className="badge focus">Standing hold</span>}
        <Age sample={feedback}/>
      </div>
      <div className="status-kpis">
        <div className="status-kpi">
          <span className="status-kpi-label">Posture</span>
          <strong>{feedback?.posture || "Unknown"}</strong>
        </div>
        <div className="status-kpi">
          <span className="status-kpi-label">Balance</span>
          <strong className={balance == null ? "status-neutral" : balance ? "status-dot ok" : "status-dot error"}>
            {balance == null ? "—" : balance ? "Stable" : "Lost"}
          </strong>
        </div>
        <div className="status-kpi">
          <span className="status-kpi-label">Motion</span>
          <strong>{dog?.phase || "—"}</strong>
        </div>
      </div>
      <div className="status-angles">
        {(["roll", "pitch", "yaw"] as const).map(axis => (
          <div key={axis} className="status-angle">
            <span className="status-angle-label">{axis}</span>
            <strong className="status-angle-value mono">
              {fixed(angles?.[axis], 1)}<span className="status-unit">°</span>
            </strong>
          </div>
        ))}
      </div>
      {feedback?.reason && <div className="status-callout warn">{feedback.reason}</div>}
    </div>
    <div className="status-detail">
      <div className="status-table-wrap">
        <table>
          <thead>
            <tr><th>Velocity</th><th>Measured</th><th>Command</th></tr>
          </thead>
          <tbody>
            {(["vx", "vy", "yaw"] as const).map(key => (
              <tr key={key}>
                <td>
                  <span className="status-axis">{key}</span>{" "}
                  <span className="status-unit">{key === "yaw" ? "rad/s" : "m/s"}</span>
                </td>
                <td className="mono">{fixed(feedback?.velocity_body?.[key])}</td>
                <td className="mono">{fixed(dog?.velocity?.[key])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {current && <>
        <button type="button" popoverTarget={operationsId} className="operation-summary">
          <span className="status-op-name">{current.op.name ?? current.key.replace("_", " ")}</span>
          <span className="badge mono">{current.op.phase}</span>
          Details ({activeOps.length})
        </button>
        <div id={operationsId} className="panel-popover" popover="auto">
          <h2>Dog operations</h2>
          {activeOps.map(({ key, op }) => (
            <div key={key} className="status-op">
              <span className="status-op-name">{op.name ?? key.replace("_", " ")}</span>
              <span className="badge mono">{op.phase}</span>
              {op.reason && <span className="status-op-reason">{op.reason}</span>}
            </div>
          ))}
        </div>
      </>}
      {(dog?.error || dog?.stop_reason_code) && (
        <div className={dog.error ? "status-callout error" : "status-callout warn"}>
          {dog.error}
          {dog.stop_reason_code && <span className="mono">
            {dog.error ? " · " : "Stopped · "}{dog.stop_reason_code}
          </span>}
        </div>
      )}
    </div>
  </div>;
}
