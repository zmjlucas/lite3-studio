import { usePanelSession } from "../usePanelSession";
import { useEffect, useState } from "react";
import { Bookmark, Minus, Plus } from "lucide-react";
import { permissions } from "../session";
import { useToast } from "../Toast";
import { joints } from "./ArmStatus";
import { Age, fixed } from "./DogStatus";
import { ManualOptions, useArmOptions } from "../arm/ArmSettings";
import { ArmHistory, useArmCommand } from "../arm/ArmRecovery";
import Range from "./Range";
import "./arm-control.css";

const limits = { base: 180, shoulder: 90, elbow: 90, wrist: 90, hand: 45 };

export default function ArmControl() {
  const { state, run, inlineError, clearError } = usePanelSession();
  const { notify } = useToast();
  const [preview, setPreview] = useState<Record<string, number>>({});
  const [cleared, setCleared] = useState<string>();
  const { effective: { step } } = useArmOptions();
  const { blocked, send, dialog } = useArmCommand(run);
  const [live, setLive] = useState(false);
  const [pose, setPose] = useState("");
  const { canReconnectArm } = permissions(state);
  const arm = state.status?.arm;
  const feedback = arm?.cached_feedback;
  const disabled = !!blocked;
  const edited = Object.keys(preview);
  const positions = feedback?.position_deg ?? {};

  useEffect(() => {
    if (!state.controlling) setPreview({});
    setCleared(undefined);
    setLive(false);
  }, [state.connected, state.profile?.name, state.controlling, state.reviewing]);

  function adjust(joint: typeof joints[number], sign: number) {
    const value = preview[joint] ?? positions[joint];
    if (live) {
      if (!disabled) void send("arm.jog", { [joint]: sign * step });
    } else if (value != null) {
      setPreview({ ...preview, [joint]: Math.max(-limits[joint], Math.min(limits[joint], value + sign * step)) });
    }
  }

  return <fieldset onInputCapture={clearError} className="panel stack arm-control" aria-label="Arm controls" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setLive(false);
  }}>
    <div className="row arm-heading">
      <h2>Arm targets</h2>
      <span className={live ? "badge error jog-mode" : "badge focus preview-mode"}>{live ? "Live jog" : "Preview"}</span>
      <ManualOptions/>
      <ArmHistory/>
    </div>
    <div className="row arm-feedback">
      <Age sample={feedback}/>
      <span className="badge mono arm-step-chip">Step {step}°</span>
      {arm?.reconnect_required && <button type="button" disabled={!canReconnectArm}
        onClick={() => void run("reconnect_arm")}>Reconnect arm</button>}
    </div>
    {inlineError}
    <div className="joint-list">
      <div className="joint-heading">
        <span>Joint</span><span>Read °</span><span>Preview</span><span>Target °</span><span>Step</span>
      </div>
      {joints.map(joint => {
        const measured = positions[joint];
        const value = preview[joint] ?? positions[joint];
        return <div key={joint} className={"joint-row" + (joint in preview ? " edited" : "")}>
          <label htmlFor={"target-" + joint}>{joint}</label>
          <span className="joint-read mono">{fixed(measured, 1)}</span>
          <Range label={joint + " preview"} min={-limits[joint]} max={limits[joint]} step={0.1}
            value={value} onChange={angle => setPreview({ ...preview, [joint]: angle })}/>
          <input id={"target-" + joint} className="mono" type="number" step="any" min={-limits[joint]} max={limits[joint]}
            aria-label={joint + " target in degrees"} placeholder="Unset" value={cleared === joint ? "" : value ?? ""}
            onBlur={() => setCleared(undefined)} onChange={event => {
              const next = { ...preview };
              setCleared(event.target.value === "" ? joint : undefined);
              if (event.target.value === "") delete next[joint];
              else next[joint] = Number(event.target.value);
              setPreview(next);
            }}/>
          <div className="joint-steps">{[-1, 1].map(direction => {
            const Icon = direction < 0 ? Minus : Plus;
            return <button type="button" key={direction} className={live ? "danger" : ""}
              title={(live ? "Jog " : "Adjust preview · ") + joint + " " + direction * step + "°"}
              disabled={live ? disabled : value == null}
              onKeyDown={event => { if (event.repeat) event.preventDefault(); }}
              onClick={() => adjust(joint, direction)}><Icon size={14} strokeWidth={2}/></button>;
          })}</div>

        </div>;
      })}
    </div>
    <div className="row arm-save-pose">
      <input placeholder="Pose name" aria-label="Pose name" value={pose} onChange={event => setPose(event.target.value)}/>
      <button type="button" disabled={!pose.trim()} onClick={async () => {
        if ((await run("save_pose", { name: pose.trim() })) !== undefined) notify("Pose saved", "ok");
      }}>
        <Bookmark size={14} strokeWidth={1.8}/>Save pose</button>
    </div>
    <div className={live ? "arm-submit stack armed-live" : "arm-submit stack"}>
      <label className={live ? "arm-live-toggle error" : "arm-live-toggle"} title="When enabled, each − or + click immediately moves that joint by one step">
        <input type="checkbox" checked={live} disabled={disabled && !live} onChange={event => setLive(event.target.checked)}/>
        Live jog
      </label>
      <div className="row arm-actions">
        <span className={blocked ? "warn" : "muted"}>
          {blocked || (edited.length ? "Move " + edited.join(", ") : "Adjust any joint target")}
        </span>
        {edited.length > 0 && <button type="button" onClick={() => {
          setPreview({}); setCleared(undefined); clearError();
        }}>Reset</button>}
        <button type="button" className="primary" disabled={disabled || !edited.length}
          onClick={() => void send("arm.move_to", preview, () => setPreview({}))}>Move arm</button>
      </div>
    </div>
    {dialog}
  </fieldset>;
}
