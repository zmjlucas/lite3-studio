import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ArmSettingsProvider } from "../arm/ArmSettings";
import type { StudioState } from "../bridge/client";
import { defaultProfile, emptyState, SessionContext } from "../session";
import ArmControl from "./ArmControl";
import ArmStatus from "./ArmStatus";
import DogStatus from "./DogStatus";
import SequenceEditor from "./SequenceEditor";
import TelemetryPlots from "./TelemetryPlots";

function render(panels: ReactNode, data: Partial<StudioState>) {
  const session = {
    state: { ...emptyState, ...data }, profile: defaultProfile,
    run: vi.fn(), edit: vi.fn(), open: vi.fn(), disconnect: vi.fn(), logs: [], progress: [],
  };
  return renderToStaticMarkup(<SessionContext.Provider value={session}>
    <ArmSettingsProvider controlling={false}>{panels}</ArmSettingsProvider>
  </SessionContext.Provider>);
}

it("shows measured positions in the control rows and keeps failed moves in history", () => {
  const html = render(<ArmControl/>, {
    armHistory: [{id: "move", phase: "failed", reason: "Target missed"}],
    status: {arm: {cached_feedback: {fresh: true, position_deg: {elbow: 23.5}}}},
  });
  expect(html).toMatch(/aria-label="elbow preview"[^>]*value="23.5"/);
  expect(html).toMatch(/aria-label="elbow target in degrees"[^>]*value="23.5"/);
  expect(html.match(/popover="auto"/g)).toHaveLength(2);
  expect(html).toContain("Target missed");
});

it("prioritizes the running operation while retaining other results and stale feedback", () => {
  const html = render(<><DogStatus/><ArmStatus/></>, { status: {
    dog: {action: {name: "turn_left", phase: "completed"}, sequence: {phase: "running"},
      feedback: {fresh: false, age_s: 3.25}},
    arm: {cached_feedback: {fresh: true, position_deg: {wrist: -42}}, reconnect_required: true},
  }});
  const summary = html.slice(0, html.indexOf('popover="auto"'));
  expect(summary).toContain("sequence");
  expect(summary).toContain("running");
  expect(html).toContain("turn_left");
  expect(html).toContain("Stale · 3.25 s");
  expect(html).toContain("-42.00");
  expect(html).toContain("Reconnect");
});

it("shows playback charts alongside a saved sequence with its own transport", () => {
  const html = render(<><TelemetryPlots/><SequenceEditor/></>, {
    reviewing: true, sequence: {version: 1, poses: {}, steps: [
      {method: "dog.move_forward", args: {speed: 0.12, duration: 2}},
      {method: "dog.stand_up", args: {}},
    ]},
  });
  expect(html).toContain("PLAYBACK");
  expect(html.match(/<svg [^>]*preserveAspectRatio="none"/g)).toHaveLength(5);
  expect(html).toMatch(/step-list.*dog.stand_up.*step-inspector.*0.12.*seq-transport.*Playback active/);
});
