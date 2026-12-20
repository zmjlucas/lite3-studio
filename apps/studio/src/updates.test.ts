import { expect, it, vi } from "vitest";
import { checkRelease, visibleRelease } from "./Updates";
import { call } from "./bridge/client";

vi.mock("./bridge/client", () => ({call: vi.fn()}));

it("reports offline errors only on manual checks", async () => {
  vi.mocked(call).mockRejectedValue(new Error("timeout"));
  expect((await checkRelease(false)).error).toBe("");
  expect((await checkRelease(true)).error).toContain("GitHub Releases");
});

it("shows a newer version after skipping an earlier release", async () => {
  vi.mocked(call).mockResolvedValue({updateAvailable: true, latestVersion:"2.0.0"});
  const {info} = await checkRelease(true);
  expect(visibleRelease(info, "2.0.0")).toBeUndefined();
  expect(visibleRelease(info, "1.1.0")).toEqual(info);
});
