import { expect, it, vi } from "vitest";
import { reportFailure } from "./session";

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
