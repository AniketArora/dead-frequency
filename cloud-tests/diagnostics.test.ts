import { expect, test, vi } from "vitest";
import { choices, connect, measure, reportError } from "../src/metrics";

test("short sessions send coarse device families once and throttle errors by category", () => {
  vi.stubGlobal("navigator", {
    onLine: true,
    userAgent: "Windows Chrome/123.45 private-string",
  });
  vi.stubGlobal("document", { hidden: false });
  const send = vi.fn();
  connect(send);
  const frame = () =>
    measure(
      {} as Parameters<typeof measure>[0],
      {
        renderer: {
          backend: { device: { adapterInfo: { vendor: "NVIDIA model 999" } } },
        },
      } as unknown as Parameters<typeof measure>[1],
      16,
      2,
    );
  try {
    frame();
    reportError("graphics");
    expect(send).not.toHaveBeenCalled();
    choices.device = choices.errors = true;
    frame();
    frame();
    reportError("graphics");
    reportError("graphics");
    reportError("assets");
    expect(send.mock.calls).toEqual([
      [
        {
          kind: "device",
          renderer: "webgpu",
          platform: "Windows",
          browser: "Chrome",
          graphicsFamily: "nvidia",
        },
      ],
      [{ kind: "errors", code: "graphics" }],
      [{ kind: "errors", code: "assets" }],
    ]);
  } finally {
    choices.device = choices.errors = false;
    connect(() => {});
    vi.unstubAllGlobals();
  }
});
