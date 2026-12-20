export type Angle = {unit:"deg"|"rad",value:number}
export type Parameter = Angle | number | boolean | string
export type Step = {method:string, args:Record<string,Parameter>,group?:string,pose?:string}

const limits: Record<string, number> = { base: 180, shoulder: 90, elbow: 90, wrist: 90, hand: 45 };
export const joints = Object.keys(limits);
const movement = /^dog\.(move|turn)_/;
const deg = (value: number): Angle => ({unit:"deg", value});
export type Draft = Record<string, string | boolean>;

export function makeStep(method:string, target:Record<string,number>, step:number): Step {
  if (method==="wait") return {method,args:{seconds:1}}
  if (method==="checkpoint") return {method,args:{label:"Check position"}}
  const args:Step["args"]=method.startsWith("arm.")?{}:{timeout:30}
  if(movement.test(method)) Object.assign(args,{duration:1,speed:method.startsWith("dog.turn_")?.2:.1})
  if(method==="dog.stand_still" || method.includes("set_")) args.enabled=true
  if(method==="arm.jog") args.elbow=deg(step)
  if(method==="arm.move_to") for (const [key,v] of Object.entries(Object.keys(target).length ? target : {base:0})) args[key]=deg(v)
  return {method,args}
}


export function draftFor(step: Step): Draft {
  const {method, args} = step;
  const draft: Draft = {};
  if ((method === "arm.move_to" && !step.pose) || method === "arm.jog") {
    for (const key of joints) draft[key] = "";
  }
  for (const [key, v] of Object.entries(args)) {
    draft[key] = typeof v === "boolean" ? v : String(typeof v === "object" ? v.value : v);
  }
  if (method === "arm.move_to") draft.interpolation ??= "";
  if (movement.test(method)) draft.group = step.group ?? "";
  return draft;
}

export function updateDraft(step: Step, draft: Draft, key: string, value: string | boolean) {
  const next = {...draft};
  if (step.method === "arm.jog" && joints.includes(key) && value) {
    for (const joint of joints) next[joint] = "";
  }
  next[key] = value;
  return next;
}

export function validateStep(step: Step, draft: Draft) {
  const {method} = step;
  const arm = method.startsWith("arm.");
  const angle = Object.values(step.args).find((v): v is Angle => typeof v === "object")?.unit ?? "deg";
  const scale = angle === "rad" ? Math.PI / 180 : 1;
  const errors: Record<string, string> = {};
  const units: Record<string, string> = {};
  const args: Step["args"] = {};
  const result: Step = {...step, args};
  for (const [key, input] of Object.entries(draft)) {
    if (typeof input === "boolean") { args[key] = input; continue; }
    const text = input.trim();
    if (key === "group") { result.group = text || undefined; continue; }
    if (key === "label") {
      if (!text) errors[key] = "Enter a checkpoint label.";
      args[key] = text;
      continue;
    }
    if (key === "interpolation") { if (text) args[key] = text; continue; }
    const joint = joints.includes(key);
    const angular = arm && (joint || ["speed", "acceleration", "tolerance"].includes(key));
    const turn = method.startsWith("dog.turn_");
    units[key] = angular ? angle + (key === "speed" ? "/s" : key === "acceleration" ? "/s²" : "") :
      key === "speed" ? (turn ? "rad/s" : "m/s") : "s";
    if (joint && !text) continue;
    const value = Number(text);
    if (!text || !Number.isFinite(value) || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) {
      errors[key] = "Enter a finite number.";
    } else if (joint) {
      const jog = method === "arm.jog";
      const max = limits[key] * scale * (jog ? 2 : 1);
      if (Math.abs(value) > max) errors[key] = "Enter a value from −" + max + " to " + max + ".";
      else if (jog && !value) errors[key] = "Enter a nonzero change.";
    } else if (value < 0 || (value === 0 && key !== "tolerance")) {
      errors[key] = key === "tolerance" ? "Enter zero or more." : "Enter a value above zero.";
    } else if (key === "duration" && value > 10) errors[key] = "Maximum duration is 10 s.";
    else if (key === "speed") {
      const max = turn ? 0.3 : /move_(left|right)$/.test(method) ? 0.5 : 1;
      if (arm && value >= 360 * scale) errors[key] = "Speed must be below " + 360 * scale + " " + units[key] + ".";
      if (!arm && value > max) errors[key] = "Maximum speed is " + max + " " + units[key] + ".";
    }
    args[key] = angular ? {unit:angle, value} : value;
  }
  const count = joints.filter(joint => joint in args).length;
  if (method === "arm.jog" && count !== 1) errors.hand = "Enter a change for one joint.";
  if (method === "arm.move_to" && !step.pose && !count) errors.hand = "Enter at least one joint target.";
  return { errors, units, result };
}
