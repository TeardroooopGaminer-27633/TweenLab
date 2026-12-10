(() => {
  "use strict";

  const APP_VERSION = "v2.0.4";

  const EASE_MAP = {
    linear: (t) => t,
    easeIn: (t) => t * t,
    easeOut: (t) => 1 - (1 - t) * (1 - t),
    easeInOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
  };

  const imageCache = new Map();

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function escapeTlText(str) {
    return String(str ?? "")
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/\r/g, "");
  }

  function unescapeTlText(str) {
    return String(str ?? "")
      .replace(/\\n/g, "\n")
      .replace(/\\\\/g, "\\");
  }

  function getCachedImage(src) {
    if (!src) return null;
    if (imageCache.has(src)) {
      const entry = imageCache.get(src);
      return entry.complete ? entry : null;
    }
    const img = new Image();
    img.onload = () => {
      renderStage();
    };
    img.src = src;
    imageCache.set(src, img);
    return img.complete ? img : null;
  }

  function cloneObject(obj) {
    return {
      id: obj.id || `obj_${Math.random().toString(36).slice(2, 8)}`,
      name: obj.name || "shape",
      type: obj.type || "rect",
      x: Number(obj.x) || 0,
      y: Number(obj.y) || 0,
      w: Number(obj.w) || 60,
      h: Number(obj.h) || 60,
      radius: Number(obj.radius) || 30,
      scaleX: Number.isFinite(Number(obj.scaleX)) ? Number(obj.scaleX) : 1,
      scaleY: Number.isFinite(Number(obj.scaleY)) ? Number(obj.scaleY) : 1,
      rotation: Number(obj.rotation) || 0,
      alpha: obj.alpha !== undefined ? clamp(Number(obj.alpha), 0, 1) : 1,
      fill: obj.fill || "#00ff00",
      stroke: obj.stroke || "#000000",
      strokeWidth: Number.isFinite(Number(obj.strokeWidth)) ? Number(obj.strokeWidth) : 4,
      text: obj.text || "",
      fontSize: Number(obj.fontSize) || 28,
      src: obj.src || "",
      points: Array.isArray(obj.points)
        ? obj.points.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }))
        : []
    };
  }

  function createFrame(index, options = {}) {
    return {
      frame: index,
      isKeyframe: Boolean(options.isKeyframe),
      tween: Boolean(options.tween),
      objects: Array.isArray(options.objects) ? options.objects.map(cloneObject) : [],
      codeTweenSource: String(options.codeTweenSource ?? "")
    };
  }

  function createLayer(name, endFrame = 48) {
    const frames = [];
    for (let i = 1; i <= endFrame; i++) {
      frames.push(
        createFrame(i, { isKeyframe: i === 1, tween: false, objects: [], codeTweenSource: "" })
      );
    }
    return {
      name: name || "Layer 1",
      visible: true,
      locked: false,
      frames
    };
  }

  function createDocument(title = "Untitled-1", projectType = "animation-code") {
    const endFrame = 48;
    const normalizedType = projectType === "code-only" ? "code-only" : "animation-code";
    const doc = {
      title,
      projectType: normalizedType,
      width: 800,
      height: 500,
      bgColor: "#ffffff",
      fps: 24,
      endFrame,
      currentFrame: 1,
      activeLayerIndex: 0,
      layers: [createLayer("Layer 1", endFrame)],
      library: [],
      undoStack: [],
      redoStack: []
    };
    pushUndoSnapshot(doc);
    return doc;
  }

  function snapshotState(doc) {
    return {
      projectType: doc.projectType || "animation-code",
      width: doc.width,
      height: doc.height,
      bgColor: doc.bgColor,
      fps: doc.fps,
      endFrame: doc.endFrame,
      currentFrame: doc.currentFrame,
      activeLayerIndex: doc.activeLayerIndex,
      library: doc.library.map(cloneObject),
      layers: doc.layers.map((layer) => ({
        name: layer.name,
        visible: layer.visible,
        locked: layer.locked,
        frames: layer.frames.map((fr) =>
          createFrame(fr.frame, {
            isKeyframe: fr.isKeyframe,
            tween: fr.tween,
            objects: fr.objects,
            codeTweenSource: fr.codeTweenSource
          })
        )
      }))
    };
  }

  function applySnapshot(doc, snap) {
    doc.projectType = snap.projectType || "animation-code";
    doc.width = snap.width;
    doc.height = snap.height;
    doc.bgColor = snap.bgColor;
    doc.fps = snap.fps;
    doc.endFrame = snap.endFrame;
    doc.currentFrame = snap.currentFrame;
    doc.activeLayerIndex = snap.activeLayerIndex;
    doc.library = Array.isArray(snap.library) ? snap.library.map(cloneObject) : [];
    doc.layers = snap.layers.map((layer) => ({
      name: layer.name,
      visible: layer.visible,
      locked: layer.locked,
      frames: layer.frames.map((fr) =>
        createFrame(fr.frame, {
          isKeyframe: fr.isKeyframe,
          tween: fr.tween,
          objects: fr.objects,
          codeTweenSource: fr.codeTweenSource
        })
      )
    }));
  }

  function pushUndoSnapshot(doc) {
    doc.undoStack.push(snapshotState(doc));
    if (doc.undoStack.length > 50) {
      doc.undoStack.shift();
    }
    doc.redoStack = [];
  }

  function serializeDocToTl(doc) {
    const lines = [
      "TWEENLAB_TL_FILE 2.0.4",
      `TITLE ${escapeTlText(doc.title)}`,
      `PROJECT_TYPE ${escapeTlText(doc.projectType || "animation-code")}`,
      `WIDTH ${Number(doc.width) || 800}`,
      `HEIGHT ${Number(doc.height) || 500}`,
      `BG ${escapeTlText(doc.bgColor)}`,
      `FPS ${Number(doc.fps) || 24}`,
      `END_FRAME ${Number(doc.endFrame) || 48}`,
      `CURRENT_FRAME ${Number(doc.currentFrame) || 1}`,
      `ACTIVE_LAYER ${Number(doc.activeLayerIndex) || 0}`,
      `LAYER_COUNT ${doc.layers.length}`
    ];

    doc.layers.forEach((layer, lIdx) => {
      lines.push(
        `LAYER_START ${lIdx} ${escapeTlText(layer.name)} ${layer.visible ? 1 : 0} ${layer.locked ? 1 : 0}`
      );
      lines.push(`FRAME_COUNT ${layer.frames.length}`);

      layer.frames.forEach((fr) => {
        lines.push(`FRAME_START ${fr.frame} ${fr.isKeyframe ? 1 : 0} ${fr.tween ? 1 : 0}`);
        if (fr.codeTweenSource && fr.codeTweenSource.trim().length > 0) {
          lines.push(`CODETWEEN ${escapeTlText(fr.codeTweenSource)}`);
        }
        lines.push(`OBJ_COUNT ${fr.objects.length}`);
        fr.objects.forEach((o) => {
          const ptsStr = o.points
            .map((p) => `${Math.round(p.x * 10) / 10},${Math.round(p.y * 10) / 10}`)
            .join(";");
          lines.push(
            [
              "OBJ",
              escapeTlText(o.id),
              escapeTlText(o.name),
              escapeTlText(o.type),
              o.x,
              o.y,
              o.w,
              o.h,
              o.radius,
              o.scaleX,
              o.scaleY,
              o.rotation,
              o.alpha,
              escapeTlText(o.fill),
              escapeTlText(o.stroke),
              o.strokeWidth,
              o.fontSize,
              escapeTlText(o.text),
              escapeTlText(ptsStr),
              escapeTlText(o.src || "")
            ].join("|")
          );
        });
        lines.push("FRAME_END");
      });

      lines.push("LAYER_END");
    });

    lines.push("TWEENLAB_TL_END");
    return lines.join("\n");
  }

  function parseTlToDoc(rawText, fallbackTitle = "Loaded") {
    const rawLines = String(rawText ?? "").split(/\r?\n/);
    const doc = createDocument(fallbackTitle.replace(/\.tl$/i, ""), "animation-code");
    let currentLayer = null;
    let currentFrame = null;

    for (const line of rawLines) {
      if (!line || line === "TWEENLAB_TL_FILE 2.0.4" || line === "TWEENLAB_TL_END") continue;
      const spaceIdx = line.indexOf(" ");
      const tag = spaceIdx === -1 ? line : line.slice(0, spaceIdx);
      const rest = spaceIdx === -1 ? "" : line.slice(spaceIdx + 1);

      if (tag === "TITLE") {
        doc.title = unescapeTlText(rest) || fallbackTitle;
      } else if (tag === "PROJECT_TYPE") {
        const pt = unescapeTlText(rest);
        doc.projectType = pt === "code-only" ? "code-only" : "animation-code";
      } else if (tag === "WIDTH") {
        doc.width = Math.max(1, Number(rest) || 800);
      } else if (tag === "HEIGHT") {
        doc.height = Math.max(1, Number(rest) || 500);
      } else if (tag === "BG") {
        doc.bgColor = unescapeTlText(rest) || "#ffffff";
      } else if (tag === "FPS") {
        doc.fps = clamp(Number(rest) || 24, 1, 120);
      } else if (tag === "END_FRAME") {
        doc.endFrame = clamp(Number(rest) || 48, 1, 300);
      } else if (tag === "CURRENT_FRAME") {
        doc.currentFrame = Math.max(1, Number(rest) || 1);
      } else if (tag === "ACTIVE_LAYER") {
        doc.activeLayerIndex = Math.max(0, Number(rest) || 0);
      } else if (tag === "LAYER_COUNT") {
        doc.layers = [];
      } else if (tag === "LAYER_START") {
        const parts = rest.split(" ");
        const name =
          unescapeTlText(parts.slice(1, -2).join(" ")) || `Layer ${doc.layers.length + 1}`;
        const visible = parts[parts.length - 2] !== "0";
        const locked = parts[parts.length - 1] === "1";
        currentLayer = { name, visible, locked, frames: [] };
        doc.layers.push(currentLayer);
      } else if (tag === "FRAME_START" && currentLayer) {
        const parts = rest.split(" ");
        const fNum = Number(parts[0]) || currentLayer.frames.length + 1;
        const hasThree = parts.length >= 3;
        const isKeyframe = hasThree ? parts[1] === "1" : fNum === 1;
        const tween = hasThree ? parts[2] === "1" : parts[1] === "1";
        currentFrame = createFrame(fNum, {
          isKeyframe,
          tween,
          objects: [],
          codeTweenSource: ""
        });
        currentLayer.frames.push(currentFrame);
      } else if (tag === "CODETWEEN" && currentFrame) {
        currentFrame.codeTweenSource = unescapeTlText(rest);
      } else if (tag === "OBJ" && currentFrame) {
        const cols = rest.split("|");
        const ptsRaw = unescapeTlText(cols[18] || "");
        const points = ptsRaw
          ? ptsRaw.split(";").map((pair) => {
              const [px, py] = pair.split(",");
              return { x: Number(px) || 0, y: Number(py) || 0 };
            })
          : [];
        currentFrame.isKeyframe = true;
        currentFrame.objects.push(
          cloneObject({
            id: unescapeTlText(cols[1]),
            name: unescapeTlText(cols[2]) || "shape",
            type: unescapeTlText(cols[3]) || "rect",
            x: Number(cols[4]) || 0,
            y: Number(cols[5]) || 0,
            w: Number(cols[6]) || 60,
            h: Number(cols[7]) || 60,
            radius: Number(cols[8]) || 30,
            scaleX: Number(cols[9]) || 1,
            scaleY: Number(cols[10]) || 1,
            rotation: Number(cols[11]) || 0,
            alpha: cols[12] !== undefined ? Number(cols[12]) : 1,
            fill: unescapeTlText(cols[13]) || "#00ff00",
            stroke: unescapeTlText(cols[14]) || "#000000",
            strokeWidth: Number(cols[15]) || 4,
            fontSize: Number(cols[16]) || 28,
            text: unescapeTlText(cols[17]) || "",
            points,
            src: unescapeTlText(cols[19] || "")
          })
        );
      } else if (tag === "FRAME_END") {
        currentFrame = null;
      } else if (tag === "LAYER_END") {
        currentLayer = null;
      }
    }

    if (doc.layers.length === 0) {
      doc.layers.push(createLayer("Layer 1", doc.endFrame));
    }
    doc.layers.forEach((layer) => {
      while (layer.frames.length < doc.endFrame) {
        const nextIdx = layer.frames.length + 1;
        layer.frames.push(
          createFrame(nextIdx, { isKeyframe: false, tween: false, objects: [], codeTweenSource: "" })
        );
      }
      layer.frames[0].isKeyframe = true;
      layer.frames.forEach((fr, idx) => {
        fr.frame = idx + 1;
      });
    });

    doc.activeLayerIndex = clamp(doc.activeLayerIndex, 0, doc.layers.length - 1);
    doc.currentFrame = clamp(doc.currentFrame, 1, doc.endFrame);
    doc.undoStack = [];
    doc.redoStack = [];
    pushUndoSnapshot(doc);
    return doc;
  }

  function promptProjectType(onSelect) {
    const existing = document.getElementById("projectTypeModal");
    if (existing) existing.remove();

    const modal = document.createElement("div");
    modal.id = "projectTypeModal";
    modal.style.position = "fixed";
    modal.style.inset = "0";
    modal.style.background = "rgba(0, 0, 20, 0.72)";
    modal.style.display = "flex";
    modal.style.alignItems = "center";
    modal.style.justifyContent = "center";
    modal.style.zIndex = "9999";

    const box = document.createElement("div");
    box.style.background = "#000070";
    box.style.color = "#00ff00";
    box.style.border = "2px solid #00ff00";
    box.style.padding = "16px";
    box.style.minWidth = "320px";
    box.style.fontFamily = "Consolas, monospace";

    const title = document.createElement("div");
    title.textContent = "Select Project Type";
    title.style.fontWeight = "bold";
    title.style.marginBottom = "12px";

    const btnRow = document.createElement("div");
    btnRow.style.display = "flex";
    btnRow.style.flexDirection = "column";
    btnRow.style.gap = "8px";

    const animBtn = document.createElement("button");
    animBtn.type = "button";
    animBtn.className = "prop-btn";
    animBtn.textContent = "Animation + Code (Stage, Timeline & CodeTween 1)";

    const codeBtn = document.createElement("button");
    codeBtn.type = "button";
    codeBtn.className = "prop-btn";
    codeBtn.textContent = "Code Only (Pro Script Editor)";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "mini-btn";
    cancelBtn.textContent = "Cancel";

    const closeAndRun = (type) => {
      modal.remove();
      if (type && typeof onSelect === "function") {
        onSelect(type);
      }
    };

    animBtn.addEventListener("click", () => closeAndRun("animation-code"));
    codeBtn.addEventListener("click", () => closeAndRun("code-only"));
    cancelBtn.addEventListener("click", () => closeAndRun(null));

    btnRow.appendChild(animBtn);
    btnRow.appendChild(codeBtn);
    btnRow.appendChild(cancelBtn);
    box.appendChild(title);
    box.appendChild(btnRow);
    modal.appendChild(box);
    document.body.appendChild(modal);
  }

  const appState = {
    docs: [],
    activeDocIndex: 0,
    tool: "select",
    strokeColor: "#000000",
    fillColor: "#00ff00",
    strokeSize: 4,
    toolOpacity: 1,
    fontSize: 28,
    zoom: 1,
    showGrid: false,
    showCamera: false,
    isPlaying: false,
    selectedObjectId: null,
    drawingObj: null,
    dragOffset: null,
    resizeState: null,
    lastPlayTick: 0
  };

  function getDoc() {
    return appState.docs[appState.activeDocIndex] || null;
  }

  function getActiveLayer(doc = getDoc()) {
    if (!doc || !doc.layers.length) return null;
    doc.activeLayerIndex = clamp(doc.activeLayerIndex, 0, doc.layers.length - 1);
    return doc.layers[doc.activeLayerIndex];
  }

  function getCurrentFrame(layer, frameNum, doc = getDoc()) {
    if (!layer || !Array.isArray(layer.frames) || !layer.frames.length) return null;
    const maxF = doc ? doc.endFrame : layer.frames.length;
    const idx = clamp(
      (Number(frameNum) || 1) - 1,
      0,
      Math.min(layer.frames.length - 1, maxF - 1)
    );
    return layer.frames[idx] || null;
  }

  function logOutput(msg) {
    const consoleEl = document.getElementById("outputConsole");
    if (!consoleEl) return;
    const stamp = new Date().toLocaleTimeString();
    consoleEl.textContent += `[${stamp}] ${msg}\n`;
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }

  function setStatus(msg) {
    const el = document.getElementById("statusText");
    if (el) el.textContent = msg;
  }

  function setupProCodeWorkspace() {
    const stageArea = document.querySelector(".stage-area");
    if (!stageArea || document.getElementById("proCodeWorkspace")) return;

    const proBox = document.createElement("div");
    proBox.id = "proCodeWorkspace";
    proBox.style.display = "none";
    proBox.style.flexDirection = "column";
    proBox.style.flex = "1";
    proBox.style.minHeight = "0";
    proBox.style.padding = "8px";
    proBox.style.gap = "8px";

    const topRow = document.createElement("div");
    topRow.style.display = "flex";
    topRow.style.alignItems = "center";
    topRow.style.gap = "8px";

    const badge = document.createElement("span");
    badge.textContent = "CodeTween 1 — Pro Script";
    badge.style.fontWeight = "bold";

    const runProBtn = document.createElement("button");
    runProBtn.type = "button";
    runProBtn.id = "btnRunProCode";
    runProBtn.className = "prop-btn";
    runProBtn.textContent = "Run Script";

    const togglePreviewBtn = document.createElement("button");
    togglePreviewBtn.type = "button";
    togglePreviewBtn.id = "btnToggleProCanvas";
    togglePreviewBtn.className = "mini-btn";
    togglePreviewBtn.textContent = "Stage Preview";

    topRow.appendChild(badge);
    topRow.appendChild(runProBtn);
    topRow.appendChild(togglePreviewBtn);

    const proEditor = document.createElement("textarea");
    proEditor.id = "proCodeEditor";
    proEditor.style.flex = "1";
    proEditor.style.minHeight = "180px";
    proEditor.style.width = "100%";
    proEditor.style.boxSizing = "border-box";
    proEditor.style.fontFamily = 'Consolas, "Courier New", monospace';
    proEditor.style.fontSize = "13px";
    proEditor.placeholder =
      '// Tweenlab Code Only (Pro)\ncreateCircle("ball", 160, 220, 32, "#00ff00")\nmoveTo("ball", 420, 220, 1.0, "easeInOut")';

    const proPreviewWrap = document.createElement("div");
    proPreviewWrap.id = "proStagePreviewWrap";
    proPreviewWrap.style.display = "none";
    proPreviewWrap.style.maxHeight = "220px";
    proPreviewWrap.style.overflow = "auto";
    proPreviewWrap.style.border = "1px solid currentColor";

    proBox.appendChild(topRow);
    proBox.appendChild(proEditor);
    proBox.appendChild(proPreviewWrap);
    stageArea.appendChild(proBox);

    runProBtn.addEventListener("click", () => {
      const doc = getDoc();
      const layer = getActiveLayer(doc);
      if (!doc || !layer) return;
      const fr = ensureEditableFrameObjects(layer, doc.currentFrame, doc);
      if (!fr) return;
      fr.codeTweenSource = proEditor.value;
      const outEditor = document.getElementById("codeTweenEditor");
      if (outEditor) outEditor.value = proEditor.value;
      pushUndoSnapshot(doc);
      renderAll();
      logOutput(`Ran Pro CodeTween 1 script on Frame ${doc.currentFrame}`);
      setStatus(`Executed script • ${doc.title}.tl`);
    });

    togglePreviewBtn.addEventListener("click", () => {
      const shown = proPreviewWrap.style.display !== "none";
      proPreviewWrap.style.display = shown ? "none" : "block";
      syncProjectModeUI();
    });

    proEditor.addEventListener("input", () => {
      const doc = getDoc();
      const layer = getActiveLayer(doc);
      if (!doc || !layer) return;
      const fr = getCurrentFrame(layer, doc.currentFrame, doc);
      if (fr) fr.codeTweenSource = proEditor.value;
    });
  }

  function syncProjectModeUI() {
    const doc = getDoc();
    const proBox = document.getElementById("proCodeWorkspace");
    const viewport = document.querySelector(".stage-viewport");
    const proPreviewWrap = document.getElementById("proStagePreviewWrap");
    const canvasWrapper = document.getElementById("canvasWrapper");
    const leftDock = document.getElementById("leftToolsDock");
    if (!doc) return;

    const isCodeOnly = doc.projectType === "code-only";
    if (leftDock) leftDock.style.display = isCodeOnly ? "none" : "";

    if (proBox && viewport) {
      if (isCodeOnly) {
        proBox.style.display = "flex";
        if (proPreviewWrap && proPreviewWrap.style.display !== "none" && canvasWrapper) {
          if (canvasWrapper.parentElement !== proPreviewWrap) {
            proPreviewWrap.appendChild(canvasWrapper);
          }
          viewport.style.display = "none";
        } else {
          viewport.style.display = "none";
        }
      } else {
        proBox.style.display = "none";
        viewport.style.display = "";
        if (canvasWrapper && canvasWrapper.parentElement !== viewport) {
          viewport.appendChild(canvasWrapper);
        }
      }
    }

    const proEditor = document.getElementById("proCodeEditor");
    const layer = getActiveLayer(doc);
    const fr = getCurrentFrame(layer, doc.currentFrame, doc);
    if (proEditor && fr && document.activeElement !== proEditor) {
      proEditor.value = fr.codeTweenSource || "";
    }
  }

  function getObjectBoxSize(obj) {
    if (obj.type === "oval") {
      const r = Math.max(
        8,
        Number(obj.radius) || Math.min(Math.abs(obj.w), Math.abs(obj.h)) / 2 || 25
      );
      return { w: r * 2, h: r * 2 };
    }
    return {
      w: Math.max(16, Math.abs(Number(obj.w) || 60)),
      h: Math.max(16, Math.abs(Number(obj.h) || 60))
    };
  }

  function hitTestResizeHandle(pt, obj) {
    if (!obj || obj.id !== appState.selectedObjectId) return null;
    const box = getObjectBoxSize(obj);
    const halfW = (box.w * Math.abs(obj.scaleX || 1)) / 2;
    const halfH = (box.h * Math.abs(obj.scaleY || 1)) / 2;
    const handleR = 9;

    const handles = [
      { key: "nw", x: obj.x - halfW, y: obj.y - halfH },
      { key: "ne", x: obj.x + halfW, y: obj.y - halfH },
      { key: "se", x: obj.x + halfW, y: obj.y + halfH },
      { key: "sw", x: obj.x - halfW, y: obj.y + halfH }
    ];

    for (const h of handles) {
      if (Math.abs(pt.x - h.x) <= handleR && Math.abs(pt.y - h.y) <= handleR) {
        return h.key;
      }
    }
    return null;
  }

  function renderObjectInspector() {
    const body = document.getElementById("objectInspectorBody");
    const doc = getDoc();
    const layer = getActiveLayer(doc);
    if (!body || !doc || !layer) return;

    const objs = evaluateLayerObjectsAtFrame(layer, doc.currentFrame, doc.fps);
    const target = objs.find((o) => o.id === appState.selectedObjectId);

    if (!target) {
      body.innerHTML = `<p class="muted">Select an object with Free Transform (V or Q) to resize or rotate.</p>`;
      return;
    }

    body.innerHTML = `
      <div class="prop-group">
        <div class="prop-group-title">▾ ${escapeTlText(target.name)} (${escapeTlText(target.type)})</div>
        <div class="prop-row">
          <label for="objPropW">W</label>
          <input type="number" id="objPropW" min="4" max="2000" value="${Math.round(target.w)}" />
          <label for="objPropH">H</label>
          <input type="number" id="objPropH" min="4" max="2000" value="${Math.round(target.h)}" />
        </div>
        <div class="prop-row">
          <label for="objPropX">X</label>
          <input type="number" id="objPropX" value="${Math.round(target.x)}" />
          <label for="objPropY">Y</label>
          <input type="number" id="objPropY" value="${Math.round(target.y)}" />
        </div>
        <div class="prop-row">
          <label for="objPropRot">Rot</label>
          <input type="number" id="objPropRot" value="${Math.round(target.rotation)}" />
          <label for="objPropAlpha">Alpha</label>
          <input type="number" id="objPropAlpha" min="0" max="1" step="0.05" value="${target.alpha}" />
        </div>
      </div>
    `;

    const applyObjEdit = () => {
      const fr = ensureEditableFrameObjects(layer, doc.currentFrame, doc);
      if (!fr) return;
      const editable = fr.objects.find((o) => o.id === target.id);
      if (!editable) return;

      const wEl = document.getElementById("objPropW");
      const hEl = document.getElementById("objPropH");
      const xEl = document.getElementById("objPropX");
      const yEl = document.getElementById("objPropY");
      const rotEl = document.getElementById("objPropRot");
      const alEl = document.getElementById("objPropAlpha");

      if (wEl) {
        editable.w = Math.max(4, Number(wEl.value) || editable.w);
        if (editable.type === "oval") editable.radius = editable.w / 2;
      }
      if (hEl) {
        editable.h = Math.max(4, Number(hEl.value) || editable.h);
        if (editable.type === "oval") editable.radius = Math.min(editable.w, editable.h) / 2;
      }
      if (xEl) editable.x = Number(xEl.value) || 0;
      if (yEl) editable.y = Number(yEl.value) || 0;
      if (rotEl) editable.rotation = Number(rotEl.value) || 0;
      if (alEl) editable.alpha = clamp(Number(alEl.value) ?? 1, 0, 1);

      pushUndoSnapshot(doc);
      renderAll();
    };

    ["objPropW", "objPropH", "objPropX", "objPropY", "objPropRot", "objPropAlpha"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", applyObjEdit);
    });
  }

  function runCodeTweenScript(scriptText, baseObjects, fps, frameNum) {
    const objects = baseObjects.map(cloneObject);
    const byName = new Map();
    objects.forEach((o) => byName.set(o.name, o));

    const currentTime = Math.max(0, (frameNum - 1) / Math.max(1, fps));
    const lines = String(scriptText || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("//") && !l.startsWith("#"));

    let cursorTime = 0;

    const splitArgs = (argStr) => {
      const args = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < argStr.length; i++) {
        const ch = argStr[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === "," && !inQuotes) {
          args.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
      if (cur.trim().length > 0) args.push(cur.trim());
      return args.map((a) => {
        if (a.startsWith('"') && a.endsWith('"') && a.length >= 2) {
          return a.slice(1, -1);
        }
        const num = Number(a);
        return Number.isNaN(num) ? a : num;
      });
    };

    for (const line of lines) {
      const match = line.match(/^([a-zA-Z0-9_]+)\((.*)\)$/);
      if (!match) continue;
      const cmd = match[1];
      const args = splitArgs(match[2]);

      if (cmd === "createCircle") {
        const [name, x, y, radius, color] = args;
        const objName = String(name || `circle_${objects.length + 1}`);
        const r = Math.max(4, Number(radius) || 32);
        const obj = cloneObject({
          id: `ct_${objName}`,
          name: objName,
          type: "oval",
          x: Number(x) || 160,
          y: Number(y) || 220,
          radius: r,
          w: r * 2,
          h: r * 2,
          fill: typeof color === "string" ? color : "#00ff00",
          stroke: "#000000",
          strokeWidth: 2
        });
        byName.set(objName, obj);
        const existingIdx = objects.findIndex((item) => item.name === objName);
        if (existingIdx >= 0) objects[existingIdx] = obj;
        else objects.push(obj);
      } else if (cmd === "createBox") {
        const [name, x, y, w, h, color] = args;
        const objName = String(name || `box_${objects.length + 1}`);
        const width = Math.max(4, Number(w) || 90);
        const height = Math.max(4, Number(h) || 70);
        const obj = cloneObject({
          id: `ct_${objName}`,
          name: objName,
          type: "rect",
          x: Number(x) || 120,
          y: Number(y) || 110,
          w: width,
          h: height,
          fill: typeof color === "string" ? color : "#00a8ff",
          stroke: "#000000",
          strokeWidth: 2
        });
        byName.set(objName, obj);
        const existingIdx = objects.findIndex((item) => item.name === objName);
        if (existingIdx >= 0) objects[existingIdx] = obj;
        else objects.push(obj);
      } else if (cmd === "wait") {
        cursorTime += Math.max(0, Number(args[0]) || 0);
      } else if (cmd === "moveTo" || cmd === "scaleTo" || cmd === "rotateTo" || cmd === "fadeTo") {
        const target = byName.get(String(args[0] || ""));
        let dur = 1;
        let easeName = "linear";

        if (cmd === "moveTo" || cmd === "scaleTo") {
          dur = Math.max(0.01, Number(args[3]) || 1);
          easeName = String(args[4] || "linear");
        } else {
          dur = Math.max(0.01, Number(args[2]) || 1);
          easeName = String(args[3] || "linear");
        }

        const startT = cursorTime;
        const endT = cursorTime + dur;
        const rawProgress = (currentTime - startT) / dur;
        const eased = (EASE_MAP[easeName] || EASE_MAP.linear)(clamp(rawProgress, 0, 1));

        if (target && currentTime >= startT) {
          if (cmd === "moveTo") {
            const tx = Number(args[1]);
            const ty = Number(args[2]);
            if (!Number.isNaN(tx)) target.x = lerp(target.x, tx, eased);
            if (!Number.isNaN(ty)) target.y = lerp(target.y, ty, eased);
          } else if (cmd === "scaleTo") {
            const sx = Number(args[1]);
            const sy = Number(args[2]);
            if (!Number.isNaN(sx)) target.scaleX = lerp(target.scaleX, sx, eased);
            if (!Number.isNaN(sy)) target.scaleY = lerp(target.scaleY, sy, eased);
          } else if (cmd === "rotateTo") {
            const ang = Number(args[1]);
            if (!Number.isNaN(ang)) target.rotation = lerp(target.rotation, ang, eased);
          } else if (cmd === "fadeTo") {
            const al = Number(args[1]);
            if (!Number.isNaN(al)) target.alpha = clamp(lerp(target.alpha, al, eased), 0, 1);
          }
        }

        cursorTime = endT;
      }
    }

    return objects;
  }

  function findKeyframeIndices(layer, targetIdx) {
    let prevKeyIdx = -1;
    let nextKeyIdx = -1;

    for (let i = targetIdx; i >= 0; i--) {
      if (layer.frames[i].isKeyframe || i === 0) {
        prevKeyIdx = i;
        break;
      }
    }
    for (let i = targetIdx + 1; i < layer.frames.length; i++) {
      if (layer.frames[i].isKeyframe) {
        nextKeyIdx = i;
        break;
      }
    }

    return { prevKeyIdx, nextKeyIdx };
  }

  function evaluateLayerObjectsAtFrame(layer, frameNum, fps) {
    if (!layer || !layer.visible) return [];
    const targetIdx = clamp(frameNum - 1, 0, layer.frames.length - 1);
    const curFrame = layer.frames[targetIdx];
    if (!curFrame) return [];

    const { prevKeyIdx, nextKeyIdx } = findKeyframeIndices(layer, targetIdx);
    let baseObjs = [];

    if (curFrame.isKeyframe) {
      baseObjs = curFrame.objects.map(cloneObject);
    } else if (prevKeyIdx !== -1 && nextKeyIdx !== -1 && layer.frames[prevKeyIdx].tween) {
      const startObjs = layer.frames[prevKeyIdx].objects;
      const endObjs = layer.frames[nextKeyIdx].objects;
      const span = Math.max(1, nextKeyIdx - prevKeyIdx);
      const t = clamp((targetIdx - prevKeyIdx) / span, 0, 1);

      baseObjs = startObjs.map((sObj, idx) => {
        const eObj =
          endObjs.find((item) => item.id === sObj.id) ||
          endObjs.find((item) => item.name === sObj.name) ||
          endObjs[idx] ||
          sObj;
        const out = cloneObject(sObj);
        out.x = lerp(sObj.x, eObj.x, t);
        out.y = lerp(sObj.y, eObj.y, t);
        out.w = lerp(sObj.w, eObj.w, t);
        out.h = lerp(sObj.h, eObj.h, t);
        out.radius = lerp(sObj.radius, eObj.radius, t);
        out.scaleX = lerp(sObj.scaleX, eObj.scaleX, t);
        out.scaleY = lerp(sObj.scaleY, eObj.scaleY, t);
        out.rotation = lerp(sObj.rotation, eObj.rotation, t);
        out.alpha = lerp(sObj.alpha, eObj.alpha, t);
        return out;
      });
    } else if (prevKeyIdx !== -1) {
      baseObjs = layer.frames[prevKeyIdx].objects.map(cloneObject);
    }

    const scriptSource =
      curFrame.codeTweenSource && curFrame.codeTweenSource.trim().length > 0
        ? curFrame.codeTweenSource
        : prevKeyIdx !== -1
          ? layer.frames[prevKeyIdx].codeTweenSource
          : "";

    if (scriptSource && scriptSource.trim().length > 0) {
      baseObjs = runCodeTweenScript(scriptSource, baseObjs, fps, frameNum);
    }

    return baseObjs;
  }

  function ensureEditableFrameObjects(layer, frameNum, doc) {
    const idx = clamp(frameNum - 1, 0, layer.frames.length - 1);
    const fr = layer.frames[idx];
    if (!fr) return null;

    if (!fr.isKeyframe) {
      fr.isKeyframe = true;
      fr.objects = evaluateLayerObjectsAtFrame(layer, frameNum, doc.fps).map(cloneObject);
    }
    return fr;
  }

  function drawObject(ctx, obj) {
    ctx.save();
    ctx.globalAlpha = clamp(Number(obj.alpha) ?? 1, 0, 1);
    ctx.translate(Number(obj.x) || 0, Number(obj.y) || 0);
    ctx.rotate(((Number(obj.rotation) || 0) * Math.PI) / 180);
    ctx.scale(Number(obj.scaleX) || 1, Number(obj.scaleY) || 1);

    ctx.fillStyle = obj.fill || "#00ff00";
    ctx.strokeStyle = obj.stroke || "#000000";
    ctx.lineWidth = Number(obj.strokeWidth) || 4;

    if (obj.type === "image" && obj.src) {
      const img = getCachedImage(obj.src);
      const w = Math.max(8, Number(obj.w) || 120);
      const h = Math.max(8, Number(obj.h) || 90);
      if (img) {
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
      } else {
        ctx.strokeRect(-w / 2, -h / 2, w, h);
      }
    } else if (obj.type === "oval") {
      const r = Math.max(
        4,
        Number(obj.radius) || Math.min(Math.abs(obj.w), Math.abs(obj.h)) / 2 || 25
      );
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      if (ctx.lineWidth > 0) ctx.stroke();
    } else if (obj.type === "line") {
      ctx.beginPath();
      ctx.moveTo(-obj.w / 2, -obj.h / 2);
      ctx.lineTo(obj.w / 2, obj.h / 2);
      ctx.stroke();
    } else if (obj.type === "brush" || obj.type === "pencil") {
      if (obj.points && obj.points.length > 1) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(obj.points[0].x - obj.x, obj.points[0].y - obj.y);
        for (let i = 1; i < obj.points.length; i++) {
          ctx.lineTo(obj.points[i].x - obj.x, obj.points[i].y - obj.y);
        }
        ctx.stroke();
      }
    } else if (obj.type === "text") {
      ctx.font = `${Number(obj.fontSize) || 28}px Consolas, monospace`;
      ctx.fillText(obj.text || "Tweenlab", -obj.w / 2, obj.h / 4);
    } else {
      const w = Number(obj.w) || 60;
      const h = Number(obj.h) || 60;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      if (ctx.lineWidth > 0) ctx.strokeRect(-w / 2, -h / 2, w, h);
    }

    if (obj.id === appState.selectedObjectId && !appState.isPlaying) {
      const box = getObjectBoxSize(obj);
      const halfW = box.w / 2;
      const halfH = box.h / 2;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#00ff00";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-halfW - 4, -halfH - 4, box.w + 8, box.h + 8);
      ctx.setLineDash([]);

      const corners = [
        [-halfW - 4, -halfH - 4],
        [halfW + 4, -halfH - 4],
        [halfW + 4, halfH + 4],
        [-halfW - 4, halfH + 4]
      ];
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#000070";
      corners.forEach(([cx, cy]) => {
        ctx.fillRect(cx - 4, cy - 4, 8, 8);
        ctx.strokeRect(cx - 4, cy - 4, 8, 8);
      });
      ctx.restore();
    }

    ctx.restore();
  }

  function renderStage() {
    const doc = getDoc();
    const canvas = document.getElementById("stageCanvas");
    if (!doc || !canvas) return;

    canvas.width = doc.width;
    canvas.height = doc.height;

    const wrapper = document.getElementById("canvasWrapper");
    if (wrapper) {
      wrapper.style.transform = `scale(${appState.zoom})`;
      wrapper.style.transformOrigin = "top left";
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = doc.bgColor || "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (appState.showGrid) {
      ctx.save();
      ctx.strokeStyle = "rgba(0, 0, 112, 0.16)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= canvas.width; x += 25) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y <= canvas.height; y += 25) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    const chkOnion = document.getElementById("chkOnion");
    if (chkOnion && chkOnion.checked && doc.currentFrame > 1) {
      doc.layers.forEach((layer) => {
        const prevObjs = evaluateLayerObjectsAtFrame(layer, doc.currentFrame - 1, doc.fps);
        prevObjs.forEach((o) => {
          const ghost = cloneObject(o);
          ghost.alpha = 0.25;
          drawObject(ctx, ghost);
        });
      });
    }

    for (let i = doc.layers.length - 1; i >= 0; i--) {
      const objs = evaluateLayerObjectsAtFrame(doc.layers[i], doc.currentFrame, doc.fps);
      objs.forEach((obj) => drawObject(ctx, obj));
    }

    if (appState.drawingObj && appState.drawingObj.obj) {
      drawObject(ctx, appState.drawingObj.obj);
    }

    if (appState.showCamera) {
      ctx.save();
      ctx.strokeStyle = "#000070";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
      ctx.restore();
    }
  }

  function setupOutputScriptUI() {
    const outPanel = document.getElementById("tl-output");
    if (!outPanel) return;

    if (!document.getElementById("codeTweenEditor")) {
      const bar = document.createElement("div");
      bar.style.display = "flex";
      bar.style.gap = "8px";
      bar.style.padding = "6px 12px 0";

      const runBtn = document.createElement("button");
      runBtn.type = "button";
      runBtn.id = "btnRunCodeTween";
      runBtn.className = "mini-btn";
      runBtn.textContent = "Run Code";

      const clearLogBtn = document.createElement("button");
      clearLogBtn.type = "button";
      clearLogBtn.id = "btnClearOutput";
      clearLogBtn.className = "mini-btn";
      clearLogBtn.textContent = "Clear Log";

      bar.appendChild(runBtn);
      bar.appendChild(clearLogBtn);

      const editor = document.createElement("textarea");
      editor.id = "codeTweenEditor";
      editor.rows = 4;
      editor.placeholder =
        'createCircle("ball", 160, 220, 32, "#00ff00")\nmoveTo("ball", 420, 220, 1.0, "easeInOut")';
      editor.style.width = "calc(100% - 24px)";
      editor.style.margin = "6px 12px";
      editor.style.fontFamily = "Consolas, monospace";
      editor.style.fontSize = "12px";

      outPanel.insertBefore(editor, outPanel.firstChild);
      outPanel.insertBefore(bar, outPanel.firstChild);

      runBtn.addEventListener("click", () => {
        const doc = getDoc();
        const layer = getActiveLayer(doc);
        if (!doc || !layer) return;
        const fr = ensureEditableFrameObjects(layer, doc.currentFrame, doc);
        if (!fr) return;
        fr.codeTweenSource = editor.value;
        const proEditor = document.getElementById("proCodeEditor");
        if (proEditor) proEditor.value = editor.value;
        pushUndoSnapshot(doc);
        renderAll();
        logOutput(`Executed CodeTween 1 on Frame ${doc.currentFrame}`);
      });

      clearLogBtn.addEventListener("click", () => {
        const consoleEl = document.getElementById("outputConsole");
        if (consoleEl) consoleEl.textContent = "";
      });
    }
  }

  function syncCodeTweenEditorFromFrame() {
    const editor = document.getElementById("codeTweenEditor");
    const proEditor = document.getElementById("proCodeEditor");
    const doc = getDoc();
    const layer = getActiveLayer(doc);
    if (!doc || !layer) return;
    const fr = getCurrentFrame(layer, doc.currentFrame, doc);
    const val = fr ? fr.codeTweenSource || "" : "";
    if (editor && document.activeElement !== editor) editor.value = val;
    if (proEditor && document.activeElement !== proEditor) proEditor.value = val;
  }

  function renderLibraryList() {
    const listEl = document.getElementById("libraryList");
    const doc = getDoc();
    if (!listEl || !doc) return;
    listEl.innerHTML = "";
    doc.library.forEach((item) => {
      const li = document.createElement("li");
      li.textContent = `${item.name} (${item.type})`;
      li.style.cursor = "pointer";
      li.addEventListener("click", () => {
        const layer = getActiveLayer(doc);
        if (!layer || layer.locked) return;
        const fr = ensureEditableFrameObjects(layer, doc.currentFrame, doc);
        if (!fr) return;
        const placed = cloneObject(item);
        placed.id = `obj_${Math.random().toString(36).slice(2, 8)}`;
        placed.x = doc.width / 2;
        placed.y = doc.height / 2;
        fr.objects.push(placed);
        appState.selectedObjectId = placed.id;
        pushUndoSnapshot(doc);
        renderObjectInspector();
        renderAll();
      });
      listEl.appendChild(li);
    });
  }

  function renderTimelineAndTabs() {
    const doc = getDoc();
    if (!doc) return;

    const docTabsEl = document.getElementById("docTabs");
    if (docTabsEl) {
      docTabsEl.innerHTML = "";
      appState.docs.forEach((d, idx) => {
        const tab = document.createElement("button");
        tab.type = "button";
        tab.className = `doc-tab${idx === appState.activeDocIndex ? " active" : ""}`;
        const modeTag = d.projectType === "code-only" ? " [Code]" : "";
        tab.textContent = `${d.title}.tl${modeTag}`;
        tab.addEventListener("click", () => {
          appState.activeDocIndex = idx;
          appState.selectedObjectId = null;
          syncInputsFromDoc();
          syncProjectModeUI();
          syncCodeTweenEditorFromFrame();
          renderLibraryList();
          renderObjectInspector();
          renderAll();
        });
        docTabsEl.appendChild(tab);
      });
    }

    const layersListEl = document.getElementById("layersList");
    if (layersListEl) {
      layersListEl.innerHTML = "";
      doc.layers.forEach((layer, idx) => {
        const row = document.createElement("div");
        row.className = `layer-row${idx === doc.activeLayerIndex ? " active" : ""}`;
        row.textContent = layer.name;
        row.addEventListener("click", () => {
          doc.activeLayerIndex = idx;
          syncCodeTweenEditorFromFrame();
          renderObjectInspector();
          renderTimelineAndTabs();
        });
        layersListEl.appendChild(row);
      });
    }

    const rulerEl = document.getElementById("timelineRuler");
    const matrixEl = document.getElementById("framesMatrix");
    if (rulerEl && matrixEl) {
      rulerEl.innerHTML = "";
      for (let f = 1; f <= doc.endFrame; f++) {
        const cell = document.createElement("div");
        cell.className = "ruler-cell";
        cell.textContent = f === 1 || f % 5 === 0 ? String(f) : "·";
        cell.addEventListener("click", () => {
          doc.currentFrame = f;
          syncCodeTweenEditorFromFrame();
          renderObjectInspector();
          renderAll();
        });
        rulerEl.appendChild(cell);
      }

      matrixEl.innerHTML = "";
      doc.layers.forEach((layer, lIdx) => {
        const track = document.createElement("div");
        track.className = "frame-track";
        for (let f = 1; f <= doc.endFrame; f++) {
          const fr = layer.frames[f - 1];
          const cell = document.createElement("div");
          const isCur = f === doc.currentFrame && lIdx === doc.activeLayerIndex;
          const isKey = Boolean(fr && fr.isKeyframe);
          cell.className = `frame-cell${isCur ? " active" : ""}${isKey ? " keyframe" : ""}`;
          cell.textContent = fr && fr.tween ? "→" : isKey ? "•" : "-";
          cell.addEventListener("click", () => {
            doc.activeLayerIndex = lIdx;
            doc.currentFrame = f;
            syncCodeTweenEditorFromFrame();
            renderObjectInspector();
            renderAll();
          });
          track.appendChild(cell);
        }
        matrixEl.appendChild(track);
      });
    }

    const playheadEl = document.getElementById("playhead");
    if (playheadEl) {
      playheadEl.style.left = `${(doc.currentFrame - 1) * 24}px`;
    }

    const readoutEl = document.getElementById("frameReadout");
    if (readoutEl) {
      readoutEl.textContent = `Frame ${doc.currentFrame} / ${doc.endFrame} • ${doc.fps} fps`;
    }
  }

  function renderAll() {
    renderTimelineAndTabs();
    renderStage();
  }

  function syncInputsFromDoc() {
    const doc = getDoc();
    if (!doc) return;
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = String(v);
    };
    const setTxt = (id, t) => {
      const el = document.getElementById(id);
      if (el) el.textContent = t;
    };

    setTxt("propDocTitle", doc.title);
    setVal("docWidth", doc.width);
    setVal("docHeight", doc.height);
    setVal("stageBgColor", doc.bgColor);
    setVal("docFps", doc.fps);
    setVal("docEndFrame", doc.endFrame);
  }

  function saveCurrentDocToTlFile() {
    const doc = getDoc();
    if (!doc) return;
    const tlContent = serializeDocToTl(doc);
    const blob = new Blob([tlContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${doc.title || "Tweenlab"}.tl`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    logOutput(`Saved ${a.download}`);
    setStatus(`Saved ${a.download}`);
  }

  function handleAction(action) {
    const doc = getDoc();
    if (!doc) return;

    if (action === "new-doc") {
      promptProjectType((selectedType) => {
        const nextNum = appState.docs.length + 1;
        appState.docs.push(createDocument(`Untitled-${nextNum}`, selectedType));
        appState.activeDocIndex = appState.docs.length - 1;
        appState.selectedObjectId = null;
        syncInputsFromDoc();
        syncProjectModeUI();
        syncCodeTweenEditorFromFrame();
        renderLibraryList();
        renderObjectInspector();
        renderAll();
        const modeLabel = selectedType === "code-only" ? "Code Only" : "Animation + Code";
        setStatus(`Created Untitled-${nextNum}.tl (${modeLabel})`);
      });
    } else if (action === "load-tl") {
      const inp = document.getElementById("projectFileInput");
      if (inp) {
        inp.accept = ".tl,text/plain";
        inp.value = "";
        inp.click();
      }
    } else if (
      action === "save-tl" ||
      action === "save-tl-file" ||
      action === "save-json" ||
      action === "export-gif" ||
      action === "export-webm" ||
      action === "export-html" ||
      action === "export-spritesheet" ||
      action === "export-seq"
    ) {
      saveCurrentDocToTlFile();
    } else if (action === "undo") {
      if (doc.undoStack.length > 1) {
        const curSnap = doc.undoStack.pop();
        doc.redoStack.push(curSnap);
        const prevSnap = doc.undoStack[doc.undoStack.length - 1];
        applySnapshot(doc, prevSnap);
        syncInputsFromDoc();
        syncProjectModeUI();
        syncCodeTweenEditorFromFrame();
        renderLibraryList();
        renderObjectInspector();
        renderAll();
        setStatus("Undo");
      }
    } else if (action === "redo") {
      if (doc.redoStack.length > 0) {
        const nextSnap = doc.redoStack.pop();
        doc.undoStack.push(snapshotState(doc));
        applySnapshot(doc, nextSnap);
        syncInputsFromDoc();
        syncProjectModeUI();
        syncCodeTweenEditorFromFrame();
        renderLibraryList();
        renderObjectInspector();
        renderAll();
        setStatus("Redo");
      }
    } else if (action === "free-transform") {
      appState.tool = "transform";
      document
        .querySelectorAll(".tool-btn")
        .forEach((b) => b.classList.toggle("active", b.dataset.tool === "transform"));
      setStatus("Free Transform selected");
    } else if (action === "toggle-grid") {
      appState.showGrid = !appState.showGrid;
      renderStage();
      setStatus(`Grid ${appState.showGrid ? "ON" : "OFF"}`);
    } else if (action === "play-pause") {
      appState.isPlaying = !appState.isPlaying;
      setStatus(appState.isPlaying ? "Playing" : "Paused");
    } else if (action === "convert-symbol") {
      const layer = getActiveLayer(doc);
      const objs = evaluateLayerObjectsAtFrame(layer, doc.currentFrame, doc.fps);
      const target = objs.find((o) => o.id === appState.selectedObjectId) || objs[0];
      if (target) {
        doc.library.push(cloneObject(target));
        renderLibraryList();
        setStatus(`Added "${target.name}" to Library`);
      }
    } else if (action === "export-png") {
      const canvas = document.getElementById("stageCanvas");
      if (!canvas) return;
      renderStage();
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `${doc.title || "Tweenlab"}_f${doc.currentFrame}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setStatus(`Exported ${a.download}`);
    } else if (action === "insert-keyframe") {
      const layer = getActiveLayer(doc);
      const fr = getCurrentFrame(layer, doc.currentFrame, doc);
      if (layer && fr) {
        fr.isKeyframe = true;
        fr.objects = evaluateLayerObjectsAtFrame(layer, doc.currentFrame, doc.fps).map(cloneObject);
        pushUndoSnapshot(doc);
        renderAll();
        setStatus(`Keyframe on frame ${doc.currentFrame}`);
      }
    } else if (action === "insert-blank-keyframe") {
      const layer = getActiveLayer(doc);
      const fr = getCurrentFrame(layer, doc.currentFrame, doc);
      if (fr) {
        fr.isKeyframe = true;
        fr.tween = false;
        fr.objects = [];
        fr.codeTweenSource = "";
        pushUndoSnapshot(doc);
        renderAll();
        setStatus(`Blank keyframe on frame ${doc.currentFrame}`);
      }
    } else if (action === "clear-frame") {
      const layer = getActiveLayer(doc);
      const fr = getCurrentFrame(layer, doc.currentFrame, doc);
      if (fr) {
        fr.objects = [];
        fr.codeTweenSource = "";
        fr.tween = false;
        pushUndoSnapshot(doc);
        renderAll();
        setStatus(`Cleared frame ${doc.currentFrame}`);
      }
    } else if (action === "insert-frame") {
      doc.endFrame = Math.min(300, doc.endFrame + 1);
      doc.layers.forEach((layer) => {
        layer.frames.push(
          createFrame(layer.frames.length + 1, {
            isKeyframe: false,
            tween: false,
            objects: [],
            codeTweenSource: ""
          })
        );
      });
      syncInputsFromDoc();
      pushUndoSnapshot(doc);
      renderAll();
    } else if (action === "remove-frame") {
      if (doc.endFrame > 1) {
        doc.endFrame -= 1;
        doc.layers.forEach((layer) => {
          if (layer.frames.length > 1) layer.frames.pop();
        });
        doc.currentFrame = clamp(doc.currentFrame, 1, doc.endFrame);
        syncInputsFromDoc();
        pushUndoSnapshot(doc);
        renderAll();
      }
    } else if (action === "toggle-tween") {
      const layer = getActiveLayer(doc);
      if (!layer) return;
      const idx = clamp(doc.currentFrame - 1, 0, layer.frames.length - 1);
      const { prevKeyIdx } = findKeyframeIndices(layer, idx);
      const keyIdx = layer.frames[idx].isKeyframe ? idx : prevKeyIdx;
      const targetFrame = layer.frames[keyIdx];
      if (targetFrame) {
        targetFrame.isKeyframe = true;
        targetFrame.tween = !targetFrame.tween;
        pushUndoSnapshot(doc);
        renderAll();
        setStatus(`Motion Tween ${targetFrame.tween ? "ON" : "OFF"} from frame ${keyIdx + 1}`);
      }
    } else if (action === "about-tweenlab") {
      alert(`Tweenlab ${APP_VERSION} by TearDropGaming\nAnimation & CodeTween 1 Studio.`);
    }
  }

  function bindEvents() {
    document.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        handleAction(btn.getAttribute("data-action"));
      });
    });

    document.querySelectorAll(".tool-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.getAttribute("data-tool");
        if (!t) return;
        appState.tool = t;
        document.querySelectorAll(".tool-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      });
    });

    document.querySelectorAll(".insp-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const targetPanel = tab.getAttribute("data-panel");
        document
          .querySelectorAll(".insp-tab")
          .forEach((t) => t.classList.toggle("active", t === tab));
        document.querySelectorAll(".insp-content").forEach((p) => {
          p.classList.toggle("active", p.id === `panel-${targetPanel}`);
        });
      });
    });

    document.querySelectorAll(".sub-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const targetSub = tab.getAttribute("data-sub");
        document
          .querySelectorAll(".sub-tab")
          .forEach((t) => t.classList.toggle("active", t === tab));
        document.querySelectorAll(".sub-panel").forEach((p) => {
          p.classList.toggle("active", p.id === `sub-${targetSub}`);
        });
        if (targetSub === "object") renderObjectInspector();
      });
    });

    document.querySelectorAll(".tl-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const targetTl = tab.getAttribute("data-tlpanel");
        document
          .querySelectorAll(".tl-tab")
          .forEach((t) => t.classList.toggle("active", t === tab));
        document.querySelectorAll(".timeline-body").forEach((b) => {
          b.classList.toggle("active", b.id === `tl-${targetTl}`);
        });
        if (targetTl === "output") {
          syncCodeTweenEditorFromFrame();
        }
      });
    });

    const strokeColorEl = document.getElementById("strokeColor");
    const fillColorEl = document.getElementById("fillColor");
    const swapColorsBtn = document.getElementById("btnSwapColors");
    if (strokeColorEl) {
      strokeColorEl.addEventListener("input", (e) => {
        appState.strokeColor = e.target.value;
      });
    }
    if (fillColorEl) {
      fillColorEl.addEventListener("input", (e) => {
        appState.fillColor = e.target.value;
      });
    }
    if (swapColorsBtn && strokeColorEl && fillColorEl) {
      swapColorsBtn.addEventListener("click", () => {
        const tmp = strokeColorEl.value;
        strokeColorEl.value = fillColorEl.value;
        fillColorEl.value = tmp;
        appState.strokeColor = strokeColorEl.value;
        appState.fillColor = fillColorEl.value;
      });
    }

    const strokeSizeEl = document.getElementById("strokeSize");
    const strokeSizeVal = document.getElementById("strokeSizeVal");
    if (strokeSizeEl) {
      strokeSizeEl.addEventListener("input", (e) => {
        appState.strokeSize = Number(e.target.value) || 4;
        if (strokeSizeVal) strokeSizeVal.textContent = `${appState.strokeSize}px`;
      });
    }

    const opacityEl = document.getElementById("toolOpacity");
    const opacityVal = document.getElementById("toolOpacityVal");
    if (opacityEl) {
      opacityEl.addEventListener("input", (e) => {
        appState.toolOpacity = Number(e.target.value) || 1;
        if (opacityVal) opacityVal.textContent = `${Math.round(appState.toolOpacity * 100)}%`;
      });
    }

    const fontSizeEl = document.getElementById("fontSize");
    if (fontSizeEl) {
      fontSizeEl.addEventListener("input", (e) => {
        appState.fontSize = Number(e.target.value) || 28;
      });
    }

    const zoomSelect = document.getElementById("zoomSelect");
    const centerBtn = document.getElementById("btnCenterStage");
    if (zoomSelect) {
      zoomSelect.addEventListener("change", (e) => {
        appState.zoom = Number(e.target.value) || 1;
        renderStage();
      });
    }
    if (centerBtn) {
      centerBtn.addEventListener("click", () => {
        appState.zoom = 1;
        if (zoomSelect) zoomSelect.value = "1";
        renderStage();
      });
    }

    const docWidthEl = document.getElementById("docWidth");
    const docHeightEl = document.getElementById("docHeight");
    const stageBgEl = document.getElementById("stageBgColor");
    const docFpsEl = document.getElementById("docFps");
    const docEndFrameEl = document.getElementById("docEndFrame");

    if (docWidthEl) {
      docWidthEl.addEventListener("change", (e) => {
        const doc = getDoc();
        if (doc) {
          doc.width = Math.max(1, Number(e.target.value) || 800);
          renderStage();
        }
      });
    }
    if (docHeightEl) {
      docHeightEl.addEventListener("change", (e) => {
        const doc = getDoc();
        if (doc) {
          doc.height = Math.max(1, Number(e.target.value) || 500);
          renderStage();
        }
      });
    }
    if (stageBgEl) {
      stageBgEl.addEventListener("input", (e) => {
        const doc = getDoc();
        if (doc) {
          doc.bgColor = e.target.value;
          renderStage();
        }
      });
    }
    if (docFpsEl) {
      docFpsEl.addEventListener("change", (e) => {
        const doc = getDoc();
        if (doc) {
          doc.fps = clamp(Number(e.target.value) || 24, 1, 120);
          renderTimelineAndTabs();
        }
      });
    }
    if (docEndFrameEl) {
      docEndFrameEl.addEventListener("change", (e) => {
        const doc = getDoc();
        if (!doc) return;
        const nextEnd = clamp(Number(e.target.value) || 48, 1, 300);
        doc.endFrame = nextEnd;
        doc.layers.forEach((layer) => {
          while (layer.frames.length < nextEnd) {
            layer.frames.push(
              createFrame(layer.frames.length + 1, {
                isKeyframe: false,
                tween: false,
                objects: [],
                codeTweenSource: ""
              })
            );
          }
          if (layer.frames.length > nextEnd) {
            layer.frames.length = nextEnd;
          }
          layer.frames[0].isKeyframe = true;
        });
        doc.currentFrame = clamp(doc.currentFrame, 1, nextEnd);
        renderAll();
      });
    }

    const addLayerBtn = document.getElementById("btnAddLayer");
    const delLayerBtn = document.getElementById("btnDelLayer");
    if (addLayerBtn) {
      addLayerBtn.addEventListener("click", () => {
        const doc = getDoc();
        if (!doc) return;
        doc.layers.unshift(createLayer(`Layer ${doc.layers.length + 1}`, doc.endFrame));
        doc.activeLayerIndex = 0;
        pushUndoSnapshot(doc);
        syncCodeTweenEditorFromFrame();
        renderAll();
      });
    }
    if (delLayerBtn) {
      delLayerBtn.addEventListener("click", () => {
        const doc = getDoc();
        if (!doc || doc.layers.length <= 1) return;
        doc.layers.splice(doc.activeLayerIndex, 1);
        doc.activeLayerIndex = clamp(doc.activeLayerIndex, 0, doc.layers.length - 1);
        pushUndoSnapshot(doc);
        syncCodeTweenEditorFromFrame();
        renderAll();
      });
    }

    const firstBtn = document.getElementById("btnFirstFrame");
    const prevBtn = document.getElementById("btnPrevFrame");
    const playBtn = document.getElementById("btnPlayPause");
    const nextBtn = document.getElementById("btnNextFrame");
    const camBtn = document.getElementById("btnCameraToggle");
    const addTabBtn = document.getElementById("btnAddTab");

    if (firstBtn) {
      firstBtn.addEventListener("click", () => {
        const doc = getDoc();
        if (doc) {
          doc.currentFrame = 1;
          syncCodeTweenEditorFromFrame();
          renderObjectInspector();
          renderAll();
        }
      });
    }
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        const doc = getDoc();
        if (doc) {
          doc.currentFrame = clamp(doc.currentFrame - 1, 1, doc.endFrame);
          syncCodeTweenEditorFromFrame();
          renderObjectInspector();
          renderAll();
        }
      });
    }
    if (playBtn) {
      playBtn.addEventListener("click", () => {
        appState.isPlaying = !appState.isPlaying;
        setStatus(appState.isPlaying ? "Playing" : "Paused");
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        const doc = getDoc();
        if (doc) {
          doc.currentFrame = clamp(doc.currentFrame + 1, 1, doc.endFrame);
          syncCodeTweenEditorFromFrame();
          renderObjectInspector();
          renderAll();
        }
      });
    }
    if (camBtn) {
      camBtn.addEventListener("click", () => {
        appState.showCamera = !appState.showCamera;
        renderStage();
      });
    }
    if (addTabBtn) addTabBtn.addEventListener("click", () => handleAction("new-doc"));

    const importImgBtn = document.getElementById("btnImportImg");
    const imgFileInput = document.getElementById("imgFileInput");
    if (importImgBtn && imgFileInput) {
      importImgBtn.addEventListener("click", () => {
        imgFileInput.value = "";
        imgFileInput.click();
      });
      imgFileInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        const doc = getDoc();
        const layer = getActiveLayer(doc);
        if (!file || !doc || !layer || layer.locked) return;

        const reader = new FileReader();
        reader.onload = () => {
          const src = String(reader.result || "");
          if (!src) return;
          const img = new Image();
          img.onload = () => {
            imageCache.set(src, img);
            const maxDim = 220;
            const natW = img.naturalWidth || 120;
            const natH = img.naturalHeight || 90;
            const ratio = Math.min(1, maxDim / Math.max(natW, natH));
            const w = Math.max(16, Math.round(natW * ratio));
            const h = Math.max(16, Math.round(natH * ratio));

            const libItem = cloneObject({
              name: file.name.replace(/\.[^.]+$/, ""),
              type: "image",
              x: doc.width / 2,
              y: doc.height / 2,
              w,
              h,
              src
            });
            doc.library.push(libItem);
            renderLibraryList();

            const fr = ensureEditableFrameObjects(layer, doc.currentFrame, doc);
            if (fr) {
              const stageObj = cloneObject(libItem);
              fr.objects.push(stageObj);
              appState.selectedObjectId = stageObj.id;
              pushUndoSnapshot(doc);
              renderObjectInspector();
              renderAll();
              logOutput(`Imported image "${file.name}"`);
              setStatus(`Imported ${file.name}`);
            }
          };
          img.src = src;
        };
        reader.readAsDataURL(file);
      });
    }

    const projectFileInput = document.getElementById("projectFileInput");
    if (projectFileInput) {
      projectFileInput.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const text = await file.text();
        const loaded = parseTlToDoc(text, file.name);
        appState.docs[appState.activeDocIndex] = loaded;
        appState.selectedObjectId = null;
        syncInputsFromDoc();
        syncProjectModeUI();
        syncCodeTweenEditorFromFrame();
        renderLibraryList();
        renderObjectInspector();
        renderAll();
        logOutput(`Loaded ${file.name}`);
        setStatus(`Loaded ${file.name}`);
      });
    }

    const canvas = document.getElementById("stageCanvas");
    if (canvas) {
      const getCanvasPoint = (evt) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / Math.max(1, rect.width);
        const scaleY = canvas.height / Math.max(1, rect.height);
        return {
          x: (evt.clientX - rect.left) * scaleX,
          y: (evt.clientY - rect.top) * scaleY
        };
      };

      canvas.addEventListener("mousedown", (evt) => {
        const doc = getDoc();
        const layer = getActiveLayer(doc);
        if (!doc || !layer || layer.locked) return;

        const fr = ensureEditableFrameObjects(layer, doc.currentFrame, doc);
        if (!fr) return;

        const pt = getCanvasPoint(evt);

        if (appState.tool === "select" || appState.tool === "transform") {
          const selectedObj = fr.objects.find((o) => o.id === appState.selectedObjectId);
          const handleKey = selectedObj ? hitTestResizeHandle(pt, selectedObj) : null;

          if (handleKey && selectedObj) {
            const box = getObjectBoxSize(selectedObj);
            appState.resizeState = {
              objId: selectedObj.id,
              handle: handleKey,
              startX: pt.x,
              startY: pt.y,
              origW: box.w * Math.abs(selectedObj.scaleX || 1),
              origH: box.h * Math.abs(selectedObj.scaleY || 1)
            };
            return;
          }

          const hit = [...fr.objects].reverse().find((o) => {
            const box = getObjectBoxSize(o);
            const halfW = Math.max(16, (box.w * Math.abs(o.scaleX || 1)) / 2);
            const halfH = Math.max(16, (box.h * Math.abs(o.scaleY || 1)) / 2);
            return Math.abs(pt.x - o.x) <= halfW && Math.abs(pt.y - o.y) <= halfH;
          });
          appState.selectedObjectId = hit ? hit.id : null;
          if (hit) {
            appState.dragOffset = { objId: hit.id, dx: pt.x - hit.x, dy: pt.y - hit.y };
          }
          renderObjectInspector();
          renderStage();
          return;
        }

        const newObj = cloneObject({
          name: `${appState.tool}_${fr.objects.length + 1}`,
          type: appState.tool,
          x: pt.x,
          y: pt.y,
          w: 0,
          h: 0,
          radius: 0,
          alpha: appState.toolOpacity,
          fill: appState.fillColor,
          stroke: appState.strokeColor,
          strokeWidth: appState.strokeSize,
          fontSize: appState.fontSize,
          text: appState.tool === "text" ? "Tweenlab" : "",
          points: appState.tool === "brush" || appState.tool === "pencil" ? [pt] : []
        });
        appState.drawingObj = {
          startX: pt.x,
          startY: pt.y,
          moved: false,
          obj: newObj
        };
      });

      window.addEventListener("mousemove", (evt) => {
        const doc = getDoc();
        const layer = getActiveLayer(doc);
        if (!doc || !layer) return;
        const fr = getCurrentFrame(layer, doc.currentFrame, doc);
        if (!fr) return;

        const pt = getCanvasPoint(evt);

        if (appState.resizeState) {
          const rs = appState.resizeState;
          const target = fr.objects.find((o) => o.id === rs.objId);
          if (target) {
            const dx = pt.x - rs.startX;
            const dy = pt.y - rs.startY;
            const signX = rs.handle.includes("w") ? -1 : 1;
            const signY = rs.handle.includes("n") ? -1 : 1;
            const nextW = Math.max(12, rs.origW + dx * signX * 2);
            const nextH = Math.max(12, rs.origH + dy * signY * 2);
            target.scaleX = 1;
            target.scaleY = 1;
            target.w = nextW;
            target.h = nextH;
            if (target.type === "oval") {
              target.radius = Math.max(6, Math.min(nextW, nextH) / 2);
            }
            renderObjectInspector();
            renderStage();
          }
          return;
        }

        if (appState.dragOffset) {
          const target = fr.objects.find((o) => o.id === appState.dragOffset.objId);
          if (target) {
            target.x = pt.x - appState.dragOffset.dx;
            target.y = pt.y - appState.dragOffset.dy;
            renderObjectInspector();
            renderStage();
          }
          return;
        }

        if (appState.drawingObj) {
          const { startX, startY, obj } = appState.drawingObj;
          if (Math.hypot(pt.x - startX, pt.y - startY) > 3) {
            appState.drawingObj.moved = true;
          }
          if (obj.type === "brush" || obj.type === "pencil") {
            obj.points.push(pt);
          } else if (obj.type === "oval") {
            const dx = pt.x - startX;
            const dy = pt.y - startY;
            const r = Math.max(4, Math.hypot(dx, dy));
            obj.x = startX;
            obj.y = startY;
            obj.radius = r;
            obj.w = r * 2;
            obj.h = r * 2;
          } else {
            obj.x = (startX + pt.x) / 2;
            obj.y = (startY + pt.y) / 2;
            obj.w = Math.max(4, Math.abs(pt.x - startX));
            obj.h = Math.max(4, Math.abs(pt.y - startY));
          }
          renderStage();
        }
      });

      window.addEventListener("mouseup", () => {
        const doc = getDoc();
        const layer = getActiveLayer(doc);
        const fr = getCurrentFrame(layer, doc ? doc.currentFrame : 1, doc);

        if (appState.resizeState && doc) {
          pushUndoSnapshot(doc);
          appState.resizeState = null;
          renderTimelineAndTabs();
        }

        if (appState.dragOffset && doc) {
          pushUndoSnapshot(doc);
          appState.dragOffset = null;
          renderTimelineAndTabs();
        }

        if (appState.drawingObj && doc && fr) {
          const { startX, startY, moved, obj } = appState.drawingObj;
          if (
            !moved &&
            (obj.type === "rect" ||
              obj.type === "oval" ||
              obj.type === "line" ||
              obj.type === "text")
          ) {
            obj.x = startX;
            obj.y = startY;
            if (obj.type === "oval") {
              obj.radius = 30;
              obj.w = 60;
              obj.h = 60;
            } else if (obj.type === "line") {
              obj.w = 80;
              obj.h = 0;
            } else if (obj.type === "text") {
              obj.w = Math.max(60, obj.text.length * (obj.fontSize * 0.55));
              obj.h = obj.fontSize;
            } else {
              obj.w = 70;
              obj.h = 70;
            }
          }

          const hasContent =
            (obj.type !== "brush" && obj.type !== "pencil") ||
            (obj.points && obj.points.length > 1);

          if (hasContent) {
            fr.isKeyframe = true;
            fr.objects.push(cloneObject(obj));
            appState.selectedObjectId = obj.id;
            pushUndoSnapshot(doc);
            renderObjectInspector();
            renderAll();
          } else {
            renderStage();
          }
          appState.drawingObj = null;
        }
      });
    }
  }

  function playbackLoop(ts) {
    const doc = getDoc();
    if (doc && appState.isPlaying) {
      const interval = 1000 / Math.max(1, doc.fps);
      if (ts - appState.lastPlayTick >= interval) {
        appState.lastPlayTick = ts;
        const loopChk = document.getElementById("chkLoop");
        if (doc.currentFrame < doc.endFrame) {
          doc.currentFrame += 1;
        } else if (loopChk && loopChk.checked) {
          doc.currentFrame = 1;
        } else {
          appState.isPlaying = false;
        }
        syncCodeTweenEditorFromFrame();
        renderObjectInspector();
        renderAll();
      }
    }
    requestAnimationFrame(playbackLoop);
  }

  document.addEventListener("DOMContentLoaded", () => {
    appState.docs = [createDocument("Untitled-1", "animation-code")];
    appState.activeDocIndex = 0;
    setupOutputScriptUI();
    setupProCodeWorkspace();
    syncInputsFromDoc();
    syncProjectModeUI();
    syncCodeTweenEditorFromFrame();
    renderLibraryList();
    renderObjectInspector();
    bindEvents();
    renderAll();
    setStatus(`Ready • ${APP_VERSION}`);
    requestAnimationFrame(playbackLoop);
  });
})();
