import { usePanelSession } from "../usePanelSession";
import {useState} from "react"
import {open, save} from "@tauri-apps/plugin-dialog"
import {ArrowDown, ArrowUp, ChevronRight, FilePlus, FolderOpen, Pause, Play, Plus, RotateCcw, Save, StepForward, Trash2} from "lucide-react"
import { permissions } from "../session";
import {useArmOptions} from "../arm/ArmSettings"
import {useToast} from "../Toast"
import {Confirm} from "../TopBar"
import Dropdown from "../Dropdown"
import "./sequence.css"

import { type Angle, type Step, type Parameter, makeStep, draftFor, updateDraft, validateStep } from "./sequenceValidation"
type Doc = {version:number,steps:Step[],poses:Record<string,Record<string,Angle>>,constraints:object}
const dog = ["stand_up","lie_down","move_forward","move_backward","move_left","move_right","turn_left","turn_right","stand_still","toggle_crawl","set_autonomous"]
const methods = [...dog.map(name=>"dog."+name),"arm.move_to","arm.jog","arm.set_adaptive_elasticity","wait","checkpoint"]
const filters = [{name:"Lite3 sequence",extensions:["json"]}]
const format = (v:Parameter) => typeof v==="object" ? v.value+(v.unit==="deg"?"°":" rad"):String(v)

function phaseTone(phase: string) {
  if (phase === "completed" || phase === "ok") return "badge ok mono"
  if (phase === "failed" || phase === "error" || phase === "cancelled" || phase === "timed_out") return "badge error mono"
  if (phase === "running" || phase === "moving" || phase === "preflight") return "badge focus mono"
  return "badge warn mono"
}

export function Properties({step, apply, error, clear}: {
  step: Step; apply: (step: Step) => void; error?: React.ReactNode; clear(): void;
}) {
  const initial = draftFor(step);
  const [draft, setDraft] = useState(initial);
  const {errors, units, result} = validateStep(step, draft);
  const dirty = Object.keys(draft).some(key => draft[key] !== initial[key]);
  return <section className="step-inspector" aria-label="Step properties">
    <div className="step-inspector-head">
      <strong className="mono">{step.pose ?? step.method}</strong>
      {step.pose && <span className="badge mono">pose</span>}
    </div>
    <div className="stack step-fields">
      {step.method === "arm.jog" && <small className="muted">Enter a change to select one joint.</small>}
      {Object.entries(draft).map(([key, value]) => {
        const wide = key === "label" || key === "group";
        function change(next: string | boolean) {
          clear();
          setDraft(updateDraft(step, draft, key, next));
        }
        return <div className="step-parameter" key={key}>
          <span className="step-parameter-name">{key === "group" ? "Continuous group" : key}</span>
          {typeof value === "boolean" ?
            <input aria-label={key} type="checkbox" checked={value} onChange={e => change(e.target.checked)}/> :
            key === "interpolation" ? <Dropdown label="Interpolation" value={value || "default"}
              options={[{value:"default", label:"Default"}, {value:"quintic", label:"Quintic"}]}
              onChange={v => change(v === "default" ? "" : v)}/> :
            <input aria-label={key} className={wide ? "step-text" : "mono"} inputMode={wide ? "text" : "decimal"}
              aria-invalid={!!errors[key]} value={value} onChange={e => change(e.target.value)}/>}
          {!wide && <span className="param-unit mono">{units[key]}</span>}
          {errors[key] && <span className="field-error">{errors[key]}</span>}
        </div>;
      })}
      {error}
      <button type="button" className={dirty ? "step-apply-btn primary" : "step-apply-btn"}
        disabled={!dirty || !!Object.keys(errors).length} onClick={() => apply(result)}>Apply changes</button>
    </div>
  </section>
}

export default function SequenceEditor() {
  const { state,run,open:show, inlineError, clearError } = usePanelSession()
  const {defaults:armDefaults}=useArmOptions()
  const {notify}=useToast()
  const doc:Doc=state.sequence??{version:1,steps:[],poses:{},constraints:{}}
  const [index,select]=useState(0)
  const [method,choose]=useState("dog.stand_up")
  const [replace,setReplace]=useState<{op:string,path?:string}>()
  const evidence=state.evidence
  const selected=doc.steps[index]
  const running=evidence?.phase==="running"
  const blocked=permissions(state).blocked
  const file=(op:string,args:object={})=>run("files",{op,...args,...(op==="open"?{arm_defaults:armDefaults}:{})})
  async function change(steps:Step[],next=index) {
    const updated=await file("edit",{data:{...doc,steps},arm_defaults:steps.length>doc.steps.length?armDefaults:undefined})
    if(updated) select(Math.max(0,Math.min(steps.length-1,next)))
  }
  function add(step:Step){void change([...doc.steps,step],doc.steps.length)}
  function reorder(delta:number) {
    const steps=[...doc.steps]
    steps.splice(index,1)
    if(delta) steps.splice(index+delta,0,selected)
    void change(steps,index+delta)
  }
  async function saveCurrent(){
    if(state.path){
      if((await file("save")) !== undefined) notify("Sequence saved","ok")
    } else {
      await saveAs()
    }
  }
  async function saveAs(){
    const path=await save({defaultPath:state.path||"motion.sequence.json",filters})
    if(path && (await file("save",{path})) !== undefined) notify("Sequence saved","ok")
  }
  async function load(op:string,path?:string){
    if(op==="open" && !path) path=await open({filters})??undefined
    if(op==="open"&&!path)return
    if(state.modified) setReplace({op,path})
    else if(await file(op,{path})) select(0)
  }
  const fileName = state.path?.split(/[\\/]/).pop()??"Untitled"
  return <div onInputCapture={clearError} className="panel sequence-editor stack">
    {!selected && inlineError}
    <div className="seq-toolbar">
      <button type="button" title="New" onClick={()=>load("new")}><FilePlus size={14}/>New</button>
      <button type="button" onClick={()=>load("open")}><FolderOpen size={14}/>Open</button>
      {!!state.recent?.length && <Dropdown label="Recent files" value="" placeholder="Recent"
        onChange={path=>load("open",path)} options={state.recent.map(path=>({
          value:path,label:path.split(/[\\/]/).pop()||path,detail:path,icon:FolderOpen,
        }))}/>}
      <button type="button" onClick={()=>void saveCurrent()}><Save size={14}/>Save</button>
      <button type="button" onClick={()=>void saveAs()}>Save as…</button>
      <button type="button" className="seq-python-btn" onClick={()=>show("python")}>Python <ChevronRight size={12}/></button>
      <span className="seq-file-name mono" title={state.path??"Untitled"}>
        {state.modified && <span className="seq-dirty-dot" role="img" aria-label="Unsaved changes" title="Unsaved changes"/>}
        {fileName}
      </span>
    </div>
    <div className="seq-composer">
      <Dropdown label="Step method" value={method} onChange={choose}
        options={methods.map(value=>({value,label:value}))}/>
      <button
        type="button"
        disabled={running} title="Add step"
        onClick={()=>add(makeStep(method,state.target,armDefaults.step))}
      ><Plus size={14}/>Add step</button>
      <fieldset className="seq-reorder" aria-label="Reorder step">
        <button type="button" disabled={!selected||!index||running} title="Move up" aria-label="Move up" onClick={()=>reorder(-1)}><ArrowUp size={13}/></button>
        <button type="button" disabled={!selected||index+1===doc.steps.length||running} title="Move down" aria-label="Move down" onClick={()=>reorder(1)}><ArrowDown size={13}/></button>
        <button type="button" disabled={!selected||running} title="Remove step" aria-label="Remove step" onClick={()=>reorder(0)}><Trash2 size={13}/></button>
      </fieldset>
    </div>
    {Object.keys(doc.poses).length>0 && <div className="seq-poses">
      <span className="section-eyebrow">Saved poses</span>
      {Object.keys(doc.poses).map(p=><button type="button" key={p} onClick={()=>add({method:"arm.move_to",pose:p,args:{}})}>+ {p}</button>)}
    </div>}
    <div className="steps">
      <div className="step-list">{doc.steps.length===0?<div className="empty">No steps yet</div>:
        doc.steps.map((step,i)=>{
          const tracePhase = evidence?.trace[i]?.phase
          return <button type="button" key={i} className={i===index?"chosen":""} onClick={()=>{clearError();select(i)}}>
            <span className="step-index mono">{String(i+1).padStart(2,"0")}</span>
            <span className="step-name mono">{step.pose??step.method}{step.group?" · "+step.group:""}</span>
            <small className="mono">{Object.entries(step.args).filter(([k])=>k!=="timeout").map(([k,v])=>k+" "+format(v)).join(" · ")}</small>
            {tracePhase ? <span className={phaseTone(tracePhase)}>{tracePhase}</span> :
              <span className="step-marker">{evidence?.next_index===i?"▶":""}</span>}
          </button>
        })}</div>
      {selected && <Properties key={index+JSON.stringify(selected)} step={selected} error={inlineError} clear={clearError}
        apply={s=>void change(doc.steps.map((item,i)=>i===index?s:item))}/>}
    </div>
    {evidence?.trace[index] && <details className="seq-trace"><summary>Step {index+1} outcome · {evidence.trace[index].phase}</summary>
      <pre>{JSON.stringify(evidence.trace[index],null,2)}</pre></details>}
    <div className="seq-transport">
      {evidence?.phase==="checkpoint"?<button type="button" className="primary" onClick={()=>file("confirm")}>Confirm checkpoint</button>:
        <><button type="button" disabled={!!blocked||!selected} onClick={()=>file("step")}><StepForward size={14}/>Step</button>
          <button type="button" className="primary" disabled={!!blocked||!selected} onClick={()=>file("run")}><Play size={14}/>Run</button></>}
      <button type="button" disabled={!running} onClick={()=>file("pause")}><Pause size={14}/>Pause</button>
      <button type="button" disabled={running||!evidence} onClick={()=>file("rewind")} title="Return to step 1" aria-label="Return to step 1"><RotateCcw size={14}/></button>
      <span className="seq-transport-status muted">{evidence?.reason??evidence?.phase??blocked??""}</span>
    </div>
    {replace && <Confirm title="Discard unsaved edits?" accept="Discard" close={()=>setReplace(undefined)}
      submit={()=>{void file(replace.op,{path:replace.path});select(0);setReplace(undefined)}}>The current sequence has unsaved changes.</Confirm>}
  </div>
}
