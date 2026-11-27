import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { screenshotBox, closeupBox, captureScale } from "../extension/lib/geometry.js";

const IMAGE = { width: 2880, height: 1800 };

describe("outline placement", () => {
  it("converts an element's CSS-pixel rectangle to screenshot pixels", () => {
    assert.deepEqual(screenshotBox({ x: 1105, y: 744, width: 190, height: 44 }, 2, IMAGE), {
      element_box: { x: 2210, y: 1488, width: 380, height: 88 },
      extends_past_window: false,
    });
  });

  it("rounds fractional positions from zoomed pages to whole pixels", () => {
    assert.deepEqual(screenshotBox({ x: 10.4, y: 20.6, width: 100.2, height: 30.5 }, 1.75, { width: 1000, height: 800 }).element_box,
      { x: 18, y: 36, width: 176, height: 53 });
  });

  it("clamps an element larger than the window and says it was clipped", () => {
    assert.deepEqual(screenshotBox({ x: -50, y: 700, width: 2000, height: 600 }, 2, IMAGE), {
      element_box: { x: 0, y: 1400, width: 2880, height: 400 },
      extends_past_window: true,
    });
  });
});

describe("close-up crop", () => {
  it("pads the outline by 16 CSS pixels and stays inside the image", () => {
    assert.deepEqual(closeupBox({ x: 2210, y: 1488, width: 380, height: 88 }, 2, IMAGE), { x: 2178, y: 1456, width: 444, height: 152 });
    assert.deepEqual(closeupBox({ x: 0, y: 1700, width: 100, height: 100 }, 2, IMAGE), { x: 0, y: 1668, width: 132, height: 132 });
  });
});

describe("capture scale", () => {
  it("comes from the captured image, which can differ from the page's pixel density", () => {
    assert.equal(captureScale({ width: 1280, height: 800 }, { width: 1280, height: 800, device_pixel_ratio: 2 }), 1);
    assert.equal(captureScale({ width: 2560, height: 1600 }, { width: 1280, height: 800, device_pixel_ratio: 2 }), 2);
    assert.equal(captureScale({ width: 2240, height: 1400 }, { width: 1280, height: 800, device_pixel_ratio: 1.75 }), 1.75);
  });
});
