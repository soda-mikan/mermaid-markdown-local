import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const appSource = await readFile(new URL("../src/app.js", import.meta.url), "utf8");

// Execute the real UI event handlers with controlled element dimensions.
// These tests cover the layout math and interactions, not browser CSS rendering.
async function createApp(stored = {}) {
  const elements = new Map();
  function element(id) {
    if (elements.has(id)) return elements.get(id);
    const attributes = new Map();
    const listeners = new Map();
    const classes = new Set();
    const style = { setProperty(name, value) { this[name] = value; } };
    const node = {
      style, dataset: {}, value: "", textContent: "", innerHTML: "",
      clientWidth: 800, clientHeight: 600, offsetHeight: 1000, offsetWidth: 8,
      scrollTop: 0, scrollLeft: 0,
      content: { querySelectorAll: () => [] },
      classList: {
        add: (name) => classes.add(name), remove: (name) => classes.delete(name),
        contains: (name) => classes.has(name),
        toggle(name, force) { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); },
      },
      setAttribute: (name, value) => attributes.set(name, value),
      getAttribute: (name) => attributes.get(name),
      removeAttribute: (name) => attributes.delete(name),
      addEventListener(name, callback) {
        listeners.set(name, [...(listeners.get(name) || []), callback]);
      },
      dispatchEvent(event) {
        for (const callback of listeners.get(event.type) || []) callback(event);
      },
      querySelectorAll: () => [], focus() {}, blur() {},
      setPointerCapture(id) { this.capturedPointer = id; },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1008, height: 608 }),
    };
    elements.set(id, node);
    return node;
  }
  const storage = new Map(Object.entries(stored));
  const frameQueue = [];
  const media = element("media");
  media.matches = false;
  const document = {
    documentElement: element("root"), body: element("body"),
    getElementById: element, querySelectorAll: () => [],
    createElement: (name) => element(`created-${name}`),
  };
  const window = {
    matchMedia: () => media, addEventListener() {},
    setTimeout: () => 1,
    requestAnimationFrame(callback) { frameQueue.push(callback); return frameQueue.length; },
  };
  vm.runInNewContext(appSource, {
    document, window, console, clearTimeout() {},
    localStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    marked: { setOptions() {}, parse: () => "" },
    mermaid: { initialize() {} },
    ResizeObserver: class { observe() {} },
    Event: class { constructor(type) { this.type = type; } },
  });
  await Promise.resolve();
  function flush() { while (frameQueue.length) frameQueue.shift()(); }
  function dispatch(id, type, properties = {}) {
    element(id).dispatchEvent({ type, preventDefault() {}, ...properties });
    flush();
  }
  flush();
  return { element, storage, dispatch, media };
}

test("Viewer zoom centers the scaled document and preserves a reading position", async () => {
  const app = await createApp();
  const viewport = app.element("previewScroll");
  viewport.scrollTop = 250;
  app.element("viewerZoomInput").value = "200";
  app.dispatch("viewerZoomInput", "change");
  assert.equal(app.element("previewStage").style.width, "1600px");
  assert.equal(viewport.scrollLeft, 400);
  assert.equal(viewport.scrollTop, 500);

  // A user can pan, then zoom again without snapping back to the middle.
  viewport.scrollLeft = 600;
  app.element("viewerZoomInput").value = "150";
  app.dispatch("viewerZoomInput", "change");
  assert.equal(viewport.scrollLeft, 350);
  app.dispatch("resetZoomButton", "click");
  assert.equal(viewport.scrollLeft, 0);
  assert.equal(app.element("previewStage").style.width, "800px");
});

test("Viewer remains centered across viewport and mode changes", async () => {
  const app = await createApp();
  app.element("viewerZoomInput").value = "200";
  app.dispatch("viewerZoomInput", "change");
  app.element("previewScroll").clientWidth = 400;
  app.dispatch("media", "change");
  assert.equal(app.element("previewStage").style.width, "800px");
  assert.equal(app.element("previewScroll").scrollLeft, 200);
  app.element("previewScroll").clientWidth = 1280;
  app.dispatch("viewModeButton", "click");
  assert.equal(app.element("previewStage").style.width, "2160px");
  assert.equal(app.element("previewScroll").scrollLeft, 440);
});

test("Zoom accepts numeric input, clamps bounds, and rejects empty or invalid values", async () => {
  const app = await createApp();
  for (const [input, expected] of [["137", 137], ["", 137], ["oops", 137], ["999", 200], ["10", 50]]) {
    app.element("viewerZoomInput").value = input;
    app.dispatch("viewerZoomInput", "change");
    assert.equal(app.element("viewerZoomInput").value, String(expected));
  }
  assert.equal(app.element("zoomOutButton").disabled, true);
});

test("Divider drag supports 25/75, bounds, keyboard reset and stacked layout", async () => {
  const app = await createApp();
  const divider = app.element("paneDivider");
  app.dispatch("paneDivider", "pointerdown", { button: 0, isPrimary: true, pointerId: 1, clientX: 254 });
  assert.equal(divider.getAttribute("aria-valuenow"), "25");
  app.dispatch("paneDivider", "pointermove", { pointerId: 1, clientX: -10 });
  assert.equal(divider.getAttribute("aria-valuenow"), "20");
  app.dispatch("paneDivider", "pointerup", { pointerId: 1 });
  assert.equal(app.element("body").classList.contains("resizing-panes"), false);
  app.dispatch("paneDivider", "keydown", { key: "End" });
  assert.equal(divider.getAttribute("aria-valuenow"), "80");
  app.dispatch("paneDivider", "dblclick");
  assert.equal(divider.getAttribute("aria-valuenow"), "50");

  app.media.matches = true;
  divider.offsetHeight = 8;
  app.dispatch("media", "change");
  assert.equal(divider.getAttribute("aria-orientation"), "horizontal");
  app.dispatch("paneDivider", "keydown", { key: "ArrowUp", shiftKey: true });
  assert.equal(divider.getAttribute("aria-valuenow"), "40");
});

test("Layout settings are local, survive reopening, and invalid settings fall back", async () => {
  const key = "mermaid-markdown-local.layout.v1";
  const app = await createApp({ [key]: JSON.stringify({ zoom: 150, splitRatio: 25 }) });
  assert.equal(app.element("viewerZoomInput").value, "150");
  assert.equal(app.element("paneDivider").getAttribute("aria-valuenow"), "25");
  app.dispatch("resetAppearanceButton", "click");
  assert.deepEqual(JSON.parse(app.storage.get(key)), { zoom: 100, splitRatio: 50 });
  const invalid = await createApp({ [key]: JSON.stringify({ zoom: "garbage", splitRatio: null }) });
  assert.equal(invalid.element("viewerZoomInput").value, "100");
  assert.equal(invalid.element("paneDivider").getAttribute("aria-valuenow"), "50");
});
