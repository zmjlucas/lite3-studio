import { usePanelSession } from "../usePanelSession";
import { RefreshCw } from "lucide-react";
import { permissions } from "../session";
import { Age, fixed } from "./DogStatus";

export const joints = ["base", "shoulder", "elbow", "wrist", "hand"] as const;

export default function ArmStatus() {
  const { state, run, inlineError, clearError } = usePanelSession();
  const arm = state.status?.arm;
  const cached = arm?.cached_feedback;
  const operation = arm?.hardware_operation;
  const armState = cached ? cached.moving ? "moving" : "stationary" : "none";
  const armLabel = cached ? cached.moving ? "Moving" : "Stationary" : "No feedback";

  return <div onInputCapture={clearError} className="panel stack status-panel arm-status">
    <div className="status-summary">
      <div className="status-head">
        <span className="status-arm-state" data-state={armState}>{armLabel}</span>
        {cached && <Age sample={cached}/>}
      </div>
      <div className="status-table-wrap">
        <table>
          <thead>
            <tr><th>Joint</th><th>Measured °</th><th>Target °</th></tr>
          </thead>
          <tbody>
            {joints.map(joint => (
              <tr key={joint}>
                <td className="status-joint">{joint}</td>
                <td className="mono">{fixed(cached?.position_deg?.[joint])}</td>
                <td className="mono">{fixed(operation?.target_position_deg?.[joint] ?? state.target?.[joint])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    <div className="status-detail">
      {inlineError}
      {operation && (
        <div className="status-ops">
          <div className="status-op">
            <span className="status-op-name">Operation</span>
            <span className="badge mono">{operation.phase}</span>
            {operation.reason && <span className="status-op-reason">{operation.reason}</span>}
          </div>
        </div>
      )}
      {arm?.reason && <div className="status-callout warn">{arm.reason}</div>}
      {arm?.reconnect_required && <div className="status-action">
        <button
          type="button"
          disabled={!permissions(state).canReconnectArm}
          title="Reconnect the arm controller"
          onClick={() => void run("reconnect_arm")}
        >
          <RefreshCw size={13} strokeWidth={1.9}/>Reconnect
        </button>
      </div>}
    </div>
  </div>;
}
