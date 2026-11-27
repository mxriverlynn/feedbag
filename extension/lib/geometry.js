// Maps an element's on-page rectangle onto the captured screenshot, which is in device pixels.

const CLOSEUP_PADDING_CSS_PX = 16;

function clampEdges(left, top, right, bottom, image) {
  const x = Math.max(0, Math.min(image.width, left));
  const y = Math.max(0, Math.min(image.height, top));
  return {
    x,
    y,
    width: Math.max(0, Math.min(image.width, right) - x),
    height: Math.max(0, Math.min(image.height, bottom) - y),
  };
}

export function screenshotBox(rect, devicePixelRatio, image) {
  const left = Math.round(rect.x * devicePixelRatio);
  const top = Math.round(rect.y * devicePixelRatio);
  const right = Math.round((rect.x + rect.width) * devicePixelRatio);
  const bottom = Math.round((rect.y + rect.height) * devicePixelRatio);
  const box = clampEdges(left, top, right, bottom, image);
  const extends_past_window = left < 0 || top < 0 || right > image.width || bottom > image.height;
  return { element_box: box, extends_past_window };
}

export function closeupBox(box, devicePixelRatio, image) {
  const pad = Math.round(CLOSEUP_PADDING_CSS_PX * devicePixelRatio);
  return clampEdges(box.x - pad, box.y - pad, box.x + box.width + pad, box.y + box.height + pad, image);
}

// Chrome does not always capture at the page's devicePixelRatio (headless Chrome captures at 1x), so the scale from
// CSS pixels to screenshot pixels is read from the captured image itself.
export function captureScale(image, viewport) {
  return image.width / viewport.width;
}
