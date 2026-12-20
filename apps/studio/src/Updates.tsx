import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { call } from "./bridge/client";

const autoKey = "lite3.updates.autoCheck";
const skipKey = "lite3.updates.skippedVersion";
type UpdateInfo = {
  currentVersion: string; latestVersion: string; updateAvailable: boolean;
  releaseUrl: string; downloadUrl: string; assetName?: string; notes: string;
};

export async function checkRelease(manual: boolean) {
  try {
    return { info: await call<UpdateInfo>("check_updates"), error: "" };
  } catch {
    return { info: undefined, error: manual ? "Could not reach GitHub Releases. Check your internet connection." : "" };
  }
}

export function visibleRelease(info: UpdateInfo | undefined, skipped: string) {
  return info?.updateAvailable && info.latestVersion !== skipped ? info : undefined;
}

function useUpdates(version: string) {
  const [automatic, setAutomatic] = useState(() => localStorage.getItem(autoKey) !== "false");
  const [skipped, setSkipped] = useState(() => localStorage.getItem(skipKey) ?? "");
  const [info, setInfo] = useState<UpdateInfo>();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  const check = useCallback(async (manual: boolean) => {
    setChecking(true);
    setError("");
    const result = await checkRelease(manual);
    if (result.info) setInfo(result.info);
    setError(result.error);
    setChecking(false);
  }, []);

  useEffect(() => {
    if (started.current || version === "—") return;
    started.current = true;
    if (automatic) void check(false);
  }, [version, automatic, check]);

  return {
    version, info, automatic, checking, error, check,
    visible: visibleRelease(info, skipped),
    skip(value: string) {
      localStorage.setItem(skipKey, value);
      setSkipped(value);
    },
    toggle(value: boolean) {
      localStorage.setItem(autoKey, String(value));
      setAutomatic(value);
    },
  };
}

const Context = createContext<ReturnType<typeof useUpdates> | null>(null);

export function UpdatesProvider({ version, children }: { version: string; children: ReactNode }) {
  return <Context.Provider value={useUpdates(version)}>{children}</Context.Provider>;
}

function ReleaseLinks({ info, notes }: { info: UpdateInfo; notes?: boolean }) {
  const [error, setError] = useState("");
  async function open(url: string) {
    try {
      await openUrl(url);
      setError("");
    } catch {
      setError("Could not open the release in your browser.");
    }
  }
  return <>
    {notes && <button type="button" onClick={() => open(info.releaseUrl)}>Release notes</button>}
    <button type="button" className="primary" onClick={() => open(info.downloadUrl)}
      title={info.assetName ?? "Open the release page"}>Download</button>
    {error && <span className="field-error" role="alert">{error}</span>}
  </>;
}

export function UpdatePill() {
  const updates = useContext(Context);
  const info = updates?.visible;
  const id = useId();
  if (!info) return null;
  return <>
    <button type="button" className="update-pill" popoverTarget={id}>Update v{info.latestVersion}</button>
    <div id={id} popover="auto" className="update-popover">
      <h2>Lite3 Studio v{info.currentVersion} → v{info.latestVersion}</h2>
      {info.notes && <p>{info.notes}</p>}
      <div className="row">
        <button type="button" popoverTarget={id} popoverTargetAction="hide">Later</button>
        <button type="button" onClick={() => updates.skip(info.latestVersion)}>Skip this version</button>
        <ReleaseLinks info={info} notes/>
      </div>
    </div>
  </>;
}

export function UpdateSettings() {
  const updates = useContext(Context);
  if (!updates) return null;
  const { automatic, version, info, error, checking } = updates;
  return <fieldset className="settings-section update-settings">
    <legend>Updates · v{version}</legend>
    <label><input type="checkbox" checked={automatic} onChange={e => updates.toggle(e.target.checked)}/>
      Check for updates automatically on startup</label>
    <button type="button" disabled={checking} onClick={() => updates.check(true)}>
      {checking ? "Checking…" : "Check for updates"}</button>
    <div className="row" aria-live="polite">
      {error ? <span className="field-error">{error}</span> : !checking && info && (info.updateAvailable ?
        <>v{info.latestVersion} available <ReleaseLinks info={info}/></> : "You're up to date (v" + version + ").")}
    </div>
  </fieldset>;
}
