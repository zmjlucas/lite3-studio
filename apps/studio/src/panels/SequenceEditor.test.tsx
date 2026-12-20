import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Properties } from "./SequenceEditor";
import { draftFor, joints, makeStep, updateDraft, validateStep } from "./sequenceValidation";

it.each(["arm.jog", "arm.move_to"])("renders all joints offline for %s", method => {
  const step = makeStep(method, {}, 2);
  const html = renderToStaticMarkup(<Properties step={step} clear={vi.fn()} apply={vi.fn()}/>);
  for (const key of joints) expect(html).toContain('aria-label="' + key + '"');
  expect(validateStep(step, draftFor(step)).errors).toEqual({});
});

it("changes a jog joint without converting the step to degrees", () => {
  const step = makeStep("arm.jog", {}, 1);
  step.args.elbow = {unit:"rad", value:1};
  let draft = draftFor(step);
  for (const joint of joints) {
    draft = updateDraft(step, draft, joint, "-0.1");
    const {result, errors} = validateStep(step, draft);
    expect(errors).toEqual({});
    expect(result.args).toEqual({[joint]: {unit:"rad", value:-0.1}});
  }
  for (const text of ["", "-", "NaN", "0", "2"]) {
    expect(Object.keys(validateStep(step, {...draft, hand:text}).errors)).toHaveLength(1);
  }
});

it.each([
  ["wait","seconds","0"], ["checkpoint","label"," "], ["dog.turn_right","speed",".31"],
  ["dog.move_left","speed","0.51"], ["dog.move_forward","speed","1.01"],
  ["dog.move_backward","duration","10.01"], ["dog.stand_still","timeout","-1"],
  ["arm.move_to","base","181"], ["arm.move_to","shoulder","-91"], ["arm.move_to","hand","46"],
  ["arm.move_to","speed","360"], ["arm.jog","acceleration","0"], ["arm.jog","tolerance","-2"],
])("rejects %s %s = %s", (method, key, text) => {
  const step = makeStep(method, {}, 2);
  expect(validateStep(step, {...draftFor(step), [key]:text}).errors[key]).toBeTruthy();
});

it("omits blank joints and default interpolation and checks radian limits", () => {
  const step = makeStep("arm.move_to", {}, 2);
  step.args.base = {unit:"rad",value:0};
  const draft = {...draftFor(step),base:""};
  expect(validateStep(step, draft).errors.hand).toBeTruthy();
  const valid = validateStep(step, {...draft,hand:String(Math.PI/4), tolerance:"0"});
  expect(valid.errors).toEqual({});
  expect(valid.result.args).toEqual({hand:{unit:"rad",value:Math.PI/4}, tolerance:{unit:"rad",value:0}});
  expect(validateStep(step, {...draft,hand:"0.8"}).errors.hand).toBeTruthy();
});
