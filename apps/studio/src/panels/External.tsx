import { usePanelSession } from "../usePanelSession";
import { save } from "@tauri-apps/plugin-dialog"
import { useState, useEffect } from "react"
import { Code2, Copy, Download, FileJson } from "lucide-react"
import type { PanelId } from "../workspace/presets"
import { type StudioState } from "../bridge/client"

import { useToast } from "../Toast"
import Dropdown from "../Dropdown"
import Camera from "./Camera"
import SequenceEditor from "./SequenceEditor"
import Recording from "./Recording"

function PythonPreview() {
  const { state, profile, run, inlineError, clearError } = usePanelSession()
  const {notify} = useToast()
  const [mode, setMode] = useState("readable")
  const [code, setCode] = useState("")
  const [error, setError] = useState("")
  const suggested = profile.url || "http://" + profile.host.split("@").pop() + ":" + profile.port
  const [target, setTarget] = useState(suggested)
  const doc = JSON.stringify([state.sequence, state.path, state.modified, state.exportSettings])
  useEffect(() => setTarget(suggested), [suggested])
  useEffect(() => {
    let live = true
    setCode("")
    run("files", {op:"preview", mode, target}, {onError: message => { if (live) setError(message) }}).then(result => {
      if (live && result !== undefined) { setCode(result); setError("") }
    }).catch(e => { if (live) setError(String(e)) })
    return () => { live = false }
  }, [doc, mode, target, run])
  async function write() {
    const path = await save({defaultPath:"sequence.py", filters:[{name:"Python",extensions:["py"]}]})
    if (path && (await run("files", {op:"export",path, mode, target})) !== undefined) {
      notify("Python exported", "ok")
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setError("")
      notify("Python copied", "ok")
    } catch {
      setError("Could not copy to clipboard.")
    }
  }
  return <div onInputCapture={clearError} className="panel stack python-panel">
    <div className="python-header">
    <div className="python-toolbar">
      <Dropdown label="Export style" value={mode} onChange={setMode} options={[
        {value:"readable",label:"Readable Python",icon:Code2},
        {value:"loader",label:"JSON loader",icon:FileJson,detail:"Keep the sequence file beside the script"},
      ]}/>
      <button type="button" disabled={!code} onClick={()=>void copy()}><Copy size={13}/>Copy</button>
      <button type="button" className="primary" disabled={!code} onClick={()=>void write()}><Download size={13}/>Export .py</button>
    </div>
    <label className="python-target">Script target
      <input className="mono" value={target} onChange={e=>setTarget(e.target.value)}/>
    </label>
    </div>
    {state.exportSettings && <div className="python-meta">
      <span className={state.exportSettings.strict?"badge ok":"badge warn"}>
        {state.exportSettings.strict?"Strict":"Relaxed"}
      </span>
      <span className="badge mono" title="Session default arm tolerance (per-step tolerances take priority)">±{state.exportSettings.tolerance.value}°</span>
      <span className="badge mono">{state.exportSettings.completion_frequency} Hz</span>
    </div>}
    {inlineError}
    {error && <span role="alert" className="panel-callout error">{error}</span>}
    <div className="panel-code-wrap">
      <div className="panel-code-head">
        <span className="section-eyebrow"><Code2 size={12}/> Generated Python</span>
      </div>
      <pre className="mono panel-code">{code}</pre>
    </div>
  </div>
}

export default function External({id,state}: {id: PanelId; state: StudioState}) {
  if (id==="wide" || id==="armCamera" || id==="rgb" || id==="depth") return <Camera id={id} state={state}/>
  if (id==="python") return <PythonPreview/>
  if (id==="sequence") return <SequenceEditor/>
  return <Recording timeline={id==="timeline"}/>
}
