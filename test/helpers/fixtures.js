import { makePng } from "./png.js";

// The send body pinned in the implementation plan ("Service routes and the send request").
export function sendBody({ id = "5f0c2a9e-3b8d-4c1e-9a77-2d4b6f1e8c03", comments } = {}) {
  return {
    format: "feedbag-send/1",
    draft: {
      id,
      comments: comments ?? [sendComment()],
    },
  };
}

export function sendComment(overrides = {}) {
  return {
    number: 1,
    comment: "Make this button's text larger.",
    created_at: "2026-11-27T14:30:12.400Z",
    url: "http://localhost:5173/checkout",
    viewport: { width: 1440, height: 900, device_pixel_ratio: 2 },
    element_box: { x: 2210, y: 1488, width: 380, height: 88 },
    extends_past_window: false,
    element: {
      selector: "#checkout-form > button.btn-primary",
      tag: "button",
      text: "Place order",
      html_excerpt: '<button class="btn-primary" type="submit">Place order</button>',
      styles: { color: "rgb(255, 255, 255)", "font-size": "14px", "font-weight": "600" },
      embedded_frame: false,
    },
    screenshot_png: makePng(2880, 1800).toString("base64"),
    closeup_png: makePng(412, 120).toString("base64"),
    ...overrides,
  };
}
