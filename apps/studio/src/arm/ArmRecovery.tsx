import { useEffect, useId, useState } from "react";
import { AlertTriangle } from "lucide-react";
import type { ArmOutcome } from "../bridge/client";
import { type Session, useSession } from "../session";
import { Confirm } from "../TopBar";
import { fixed } from "../panels/DogStatus";
import { joints } from "../panels/ArmStatus";
import { useArmOptions } from "./ArmSettings";
import { type ArmMethod, motionOptions, optionError } from "./options";
import { armBlock, differences } from "./recovery";
import "./recovery.css";

function Result({ result }: { result: ArmOutcome }) {
  const readings = differences(result);
  const missed = readings.filter(row => row.outside);
  return <div className="arm-result">
    <div className="row">
      <strong>{result.joint ? "Jog" : "Move"} · {result.phase.replaceAll("_", " ")}</strong>
      {result.tolerance != null && <span className="badge mono">Tolerance {result.tolerance}°</span>}
    </div>
    {result.reason && <p>{result.reason}</p>}
    {readings.length > 0 && <table>
      <thead><tr><th>Joint</th><th>Target °</th><th>Read °</th><th>Error °</th></tr></thead>
      <tbody>{(missed.length ? missed : readings).map(row =>
        <tr key={row.joint} className={row.outside ? "warn" : ""}>
          <td>{row.joint}</td><td className="mono">{fixed(row.target)}</td><td className="mono">{fixed(row.measured)}</td><td className="mono">{fixed(row.error)}</td>
        </tr>)}</tbody>
    </table>}
  </div>;
}

export function ArmHistory() {
  const { state: { armHistory: history = [] } } = useSession();
  const id = useId();
  const failed = history.length && history[0].phase !== "completed";
  return <>
    <button type="button" popoverTarget={id} disabled={!history.length} className={failed ? "warn" : ""}>
      {failed ? <AlertTriangle size={13}/> : null}History ({history.length})
    </button>
    <div id={id} popover="auto" className="panel-popover">
      <h2>Arm history</h2>
      {history.map(item => <Result result={item} key={item.id}/>)}
    </div>
  </>;
}

type Request = { method: ArmMethod; args: ReturnType<typeof motionOptions> & Record<string, unknown> };
type Review = { previous: ArmOutcome; request: Request; sent(): void };

export function useArmCommand(run: Session["run"]) {
  const { state } = useSession();
  const { effective } = useArmOptions();
  const [review, setReview] = useState<Review>();
  const blocked = armBlock(state) || optionError(effective);
  useEffect(() => {
    if (!state.controlling || state.status?.estop) setReview(undefined);
  }, [state.controlling, state.status?.estop]);

  async function submit(request: Request, sent: () => void, confirmed?: string) {
    if (blocked) return;
    const result = await run("execute", { ...request, confirmed });
    if (result?.confirmation) setReview({ previous: result.confirmation, request, sent });
    else if (result !== undefined) sent();
  }

  function send(method: ArmMethod, targets: Record<string, number>, sent = () => {}) {
    return submit({ method, args: { ...targets, ...motionOptions(method, effective) } }, sent);
  }

  const dialog = review && <Confirm title="Review the previous arm action" accept="Send anyway"
    close={() => setReview(undefined)} disabled={!!blocked}
    submit={() => void submit(review.request, review.sent, review.previous.id)}>
    <Result result={review.previous}/>
    <div className="arm-next">
      <strong>{review.request.method === "arm.jog" ? "New jog · relative change" : "New move · target angles"}</strong>
      <p className="mono">{joints.filter(name => name in review.request.args).map(name =>
        name + " " + review.request.args[name] + "°").join(" · ")}</p>
      <p className="mono">{review.request.args.speed}°/s · {review.request.args.acceleration}°/s² · {review.request.args.timeout} s
        {" · "}Tolerance {review.request.args.tolerance}°{review.request.args.interpolation && " · Quintic"}</p>
    </div>
    {blocked && <span className="warn">{blocked}</span>}
    <div className="row"><span>Check the arm before sending.</span>
      <button type="button" className="estop" onClick={() => { setReview(undefined); void run("estop", {}, { global: true }); }}>E-STOP</button>
    </div>
  </Confirm>;
  return { blocked, send, dialog };
}
