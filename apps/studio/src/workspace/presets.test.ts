import type { DockviewApi } from "dockview";
import { expect, it, vi } from "vitest";
import { applyPreset, presets } from "./presets";

it.each(presets)("restores %s with valid split anchors and activates the first tab", preset => {
  const opened = new Map<string, ReturnType<typeof vi.fn>>();
  const api = {
    clear: vi.fn(() => opened.clear()),
    addPanel({ id, position, inactive, initialHeight, initialWidth }: Parameters<DockviewApi["addPanel"]>[0]) {
      if (position && "referencePanel" in position) {
        expect(opened.has(String(position.referencePanel))).toBe(true);
        expect(inactive).toBe(position.direction === "within");
        if (initialHeight) expect(position.direction).toBe("below");
        if (initialWidth) expect(position.direction).toBe("right");
      }
      expect(opened.has(id)).toBe(false);
      opened.set(id, vi.fn());
    },
    getPanel(id: string) { return {api: {setActive: opened.get(id)}}; },
  };
  opened.set("old-tab", vi.fn());
  applyPreset(api as unknown as DockviewApi, preset);
  expect(opened.has("old-tab")).toBe(false);
  expect([...opened.values()][0]).toHaveBeenCalledOnce();
});
