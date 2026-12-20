import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { SessionContext, emptyState, defaultProfile } from "./session";
import { ArmSettingsProvider } from "./arm/ArmSettings";
import { SettingsContent } from "./Settings";
import Connection from "./panels/Connection";
import Deployment from "./panels/Deployment";

it("keeps the saved endpoint and deployment progress in their own utilities", () => {
  const session = { state: emptyState, profile: {...defaultProfile, jump: "gateway.local"},
    open: vi.fn(), edit: vi.fn(), run: vi.fn(), disconnect: vi.fn(), logs: [], progress: ["Inspecting host"] };
  const html = renderToStaticMarkup(<SessionContext.Provider value={session}>
    <Connection/><Deployment/>
  </SessionContext.Provider>);
  expect(html).toContain("gateway.local");
  expect(html).toContain("Inspecting host");
  expect(html).toContain("Requirements");
});

it("shows saved defaults and the tour when replay is available", () => {
  const html = renderToStaticMarkup(<ArmSettingsProvider controlling={false}>
    <SettingsContent theme="dark" onChange={vi.fn()} replay={vi.fn()}/>
  </ArmSettingsProvider>);
  expect(html).toContain("Replay tour");
  expect(html).toContain("Arm defaults");
});
