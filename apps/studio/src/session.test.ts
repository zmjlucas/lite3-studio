import { expect, it, vi } from "vitest";
import { permissions, emptyState, reportFailure } from "./session";

it("logs failures and sends only session failures to the banner", () => {
  const log = vi.fn();
  const banner = vi.fn();
  const local = vi.fn();
  reportFailure(new Error("bad profile"), { onError: local }, log, banner);
  expect(local).toHaveBeenCalledWith("Error: bad profile");
  reportFailure("file rejected", {}, log, banner);
  expect(banner).not.toHaveBeenCalled();
  reportFailure("lease lost", { global: true }, log, banner);
  expect(banner).toHaveBeenCalledWith("lease lost");
  expect(log).toHaveBeenCalledTimes(3);
});

it("confirms active sessions and permits immediate exit after interruption", () => {
  const live = { ...emptyState, connected: true, status: {} };
  expect(permissions(live).confirmDisconnect).toBe(false);
  expect(permissions({ ...live, recording: "teaching" }).confirmDisconnect).toBe(true);
  expect(permissions({ ...live, controlling: true }).confirmDisconnect).toBe(true);
  const lost = permissions({ ...live, controlling: true, status: null, error: "lost" });
  expect(lost.interrupted).toBe(true);
  expect(lost.confirmDisconnect).toBe(false);
});
