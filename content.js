"use strict";

const api = globalThis.__glance;
if (!api) {
  console.error("Glance: link helper missing");
}
const { screenshotUrl, isPlainLeftClick, wrapIndex } = api || {};

if (api && !globalThis.__glanceInstalled) {
  globalThis.__glanceInstalled = true;
  document.addEventListener("click", onClick, true);
}

let viewer = null;

function onClick(event) {
  if (!isPlainLeftClick(event)) return;
  const hit = screenshotFrom(event);
  if (!hit) return;
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  const anchor = hit.anchor;
  const image = hit.image;
  const href = hit.href;
  setTimeout(() => {
    try {
      openViewer({ anchor, image, href });
    } catch (error) {
      console.error("Glance", error);
    }
  }, 0);
}

function screenshotFrom(event) {
  let anchor = null;
  let image = null;

  for (const node of event.composedPath()) {
    if (!(node instanceof Element)) continue;
    if (!image && node.tagName === "IMG") image = node;
    if (node.tagName === "A" && node.href) {
      anchor = node;
      break;
    }
  }

  if (!anchor) return null;
  if (!image) image = anchor.querySelector("img");
  if (!image) return null;

  const href = screenshotUrl(anchor.href);
  if (!href) return null;
  return { anchor, image, href };
}

function galleryFor(anchor) {
  const root =
    anchor.closest(".markdown-body, .js-comment-body, .comment-body") || anchor.parentElement || anchor;
  const items = [];

  for (const link of root.querySelectorAll("a[href]")) {
    const image = link.querySelector("img");
    if (!image) continue;
    const href = screenshotUrl(link.href);
    if (!href) continue;
    items.push({
      href,
      src: image.currentSrc || image.getAttribute("src") || href,
      alt: (image.getAttribute("alt") || "").trim(),
    });
  }

  return items;
}

function openViewer(hit) {
  const items = galleryFor(hit.anchor);
  const href = hit.href;
  let index = items.findIndex((item) => item.href === href);
  if (index < 0) {
    items.unshift({
      href,
      src: hit.image.currentSrc || hit.image.getAttribute("src") || href,
      alt: (hit.image.getAttribute("alt") || "").trim(),
    });
    index = 0;
  }

  if (viewer) viewer.close();

  // A <dialog> cannot hold a shadow root, so a plain element holds both. The
  // shadow root keeps GitHub's styles out, and showModal() keeps the keyboard
  // inside the modal.
  const host = document.createElement("div");
  host.id = "glance-modal";
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = VIEWER_CSS;
  const dialog = document.createElement("dialog");

  const closeButton = iconButton("Close", CLOSE_PATH, "close");
  const prevButton = iconButton("Previous screenshot", PREV_PATH, "prev");
  const nextButton = iconButton("Next screenshot", NEXT_PATH, "next");

  const stage = document.createElement("div");
  stage.className = "stage";
  const image = document.createElement("img");
  image.alt = "";
  image.draggable = false;
  stage.append(image);

  const meta = document.createElement("div");
  meta.className = "meta";
  const caption = document.createElement("p");
  caption.className = "caption";
  const row = document.createElement("p");
  row.className = "row";
  const count = document.createElement("span");
  count.className = "count";
  const openLink = document.createElement("a");
  openLink.textContent = "Open in new tab";
  openLink.target = "_blank";
  openLink.rel = "noopener noreferrer";
  row.append(count, openLink);
  meta.append(caption, row);

  dialog.append(closeButton, prevButton, nextButton, stage, meta);
  shadow.append(style, dialog);

  const htmlOverflow = document.documentElement.style.overflow;

  // Also runs when the browser closes the dialog itself.
  function closeViewer() {
    if (!host.isConnected) return;
    window.removeEventListener("keydown", onKey, true);
    dialog.close(); // Gives focus back to the link.
    host.remove();
    document.documentElement.style.overflow = htmlOverflow;
    if (viewer === state) viewer = null;
  }

  const state = {
    items,
    index,
    request: 0,
    close: closeViewer,
  };
  viewer = state;

  function show(nextIndex) {
    state.index = wrapIndex(nextIndex, 0, items.length);
    state.request += 1;
    const request = state.request;
    const item = items[state.index];
    const several = items.length > 1;

    image.classList.remove("can-zoom");
    stage.classList.remove("is-zoomed");
    image.dataset.request = String(request);
    image.src = item.src;
    image.alt = item.alt;
    caption.textContent = item.alt;
    caption.hidden = item.alt.length === 0;
    count.textContent = `${state.index + 1} of ${items.length}`;
    count.hidden = !several;
    prevButton.hidden = !several;
    nextButton.hidden = !several;
    openLink.href = item.href;
    dialog.setAttribute("aria-label", item.alt || "Screenshot");
    preload(items, state.index);
  }

  function step(delta) {
    if (items.length < 2) return;
    show(state.index + delta);
  }

  function imageOverflows() {
    if (image.clientWidth < 2 || image.clientHeight < 2) return false;
    return image.naturalWidth > image.clientWidth + 1 || image.naturalHeight > image.clientHeight + 1;
  }

  function markZoom() {
    if (viewer !== state) return;
    if (image.dataset.request !== String(state.request)) return;
    if (!image.complete || !image.naturalWidth) return;
    image.classList.toggle("can-zoom", imageOverflows() && !stage.classList.contains("is-zoomed"));
  }

  function toggleZoom() {
    if (stage.classList.contains("is-zoomed")) {
      stage.classList.remove("is-zoomed");
      image.classList.toggle("can-zoom", imageOverflows());
      return;
    }
    if (!image.classList.contains("can-zoom")) return;
    stage.classList.add("is-zoomed");
    image.classList.remove("can-zoom");
  }

  closeButton.addEventListener("click", () => closeViewer());
  prevButton.addEventListener("click", () => step(-1));
  nextButton.addEventListener("click", () => step(1));
  image.addEventListener("click", toggleZoom);
  image.addEventListener("load", () => {
    requestAnimationFrame(markZoom);
  });
  image.addEventListener("error", () => {
    if (image.dataset.request !== String(state.request)) return;
    caption.hidden = false;
    caption.textContent = itemLoadError(items[state.index].alt);
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeViewer();
  });
  dialog.addEventListener("close", closeViewer);

  function onKey(event) {
    if (viewer !== state) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeViewer();
      return;
    }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    event.stopPropagation();
    step(event.key === "ArrowLeft" ? -1 : 1);
  }

  window.addEventListener("keydown", onKey, true);

  document.documentElement.style.overflow = "hidden";
  document.documentElement.append(host);
  show(index);
  dialog.showModal();
  closeButton.focus();
  requestAnimationFrame(markZoom);
}

function itemLoadError(alt) {
  return alt ? `${alt}. This image did not load.` : "This image did not load.";
}

function preload(items, index) {
  for (const delta of [-1, 1]) {
    const item = items[wrapIndex(index, delta, items.length)];
    if (!item || item.src === items[index].src) continue;
    const next = new Image();
    next.src = item.src;
  }
}

function iconButton(label, path, className) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.append(svgIcon(path));
  return button;
}

function svgIcon(pathData) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "22");
  svg.setAttribute("height", "22");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", pathData);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
}

const CLOSE_PATH = "M6 6 L18 18 M18 6 L6 18";
const PREV_PATH = "M14 5 L7 12 L14 19";
const NEXT_PATH = "M10 5 L17 12 L10 19";

// Flat black, white and one aqua, the same as ndre.dev.
const VIEWER_CSS = `
:host {
  all: initial;
}
dialog {
  --bg: #171717;
  --fg: #f3f3f3;
  --muted: #a6a6a6;
  --line: #343434;
  --aqua: #a3d6d3;

  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  border: 0;
  box-sizing: border-box;
  padding: 64px 84px 36px;
  overflow: hidden;
  background: color-mix(in srgb, var(--bg) 95%, transparent);
  color: var(--fg);
  color-scheme: dark;
  font: 14px/1.4 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
}
dialog[open] {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
}
dialog::backdrop {
  background: none;
}
[hidden] {
  display: none !important;
}
.stage {
  width: fit-content;
  min-width: 0;
  min-height: 0;
  max-width: 100%;
  max-height: calc(100vh - 150px);
  overflow: auto;
  border-radius: 12px;
}
.stage img {
  display: block;
  max-width: min(1440px, 100%);
  max-height: calc(100vh - 150px);
  width: auto;
  height: auto;
  user-select: none;
}
.stage img.can-zoom {
  cursor: zoom-in;
}
.stage.is-zoomed img {
  max-width: none;
  max-height: none;
  cursor: zoom-out;
}
button {
  position: absolute;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--bg);
  color: var(--fg);
  cursor: pointer;
}
button:hover {
  border-color: var(--aqua);
  color: var(--aqua);
}
:focus-visible {
  outline: 2px solid var(--aqua);
  outline-offset: 4px;
}
.close {
  top: 16px;
  right: 16px;
}
.prev,
.next {
  top: 50%;
  transform: translateY(-50%);
}
.prev {
  left: 18px;
}
.next {
  right: 18px;
}
.meta {
  max-width: min(760px, 100%);
  text-align: center;
}
.caption,
.row {
  margin: 0;
}
.row {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: 6px;
  color: var(--muted);
  font: 13px/20px ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}
.row a {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: var(--aqua);
  text-underline-offset: 4px;
}
.row a:hover {
  color: var(--aqua);
}
@media (max-width: 720px) {
  dialog {
    padding: 60px 16px 72px;
  }
  .prev,
  .next {
    top: auto;
    bottom: 16px;
    transform: none;
  }
}
@media (prefers-reduced-motion: no-preference) {
  dialog {
    animation: glance-in 120ms ease-out;
  }
}
@keyframes glance-in {
  from { opacity: 0; }
}
`;
