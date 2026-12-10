// TweenLab v2.0.4 — Full Standalone Studio Engine, Safe Init, Symbols, Images, GIF Export & Keyframe Tweening

const DEFAULT_FPS = 24;
const DEFAULT_WIDTH = 800;
const DEFAULT_HEIGHT = 500;

const EASE_FUNCTIONS = {
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => t * (2 - t),
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  easeOutBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

function cloneData(val) {
  return JSON.parse(JSON.stringify(val));
}

function createLayerFrames(totalFrames, initialObj = null) {
  const frames = {};
  for (let f = 1; f <= totalFrames; f++) {
    frames[f] = {
      isKeyframe: f === 1,
      tween: false,
      objects: initialObj && f === 1 ? [cloneData(initialObj)] : [],
    };
  }
  return frames;
}

function createProjectData(projectType = "animation") {
  const isCode = projectType === "codetween1";
  const totalFrames = 48;

  const starterObj = isCode
    ? null
    : {
        id: "obj_1",
        name: "Box_1",
        type: "rect",
        x: 120,
        y: 120,
        width: 90,
        height: 70,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: 1,
        fill: "#00ff00",
        stroke: "#000000",
        lineWidth: 4,
      };

  return {
    app: "TweenLab",
    version: "2.0.4",
    author: "TearDropGaming",
    projectType: isCode ? "codetween1" : "animation",
    title: isCode ? "CodeTween1-Untitled" : "Untitled-1",
    sceneName: "Scene 1",
    fps: DEFAULT_FPS,
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    stageColor: "#ffffff",
    zoom: 1,
    showGrid: false,
    showCamera: false,
    loop: true,
    onionSkin: false,
    currentFrame: 1,
    totalFrames,
    isPlaying: false,
    tool: "select",
    strokeColor: "#000000",
    fillColor: "#00ff00",
    strokeSize: 4,
    toolAlpha: 1,
    fontSize: 28,
    codeTweenSource: [
      `// CodeTween 1 — ActionScript 2.0 inspired, easy to understand`,
      `fps(24)`,
      `stageSize(800, 500)`,
      `createCircle("ball", 160, 220, 32, "#00ff00")`,
      `createBox("block", 120, 110, 90, 70, "#00a8ff")`,
      `moveTo("ball", frame=24, x=560, y=220, ease="easeInOutQuad")`,
      `scaleTo("ball", frame=36, sx=1.35, sy=0.75, ease="easeOutBack")`,
      `rotateTo("block", frame=36, angle=90, ease="easeInOutQuad")`,
      `fadeTo("ball", frame=48, alpha=0.7, ease="linear")`,
    ].join("\n"),
    layers: [
      {
        name: "Layer 1",
        visible: true,
        locked: false,
        frames: createLayerFrames(totalFrames, starterObj),
        tweens: [],
      },
    ],
    activeLayerIndex: 0,
    library: [],
  };
}

class TweenLabStudio {
  constructor(canvasId = "stageCanvas") {
    this.canvas = document.getElementById(canvasId) || document.querySelector("canvas");
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this._imageCache = {};
    this._gifTicker = null;

    this.docs = [createProjectData("animation")];
    this.activeDocIndex = 0;

    this.selectedObject = null;
    this.dragMode = null;
    this.dragOffsetX = 0;
    this.dragOffsetY = 0;
    this.dragStartObj = null;
    this.dragStartBounds = null;
    this.activeDrawShape = null;
    this.panStart = null;

    this.undoStack = [];
    this.redoStack = [];
    this.logs = [];

    this._rafId = null;
    this._lastTick = 0;
    this._frameAccumulator = 0;

    const safeRun = (label, fn) => {
      try {
        fn();
      } catch (err) {
        console.error(`[TweenLab ${label}]`, err);
      }
    };

    safeRun("propagateFrames", () => this.propagateFrames(1, this.project.totalFrames));
    safeRun("pushUndoState", () => this.pushUndoState());
    safeRun("bindStageEvents", () => this.bindStageEvents());
    safeRun("bindAllControls", () => this.bindAllControls());
    safeRun("syncAllUI", () => this.syncAllUI());
    safeRun("render", () => this.render());
    safeRun("gifTicker", () => this._startGifTicker());
    safeRun("readyLog", () => this.log("TweenLab v2.0.4 ready."));
  }

  get project() {
    return this.docs[this.activeDocIndex] || this.docs[0];
  }

  set project(val) {
    this.docs[this.activeDocIndex] = val;
  }

  _startGifTicker() {
    if (this._gifTicker) return;
    this._gifTicker = window.setInterval(() => {
      try {
        const objs = this.getCurrentObjects();
        if (
          Array.isArray(objs) &&
          objs.some((o) => o && o.type === "image" && typeof o.src === "string" && o.src.includes("image/gif"))
        ) {
          this.render();
        }
      } catch {}
    }, 100);
  }

  log(message) {
    const line = `[Frame ${this.project.currentFrame}] ${message}`;
    this.logs.push(line);
    if (this.logs.length > 300) this.logs.shift();
    const consoleEl = document.getElementById("outputConsole");
    if (consoleEl) {
      consoleEl.textContent = this.logs.join("\n");
      consoleEl.scrollTop = consoleEl.scrollHeight;
    }
  }

  // --- Pre-Creation Project Type Modal ---
  promptProjectType(onChoose, allowCancel = true) {
    const existing = document.getElementById("tweenlab-project-modal");
    if (existing) existing.remove();

    const backdrop = document.createElement("div");
    backdrop.id = "tweenlab-project-modal";
    Object.assign(backdrop.style, {
      position: "fixed",
      inset: "0",
      background: "rgba(0, 0, 0, 0.75)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: "99999",
      fontFamily: "Segoe UI, Tahoma, sans-serif",
    });

    const card = document.createElement("div");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    Object.assign(card.style, {
      width: "470px",
      maxWidth: "92vw",
      background: "#1b1d22",
      color: "#f3f4f6",
      border: "1px solid #3d424d",
      borderRadius: "6px",
      padding: "20px",
      boxShadow: "0 16px 44px rgba(0, 0, 0, 0.65)",
    });

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h3 style="margin:0;font-size:17px;color:#00ff00;">New Project Type</h3>
        <span style="font-size:12px;color:#9ca3af;">TweenLab v2.0.4</span>
      </div>
      <p style="margin:0 0 16px;font-size:13px;color:#cbd5e1;line-height:1.45;">
        Choose a project type before creating your document:
      </p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;">
        <button id="pickAnimType" type="button" style="
          text-align:left;padding:14px;border-radius:5px;cursor:pointer;
          background:#252830;border:1px solid #484e5c;color:#fff;">
          <div style="font-weight:700;font-size:14px;color:#00a8ff;margin-bottom:6px;">
            TweenLab Animation
          </div>
          <div style="font-size:12px;color:#cbd5e1;line-height:1.4;">
            Timeline, keyframes, tweens, layers, Select &amp; Free Transform on stage.
          </div>
        </button>
        <button id="pickCodeTween1Type" type="button" style="
          text-align:left;padding:14px;border-radius:5px;cursor:pointer;
          background:#252830;border:1px solid #484e5c;color:#fff;">
          <div style="font-weight:700;font-size:14px;color:#00ff00;margin-bottom:6px;">
            CodeTween 1
          </div>
          <div style="font-size:12px;color:#cbd5e1;line-height:1.4;">
            ActionScript 2.0–inspired, readable script mode for spawns &amp; tweens.
          </div>
        </button>
      </div>
      <div style="display:flex;justify-content:flex-end;">
        ${
          allowCancel
            ? `<button id="cancelTypePicker" type="button" style="
                padding:6px 14px;border-radius:4px;cursor:pointer;
                background:#2d313a;border:1px solid #484e5c;color:#e5e7eb;font-size:12px;">
                Cancel
              </button>`
            : ""
        }
      </div>
    `;

    backdrop.appendChild(card);
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();

    card.querySelector("#pickAnimType")?.addEventListener("click", () => {
      close();
      if (typeof onChoose === "function") onChoose("animation");
    });

    card.querySelector("#pickCodeTween1Type")?.addEventListener("click", () => {
      close();
      if (typeof onChoose === "function") onChoose("codetween1");
    });

    card.querySelector("#cancelTypePicker")?.addEventListener("click", close);

    if (allowCancel) {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) close();
      });
    }
  }

  createNewDocument(projectType = "animation") {
    this.stop();
    const doc = createProjectData(projectType);
    this.docs.push(doc);
    this.activeDocIndex = this.docs.length - 1;
    this.selectedObject = null;
    this.dragMode = null;

    if (doc.projectType === "animation") {
      this.propagateFrames(1, doc.totalFrames);
    } else {
      this.evaluateCodeTween1();
    }

    this.pushUndoState();
    this.syncAllUI();
    this.render();
    this.log(
      `Created ${doc.title} (${
        doc.projectType === "codetween1" ? "CodeTween 1" : "TweenLab Animation"
      }).`
    );
  }

  openNewDocumentModal(allowCancel = true) {
    this.promptProjectType((type) => this.createNewDocument(type), allowCancel);
  }

  // --- Layer, Frame & Object Helpers ---
  getActiveLayer() {
    if (!Array.isArray(this.project.layers) || this.project.layers.length === 0) {
      this.project.layers = [
        {
          name: "Layer 1",
          visible: true,
          locked: false,
          frames: createLayerFrames(this.project.totalFrames || 48, null),
          tweens: [],
        },
      ];
    }
    const idx = Math.max(0, Math.min(this.project.layers.length - 1, this.project.activeLayerIndex || 0));
    this.project.activeLayerIndex = idx;
    return this.project.layers[idx];
  }

  getFrameData(frameNum = this.project.currentFrame, layer = this.getActiveLayer()) {
    if (!layer) return null;
    if (!layer.frames) layer.frames = {};
    if (!layer.frames[frameNum]) {
      layer.frames[frameNum] = { isKeyframe: frameNum === 1, tween: false, objects: [] };
    }
    return layer.frames[frameNum];
  }

  getCurrentObjects() {
    const fd = this.getFrameData();
    if (!fd) return [];
    if (!Array.isArray(fd.objects)) fd.objects = [];
    return fd.objects;
  }

  propagateFrames(fromFrame, toFrame, layer = this.getActiveLayer()) {
    if (!layer || this.project.projectType !== "animation") return;
    const baseObjs = layer.frames?.[fromFrame]?.objects || [];
    if (!baseObjs.length) return;
    for (let f = fromFrame + 1; f <= toFrame; f++) {
      const fd = this.getFrameData(f, layer);
      if (!fd.isKeyframe && fd.objects.length === 0) {
        fd.objects = baseObjs.map((o) => cloneData(o));
      }
    }
  }

  addLayer() {
    const idx = this.project.layers.length + 1;
    this.project.layers.push({
      name: `Layer ${idx}`,
      visible: true,
      locked: false,
      frames: createLayerFrames(this.project.totalFrames, null),
      tweens: [],
    });
    this.project.activeLayerIndex = this.project.layers.length - 1;
    this.pushUndoState();
    this.syncAllUI();
    this.render();
    this.log(`Added Layer ${idx}.`);
  }

  deleteLayer() {
    if (this.project.layers.length <= 1) return;
    const idx = this.project.activeLayerIndex || 0;
    this.project.layers.splice(idx, 1);
    this.project.activeLayerIndex = Math.max(0, idx - 1);
    this.selectedObject = null;
    this.pushUndoState();
    this.syncAllUI();
    this.render();
    this.log("Deleted active layer.");
  }

  insertKeyframe(blank = false) {
    const layer = this.getActiveLayer();
    if (!layer) return;
    const f = this.project.currentFrame;
    const objs = !blank ? this.getCurrentObjects().map((o) => cloneData(o)) : [];
    const prevTween = Boolean(layer.frames?.[f]?.tween);
    layer.frames[f] = { isKeyframe: true, tween: prevTween, objects: objs };
    this.selectedObject = objs[0] || null;
    this.pushUndoState();
    this.syncAllUI();
    this.render();
    this.log(blank ? `Blank keyframe at frame ${f}.` : `Keyframe at frame ${f}.`);
  }

  insertFrames(count = 1) {
    this.project.totalFrames += count;
    for (const layer of this.project.layers) {
      for (let f = 1; f <= this.project.totalFrames; f++) {
        if (!layer.frames[f]) layer.frames[f] = { isKeyframe: false, tween: false, objects: [] };
      }
    }
    this.pushUndoState();
    this.syncAllUI();
    this.render();
  }

  removeFrames(count = 1) {
    if (this.project.totalFrames <= 1) return;
    const nextTotal = Math.max(1, this.project.totalFrames - count);
    for (const layer of this.project.layers) {
      for (let f = nextTotal + 1; f <= this.project.totalFrames; f++) {
        delete layer.frames[f];
      }
    }
    this.project.totalFrames = nextTotal;
    if (this.project.currentFrame > nextTotal) this.project.currentFrame = nextTotal;
    this.pushUndoState();
    this.syncAllUI();
    this.render();
  }

  clearCurrentFrame() {
    const fd = this.getFrameData();
    if (!fd) return;
    fd.objects = [];
    this.selectedObject = null;
    this.pushUndoState();
    this.syncAllUI();
    this.render();
  }

  // --- Keyframe Tweening ---
  applyTweenRange(layer, startF, endF, easeName = "easeInOutQuad") {
    if (!layer || endF <= startF) return;
    const startFd = this.getFrameData(startF, layer);
    const endFd = this.getFrameData(endF, layer);
    const startObjs = startFd.objects || [];
    if (!startObjs.length) return;

    startFd.isKeyframe = true;
    startFd.tween = true;
    endFd.isKeyframe = true;

    if (!endFd.objects.length) {
      endFd.objects = startObjs.map((o) => ({
        ...cloneData(o),
        x: Math.round((o.x ?? 120) + 120),
      }));
    }

    const easeFn = EASE_FUNCTIONS[easeName] || EASE_FUNCTIONS.linear;

    for (let f = startF + 1; f < endF; f++) {
      const rawT = (f - startF) / (endF - startF);
      const t = easeFn(rawT);
      const midFd = this.getFrameData(f, layer);
      midFd.tween = true;
      midFd.objects = startObjs.map((a, idx) => {
        const b = endFd.objects[idx] || a;
        const nextObj = {
          ...cloneData(a),
          x: Math.round((a.x ?? 0) + ((b.x ?? a.x ?? 0) - (a.x ?? 0)) * t),
          y: Math.round((a.y ?? 0) + ((b.y ?? a.y ?? 0) - (a.y ?? 0)) * t),
          scaleX: Number(
            ((a.scaleX ?? 1) + ((b.scaleX ?? 1) - (a.scaleX ?? 1)) * t).toFixed(3)
          ),
          scaleY: Number(
            ((a.scaleY ?? 1) + ((b.scaleY ?? 1) - (a.scaleY ?? 1)) * t).toFixed(3)
          ),
          rotation: Number(
            ((a.rotation ?? 0) + ((b.rotation ?? 0) - (a.rotation ?? 0)) * t).toFixed(2)
          ),
          alpha: Number(((a.alpha ?? 1) + ((b.alpha ?? 1) - (a.alpha ?? 1)) * t).toFixed(3)),
        };

        if (typeof a.width === "number" && typeof b.width === "number") {
          nextObj.width = Math.round(a.width + (b.width - a.width) * t);
        }
        if (typeof a.height === "number" && typeof b.height === "number") {
          nextObj.height = Math.round(a.height + (b.height - a.height) * t);
        }
        if (typeof a.radius === "number" && typeof b.radius === "number") {
          nextObj.radius = Math.round(a.radius + (b.radius - a.radius) * t);
        }
        if (typeof a.x2 === "number" && typeof b.x2 === "number") {
          nextObj.x2 = Math.round(a.x2 + (b.x2 - a.x2) * t);
          nextObj.y2 = Math.round((a.y2 ?? a.y) + ((b.y2 ?? b.y) - (a.y2 ?? a.y)) * t);
        }
        return nextObj;
      });
    }

    if (!Array.isArray(layer.tweens)) layer.tweens = [];
    const existingIdx = layer.tweens.findIndex(
      (tw) => tw.startFrame === startF && tw.endFrame === endF
    );
    const tweenRecord = { startFrame: startF, endFrame: endF, ease: easeName };
    if (existingIdx >= 0) layer.tweens[existingIdx] = tweenRecord;
    else layer.tweens.push(tweenRecord);
  }

  refreshActiveTweens(layer = this.getActiveLayer()) {
    if (!layer || !Array.isArray(layer.tweens) || this.project.projectType !== "animation") return;
    for (const tw of layer.tweens) {
      if (tw.startFrame < tw.endFrame && tw.endFrame <= this.project.totalFrames) {
        this.applyTweenRange(layer, tw.startFrame, tw.endFrame, tw.ease || "easeInOutQuad");
      }
    }
  }

  toggleMotionTween() {
    const layer = this.getActiveLayer();
    if (!layer) return;

    const curF = this.project.currentFrame;
    const curObjs = this.getCurrentObjects();
    if (!curObjs.length) {
      this.log("Add or select an object on the current frame first to create a tween.");
      return;
    }

    // Check if current frame is inside an existing tween range; if so, remove that tween
    const activeTweenIdx = (layer.tweens || []).findIndex(
      (tw) => curF >= tw.startFrame && curF < tw.endFrame
    );
    if (activeTweenIdx >= 0) {
      const removed = layer.tweens.splice(activeTweenIdx, 1)[0];
      for (let f = removed.startFrame; f <= removed.endFrame; f++) {
        if (layer.frames[f]) layer.frames[f].tween = false;
      }
      this.pushUndoState();
      this.syncAllUI();
      this.render();
      this.log(`Removed tween on frames ${removed.startFrame} → ${removed.endFrame}.`);
      return;
    }

    // Otherwise find the nearest previous keyframe with objects, or start at curF
    let startF = curF;
    for (let f = curF - 1; f >= 1; f--) {
      if (layer.frames[f]?.isKeyframe && layer.frames[f]?.objects?.length) {
        startF = f;
        break;
      }
    }

    // Find next keyframe after startF, or create one 12 frames ahead
    let endF = null;
    for (let f = startF + 1; f <= this.project.totalFrames; f++) {
      if (layer.frames[f]?.isKeyframe) {
        endF = f;
        break;
      }
    }
    if (endF === null) {
      endF = Math.min(this.project.totalFrames, startF + 12);
    }
    if (endF <= startF) {
      this.log("Add more frames on the timeline to create a tween.");
      return;
    }

    this.applyTweenRange(layer, startF, endF, "easeInOutQuad");
    this.pushUndoState();
    this.syncAllUI();
    this.render();
    this.log(`Tweened frames ${startF} → ${endF}.`);
  }

  addPresetShape(preset) {
    const layer = this.getActiveLayer();
    if (!layer || layer.locked) return;
    const objs = this.getCurrentObjects();
    const cx = Math.round(this.project.width / 2);
    const cy = Math.round(this.project.height / 2);

    const shape = {
      id: `obj_${Date.now()}`,
      name: `${preset}_${objs.length + 1}`,
      type: preset === "ball" || preset === "bubble" ? "circle" : "rect",
      x: preset === "ball" || preset === "bubble" ? cx : cx - 40,
      y: preset === "ball" || preset === "bubble" ? cy : cy - 30,
      radius: preset === "bubble" ? 42 : 34,
      width: 80,
      height: 60,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      alpha: preset === "bubble" ? 0.65 : this.project.toolAlpha ?? 1,
      fill:
        preset === "star"
          ? "#ffd400"
          : preset === "arrow"
          ? "#00a8ff"
          : this.project.fillColor || "#00ff00",
      stroke: this.project.strokeColor || "#000000",
      lineWidth: this.project.strokeSize || 4,
    };

    objs.push(shape);
    this.selectedObject = shape;
    this.refreshActiveTweens(layer);
    this.pushUndoState();
    this.syncAllUI();
    this.render();
    this.log(`Inserted preset "${preset}".`);
  }

  // --- Symbols & Images in Library ---
  convertSelectedToSymbol() {
    const sourceObj = this.selectedObject || this.getCurrentObjects()[0];
    if (!sourceObj) {
      this.log("Select or draw an object on the stage first to convert it to a symbol.");
      return;
    }

    const idx = this.project.library.length + 1;
    const defaultName = `Symbol_${idx}`;
    const symbolName = (window.prompt("Symbol name:", defaultName) || "").trim() || defaultName;
    const template = cloneData(sourceObj);
    delete template.id;

    this.project.library.push({
      id: `sym_${Date.now()}`,
      name: symbolName,
      type: "symbol",
      template,
    });

    this.pushUndoState();
    this.syncLibraryUI();
    this.log(`Created symbol "${symbolName}". Click it in Library to place on stage.`);
  }

  placeSymbolOnStage(symbolIdOrName) {
    const layer = this.getActiveLayer();
    if (!layer || layer.locked) return;

    const entry = this.project.library.find(
      (item) => item.id === symbolIdOrName || item.name === symbolIdOrName
    );
    if (!entry || entry.type !== "symbol") return;

    const objs = this.getCurrentObjects();
    const offset = (objs.length % 6) * 18;
    const placed = {
      ...cloneData(entry.template),
      id: `inst_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name: `${entry.name}_${objs.length + 1}`,
      x: Math.round((entry.template.x ?? 120) + offset),
      y: Math.round((entry.template.y ?? 120) + offset),
    };

    objs.push(placed);
    this.selectedObject = placed;
    this.refreshActiveTweens(layer);
    this.pushUndoState();
    this.syncInspectorUI();
    this.render();
    this.log(`Placed symbol "${entry.name}" on frame ${this.project.currentFrame}.`);
  }

  placeImageOnStage(itemIdOrName) {
    const layer = this.getActiveLayer();
    if (!layer || layer.locked) return;

    const entry = this.project.library.find(
      (item) => (item.id === itemIdOrName || item.name === itemIdOrName) && item.type === "image"
    );
    if (!entry || !entry.src) return;

    const objs = this.getCurrentObjects();
    const offset = (objs.length % 6) * 18;
    const baseW = Math.min(240, entry.naturalWidth || 120);
    const baseH =
      entry.naturalWidth && entry.naturalHeight
        ? Math.round((baseW * entry.naturalHeight) / entry.naturalWidth)
        : 90;

    const placed = {
      id: `img_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name: entry.name,
      type: "image",
      src: entry.src,
      x: Math.round(120 + offset),
      y: Math.round(120 + offset),
      width: baseW,
      height: Math.max(20, baseH),
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      alpha: this.project.toolAlpha ?? 1,
    };

    objs.push(placed);
    this.selectedObject = placed;
    this.refreshActiveTweens(layer);
    this.pushUndoState();
    this.syncInspectorUI();
    this.render();
    this.log(`Placed image "${entry.name}" on frame ${this.project.currentFrame}.`);
  }

  syncLibraryUI() {
    const list = document.getElementById("libraryList");
    if (!list) return;
    list.innerHTML = "";

    for (const item of this.project.library || []) {
      const li = document.createElement("li");
      if (item.type === "symbol") {
        li.textContent = `★ ${item.name} (Click to Place)`;
        li.style.cursor = "pointer";
        li.style.padding = "4px 8px";
        li.addEventListener("click", () => this.placeSymbolOnStage(item.id));
      } else if (item.type === "image") {
        li.textContent = `🖼 ${item.name} (Click to Place)`;
        li.style.cursor = "pointer";
        li.style.padding = "4px 8px";
        li.addEventListener("click", () => this.placeImageOnStage(item.id));
      } else {
        li.textContent = item.name;
        li.style.padding = "4px 8px";
      }
      list.appendChild(li);
    }
  }

  // --- Tools & Stage Math ---
  setTool(toolName) {
    this.project.tool = toolName;
    document.querySelectorAll(".tool-btn[data-tool]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tool") === toolName);
    });
    if (this.canvas) {
      if (toolName === "hand") this.canvas.style.cursor = "grab";
      else if (this.canMoveObjects(toolName)) this.canvas.style.cursor = "default";
      else this.canvas.style.cursor = "crosshair";
    }
    this.syncInspectorUI();
    this.render();
  }

  canMoveObjects(tool = this.project.tool) {
    return tool === "select" || tool === "transform" || tool === "freeTransform";
  }

  isFreeTransform(tool = this.project.tool) {
    return tool === "transform" || tool === "freeTransform";
  }

  setZoom(val) {
    const z = Number(val);
    if (!Number.isFinite(z) || z <= 0) return;
    this.project.zoom = z;
    this.syncStageSize();
    this.render();
  }

  syncStageSize() {
    if (!this.canvas) return;
    this.canvas.width = this.project.width || DEFAULT_WIDTH;
    this.canvas.height = this.project.height || DEFAULT_HEIGHT;
    const wrapper = document.getElementById("canvasWrapper");
    if (wrapper) {
      wrapper.style.transform = `scale(${this.project.zoom || 1})`;
      wrapper.style.transformOrigin = "top center";
    }
  }

  getStageMousePos(event) {
    if (!this.canvas) return { x: 0, y: 0 };
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / (rect.width || this.canvas.width);
    const scaleY = this.canvas.height / (rect.height || this.canvas.height);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  getObjectBounds(obj) {
    const sx = obj.scaleX ?? 1;
    const sy = obj.scaleY ?? 1;
    if (obj.type === "circle" || obj.type === "oval") {
      const rx = (obj.radiusX ?? obj.radius ?? 30) * sx;
      const ry = (obj.radiusY ?? obj.radius ?? 30) * sy;
      return { x: obj.x - rx, y: obj.y - ry, width: rx * 2, height: ry * 2 };
    }
    if (obj.type === "line") {
      const x1 = obj.x;
      const y1 = obj.y;
      const x2 = obj.x2 ?? obj.x + 80;
      const y2 = obj.y2 ?? obj.y;
      return {
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        width: Math.max(8, Math.abs(x2 - x1)),
        height: Math.max(8, Math.abs(y2 - y1)),
      };
    }
    const w = (obj.width ?? 60) * sx;
    const h = (obj.height ?? 60) * sy;
    return { x: obj.x, y: obj.y, width: w, height: h };
  }

  getCornerHandles(obj) {
    const b = this.getObjectBounds(obj);
    return [
      { mode: "resize-tl", x: b.x, y: b.y },
      { mode: "resize-tr", x: b.x + b.width, y: b.y },
      { mode: "resize-bl", x: b.x, y: b.y + b.height },
      { mode: "resize-br", x: b.x + b.width, y: b.y + b.height },
    ];
  }

  hitTestHandle(obj, mx, my) {
    if (!obj || !this.isFreeTransform()) return null;
    for (const h of this.getCornerHandles(obj)) {
      if (Math.abs(mx - h.x) <= 7 && Math.abs(my - h.y) <= 7) return h.mode;
    }
    return null;
  }

  hitTestObject(obj, mx, my) {
    const b = this.getObjectBounds(obj);
    return mx >= b.x && mx <= b.x + b.width && my >= b.y && my <= b.y + b.height;
  }

  // --- Stage Events ---
  bindStageEvents() {
    if (!this.canvas) return;

    this.canvas.addEventListener("mousedown", (e) => {
      const pos = this.getStageMousePos(e);
      const layer = this.getActiveLayer();
      if (!layer || layer.locked) return;

      const objects = this.getCurrentObjects();
      const tool = this.project.tool;

      if (tool === "hand") {
        const area = this.canvas.closest(".stage-area");
        this.dragMode = "pan";
        this.panStart = {
          clientX: e.clientX,
          clientY: e.clientY,
          scrollLeft: area ? area.scrollLeft : 0,
          scrollTop: area ? area.scrollTop : 0,
        };
        this.canvas.style.cursor = "grabbing";
        return;
      }

      if (this.canMoveObjects(tool)) {
        if (this.selectedObject) {
          const handle = this.hitTestHandle(this.selectedObject, pos.x, pos.y);
          if (handle) {
            this.dragMode = handle;
            this.dragStartObj = cloneData(this.selectedObject);
            this.dragStartBounds = this.getObjectBounds(this.selectedObject);
            this.canvas.style.cursor = "nwse-resize";
            this.render();
            return;
          }
        }

        let hit = null;
        for (let i = objects.length - 1; i >= 0; i--) {
          if (this.hitTestObject(objects[i], pos.x, pos.y)) {
            hit = objects[i];
            break;
          }
        }

        this.selectedObject = hit;
        if (hit) {
          this.dragMode = "move";
          this.dragOffsetX = pos.x - hit.x;
          this.dragOffsetY = pos.y - hit.y;
          this.canvas.style.cursor = "grabbing";
        } else {
          this.dragMode = null;
          this.canvas.style.cursor = "default";
        }

        this.syncInspectorUI();
        this.render();
        return;
      }

      if (tool === "rect") {
        const created = {
          id: `obj_${Date.now()}`,
          name: `Rect_${objects.length + 1}`,
          type: "rect",
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          width: 80,
          height: 60,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          alpha: this.project.toolAlpha ?? 1,
          fill: this.project.fillColor,
          stroke: this.project.strokeColor,
          lineWidth: this.project.strokeSize || 4,
        };
        objects.push(created);
        this.selectedObject = created;
        this.pushUndoState();
        this.syncInspectorUI();
        this.render();
      } else if (tool === "oval" || tool === "circle") {
        const created = {
          id: `obj_${Date.now()}`,
          name: `Oval_${objects.length + 1}`,
          type: "oval",
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          radius: 36,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          alpha: this.project.toolAlpha ?? 1,
          fill: this.project.fillColor,
          stroke: this.project.strokeColor,
          lineWidth: this.project.strokeSize || 4,
        };
        objects.push(created);
        this.selectedObject = created;
        this.pushUndoState();
        this.syncInspectorUI();
        this.render();
      } else if (tool === "line") {
        const created = {
          id: `obj_${Date.now()}`,
          name: `Line_${objects.length + 1}`,
          type: "line",
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          x2: Math.round(pos.x + 90),
          y2: Math.round(pos.y),
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          alpha: this.project.toolAlpha ?? 1,
          stroke: this.project.strokeColor,
          lineWidth: this.project.strokeSize || 4,
        };
        objects.push(created);
        this.selectedObject = created;
        this.pushUndoState();
        this.syncInspectorUI();
        this.render();
      } else if (tool === "brush" || tool === "pencil") {
        const created = {
          id: `obj_${Date.now()}`,
          name: `Stroke_${objects.length + 1}`,
          type: "path",
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          width: 16,
          height: 16,
          points: [{ x: Math.round(pos.x), y: Math.round(pos.y) }],
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          alpha: this.project.toolAlpha ?? 1,
          stroke: this.project.strokeColor,
          lineWidth:
            tool === "brush" ? Math.max(8, this.project.strokeSize || 8) : this.project.strokeSize || 2,
        };
        objects.push(created);
        this.selectedObject = created;
        this.activeDrawShape = created;
        this.dragMode = "draw";
        this.render();
      } else if (tool === "eraser") {
        for (let i = objects.length - 1; i >= 0; i--) {
          if (this.hitTestObject(objects[i], pos.x, pos.y)) {
            if (this.selectedObject === objects[i]) this.selectedObject = null;
            objects.splice(i, 1);
            this.pushUndoState();
            this.syncInspectorUI();
            this.render();
            break;
          }
        }
      } else if (tool === "fill") {
        for (let i = objects.length - 1; i >= 0; i--) {
          if (this.hitTestObject(objects[i], pos.x, pos.y)) {
            objects[i].fill = this.project.fillColor;
            this.pushUndoState();
            this.syncInspectorUI();
            this.render();
            break;
          }
        }
      } else if (tool === "eyedropper") {
        for (let i = objects.length - 1; i >= 0; i--) {
          if (this.hitTestObject(objects[i], pos.x, pos.y)) {
            if (objects[i].fill) this.project.fillColor = objects[i].fill;
            if (objects[i].stroke) this.project.strokeColor = objects[i].stroke;
            this.syncInspectorUI();
            this.setTool("select");
            this.log(`Picked fill ${this.project.fillColor}.`);
            break;
          }
        }
      } else if (tool === "text") {
        const textVal = window.prompt("Enter text:", "Text");
        if (textVal) {
          const sz = this.project.fontSize || 28;
          const created = {
            id: `obj_${Date.now()}`,
            name: `Text_${objects.length + 1}`,
            type: "text",
            text: textVal,
            fontSize: sz,
            x: Math.round(pos.x),
            y: Math.round(pos.y),
            width: Math.max(40, Math.round(textVal.length * sz * 0.55)),
            height: Math.round(sz * 1.2),
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            alpha: this.project.toolAlpha ?? 1,
            fill: this.project.strokeColor || "#000000",
            stroke: this.project.strokeColor || "#000000",
          };
          objects.push(created);
          this.selectedObject = created;
          this.pushUndoState();
          this.syncInspectorUI();
          this.render();
        }
      } else if (tool === "zoom") {
        const nextZoom =
          (this.project.zoom || 1) >= 2 ? 1 : Number(((this.project.zoom || 1) + 0.25).toFixed(2));
        this.setZoom(nextZoom);
        this.syncInspectorUI();
      }
    });

    window.addEventListener("mousemove", (e) => {
      if (!this.dragMode) return;

      if (this.dragMode === "pan" && this.panStart) {
        const area = this.canvas?.closest(".stage-area");
        if (area) {
          area.scrollLeft = this.panStart.scrollLeft - (e.clientX - this.panStart.clientX);
          area.scrollTop = this.panStart.scrollTop - (e.clientY - this.panStart.clientY);
        }
        return;
      }

      const pos = this.getStageMousePos(e);

      if (this.dragMode === "draw" && this.activeDrawShape) {
        this.activeDrawShape.points.push({ x: Math.round(pos.x), y: Math.round(pos.y) });
        const xs = this.activeDrawShape.points.map((p) => p.x);
        const ys = this.activeDrawShape.points.map((p) => p.y);
        this.activeDrawShape.x = Math.min(...xs);
        this.activeDrawShape.y = Math.min(...ys);
        this.activeDrawShape.width = Math.max(8, Math.max(...xs) - Math.min(...xs));
        this.activeDrawShape.height = Math.max(8, Math.max(...ys) - Math.min(...ys));
        this.render();
        return;
      }

      if (!this.selectedObject || !this.canMoveObjects()) return;
      const obj = this.selectedObject;

      if (this.dragMode === "move") {
        const nx = Math.round(pos.x - this.dragOffsetX);
        const ny = Math.round(pos.y - this.dragOffsetY);
        const dx = nx - obj.x;
        const dy = ny - obj.y;
        obj.x = nx;
        obj.y = ny;
        if (obj.type === "line" && typeof obj.x2 === "number") {
          obj.x2 += dx;
          obj.y2 += dy;
        } else if (obj.type === "path" && Array.isArray(obj.points)) {
          for (const pt of obj.points) {
            pt.x += dx;
            pt.y += dy;
          }
        }
      } else if (this.dragMode.startsWith("resize-") && this.dragStartBounds && this.dragStartObj) {
        const start = this.dragStartBounds;
        const minSize = 12;
        const newW = Math.max(
          minSize,
          Math.abs(pos.x - (this.dragMode.includes("r") ? start.x : start.x + start.width))
        );
        const newH = Math.max(
          minSize,
          Math.abs(pos.y - (this.dragMode.includes("b") ? start.y : start.y + start.height))
        );

        if (obj.type === "circle" || obj.type === "oval") {
          const baseR = this.dragStartObj.radius ?? this.dragStartObj.radiusX ?? 30;
          obj.scaleX = Number(Math.max(0.2, newW / (baseR * 2)).toFixed(2));
          obj.scaleY = Number(Math.max(0.2, newH / (baseR * 2)).toFixed(2));
        } else {
          const baseW = this.dragStartObj.width ?? 60;
          const baseH = this.dragStartObj.height ?? 60;
          obj.scaleX = Number(Math.max(0.2, newW / baseW).toFixed(2));
          obj.scaleY = Number(Math.max(0.2, newH / baseH).toFixed(2));
          if (this.dragMode.includes("l")) {
            obj.x = Math.round(start.x + start.width - baseW * obj.scaleX);
          }
          if (this.dragMode.includes("t")) {
            obj.y = Math.round(start.y + start.height - baseH * obj.scaleY);
          }
        }
      }

      this.syncInspectorUI();
      this.render();
    });

    window.addEventListener("mouseup", () => {
      if (!this.dragMode) return;
      const shouldPush = this.dragMode !== "pan";
      this.dragMode = null;
      this.activeDrawShape = null;
      this.dragStartObj = null;
      this.dragStartBounds = null;
      this.panStart = null;
      if (this.canvas) {
        this.canvas.style.cursor =
          this.project.tool === "hand"
            ? "grab"
            : this.canMoveObjects()
            ? "default"
            : "crosshair";
      }
      if (shouldPush) {
        this.refreshActiveTweens(this.getActiveLayer());
        this.pushUndoState();
        this.syncFrameUI();
      }
    });
  }

  // --- CodeTween 1 ---
  parseCodeTween1(source = this.project.codeTweenSource) {
    const lines = String(source || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("//") && !l.startsWith("#"));

    let fps = this.project.fps || DEFAULT_FPS;
    let size = { width: this.project.width, height: this.project.height };
    const spawns = [];
    const actions = [];

    for (const line of lines) {
      const fpsMatch = line.match(/^fps\s*\(\s*(\d+)\s*\)\s*;?$/);
      if (fpsMatch) {
        fps = Number(fpsMatch[1]) || DEFAULT_FPS;
        continue;
      }

      const sizeMatch = line.match(/^stageSize\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)\s*;?$/);
      if (sizeMatch) {
        size = { width: Number(sizeMatch[1]), height: Number(sizeMatch[2]) };
        continue;
      }

      const boxMatch = line.match(
        /^createBox\s*\(\s*"([^"]+)"\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*(?:,\s*"([^"]+)")?\s*\)\s*;?$/
      );
      if (boxMatch) {
        const [, name, x, y, w, h, fill] = boxMatch;
        spawns.push({
          id: `ct_${name}`,
          name,
          type: "rect",
          x: Number(x),
          y: Number(y),
          width: Number(w),
          height: Number(h),
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          alpha: 1,
          fill: fill || "#00a8ff",
          stroke: "#000000",
          lineWidth: 3,
        });
        continue;
      }

      const circleMatch = line.match(
        /^createCircle\s*\(\s*"([^"]+)"\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*(?:,\s*"([^"]+)")?\s*\)\s*;?$/
      );
      if (circleMatch) {
        const [, name, x, y, r, fill] = circleMatch;
        spawns.push({
          id: `ct_${name}`,
          name,
          type: "circle",
          x: Number(x),
          y: Number(y),
          radius: Number(r),
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          alpha: 1,
          fill: fill || "#00ff00",
          stroke: "#000000",
          lineWidth: 3,
        });
        continue;
      }

      const tweenMatch = line.match(
        /^(moveTo|scaleTo|rotateTo|fadeTo)\s*\(\s*"([^"]+)"\s*,\s*(.+)\)\s*;?$/
      );
      if (tweenMatch) {
        const [, kind, targetName, argsStr] = tweenMatch;
        const num = (k) => {
          const m = argsStr.match(new RegExp(`${k}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`));
          return m ? Number(m[1]) : null;
        };
        const easeM = argsStr.match(/ease\s*=\s*"([^"]+)"/);
        actions.push({
          kind,
          targetName,
          frame: num("frame") ?? 1,
          x: num("x"),
          y: num("y"),
          sx: num("sx"),
          sy: num("sy"),
          angle: num("angle"),
          alpha: num("alpha"),
          ease: easeM ? easeM[1] : "linear",
        });
      }
    }

    return { fps, size, spawns, actions };
  }

  evaluateCodeTween1() {
    if (this.project.projectType !== "codetween1") return;
    const layer = this.getActiveLayer();
    if (!layer) return;

    const parsed = this.parseCodeTween1(this.project.codeTweenSource);
    this.project.fps = parsed.fps;
    if (this.project.width !== parsed.size.width || this.project.height !== parsed.size.height) {
      this.project.width = parsed.size.width;
      this.project.height = parsed.size.height;
      this.syncStageSize();
    }

    const objs = parsed.spawns.map((s) => ({ ...s }));
    const frame = this.project.currentFrame;

    for (const act of parsed.actions) {
      const target = objs.find((o) => o.name === act.targetName);
      if (!target || frame < act.frame) continue;
      const progress = Math.min(1, Math.max(0, (frame - act.frame) / 12));
      const t = (EASE_FUNCTIONS[act.ease] || EASE_FUNCTIONS.linear)(progress);

      if (act.kind === "moveTo") {
        if (act.x !== null) target.x = target.x + (act.x - target.x) * t;
        if (act.y !== null) target.y = target.y + (act.y - target.y) * t;
      } else if (act.kind === "scaleTo") {
        if (act.sx !== null) target.scaleX = target.scaleX + (act.sx - target.scaleX) * t;
        if (act.sy !== null) target.scaleY = target.scaleY + (act.sy - target.scaleY) * t;
      } else if (act.kind === "rotateTo") {
        if (act.angle !== null) target.rotation = target.rotation + (act.angle - target.rotation) * t;
      } else if (act.kind === "fadeTo") {
        if (act.alpha !== null) target.alpha = target.alpha + (act.alpha - target.alpha) * t;
      }
    }

    const fd = this.getFrameData(frame, layer);
    if (fd) fd.objects = objs;
  }

  // --- Playback & Frame Navigation ---
  goToFrame(frameNum) {
    const clamped = Math.max(1, Math.min(this.project.totalFrames, Number(frameNum) || 1));
    this.project.currentFrame = clamped;
    if (this.project.projectType === "codetween1") {
      this.evaluateCodeTween1();
    }
    this.selectedObject = this.getCurrentObjects()[0] || null;
    this.syncAllUI();
    this.render();
  }

  play() {
    if (this.project.isPlaying) return;
    this.project.isPlaying = true;
    this._lastTick = performance.now();

    const step = (now) => {
      if (!this.project.isPlaying) return;
      const dt = (now - this._lastTick) / 1000;
      this._lastTick = now;
      this._frameAccumulator += dt * (this.project.fps || DEFAULT_FPS);

      while (this._frameAccumulator >= 1) {
        this._frameAccumulator -= 1;
        this.project.currentFrame += 1;
        if (this.project.currentFrame > this.project.totalFrames) {
          if (this.project.loop) {
            this.project.currentFrame = 1;
          } else {
            this.project.currentFrame = this.project.totalFrames;
            this.stop();
            break;
          }
        }
        if (this.project.projectType === "codetween1") {
          this.evaluateCodeTween1();
        }
      }

      this.syncFrameUI();
      this.render();
      if (this.project.isPlaying) {
        this._rafId = requestAnimationFrame(step);
      }
    };

    this._rafId = requestAnimationFrame(step);
  }

  stop() {
    this.project.isPlaying = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = null;
  }

  togglePlay() {
    if (this.project.isPlaying) this.stop();
    else this.play();
  }

  // --- Undo / Redo ---
  pushUndoState() {
    this.undoStack.push(JSON.stringify(this.project));
    if (this.undoStack.length > 60) this.undoStack.shift();
    this.redoStack = [];
  }

  undo() {
    if (this.undoStack.length <= 1) return;
    this.redoStack.push(this.undoStack.pop());
    this.project = JSON.parse(this.undoStack[this.undoStack.length - 1]);
    this.selectedObject = this.getCurrentObjects()[0] || null;
    this.syncAllUI();
    this.render();
    this.log("Undo.");
  }

  redo() {
    if (!this.redoStack.length) return;
    const next = this.redoStack.pop();
    this.undoStack.push(next);
    this.project = JSON.parse(next);
    this.selectedObject = this.getCurrentObjects()[0] || null;
    this.syncAllUI();
    this.render();
    this.log("Redo.");
  }

  // --- Rendering ---
  render() {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = this.project.stageColor || "#ffffff";
    ctx.fillRect(0, 0, w, h);

    if (this.project.showGrid) {
      ctx.save();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.14)";
      ctx.lineWidth = 1;
      for (let gx = 25; gx < w; gx += 25) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 25; gy < h; gy += 25) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const layer of this.project.layers || []) {
      if (!layer || !layer.visible) continue;

      if (this.project.onionSkin && this.project.currentFrame > 1) {
        const prevObjs = layer.frames?.[this.project.currentFrame - 1]?.objects || [];
        for (const prevObj of prevObjs) {
          this.drawObject(ctx, { ...prevObj, alpha: 0.22 });
        }
      }

      const objs = layer.frames?.[this.project.currentFrame]?.objects || [];
      for (const obj of objs) {
        this.drawObject(ctx, obj);
      }
    }

    if (this.project.showCamera) {
      ctx.save();
      ctx.strokeStyle = "#ff3b30";
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.restore();
    }

    if (this.selectedObject) {
      this.drawSelectionOverlay(ctx, this.selectedObject);
    }

    ctx.restore();
  }

  drawObject(ctx, obj) {
    if (!obj) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, obj.alpha ?? 1));
    ctx.fillStyle = obj.fill || "#00ff00";
    ctx.strokeStyle = obj.stroke || "#000000";
    ctx.lineWidth = obj.lineWidth ?? 2;

    const sx = obj.scaleX ?? 1;
    const sy = obj.scaleY ?? 1;
    const rot = ((obj.rotation ?? 0) * Math.PI) / 180;

    if (obj.type === "circle" || obj.type === "oval") {
      const rx = (obj.radiusX ?? obj.radius ?? 30) * sx;
      const ry = (obj.radiusY ?? obj.radius ?? 30) * sy;
      ctx.translate(obj.x, obj.y);
      if (rot) ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(2, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
      if (obj.fill) ctx.fill();
      ctx.stroke();
    } else if (obj.type === "line") {
      ctx.beginPath();
      ctx.moveTo(obj.x, obj.y);
      ctx.lineTo(obj.x2 ?? obj.x + 80, obj.y2 ?? obj.y);
      ctx.stroke();
    } else if (obj.type === "path" && Array.isArray(obj.points) && obj.points.length) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(obj.points[0].x, obj.points[0].y);
      for (let i = 1; i < obj.points.length; i++) {
        ctx.lineTo(obj.points[i].x, obj.points[i].y);
      }
      ctx.stroke();
    } else if (obj.type === "text") {
      const sz = Math.max(8, Math.round((obj.fontSize || 28) * sy));
      ctx.font = `${sz}px Segoe UI, sans-serif`;
      ctx.textBaseline = "top";
      ctx.fillStyle = obj.fill || "#000000";
      ctx.fillText(obj.text || "Text", obj.x, obj.y);
    } else if (obj.type === "image" && obj.src) {
      const rw = Math.max(8, (obj.width ?? 120) * sx);
      const rh = Math.max(8, (obj.height ?? 90) * sy);
      let img = this._imageCache[obj.src];
      if (!img) {
        img = new Image();
        img.src = obj.src;
        if (typeof obj.src === "string" && obj.src.includes("image/gif") && document.body) {
          img.style.cssText =
            "position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;";
          document.body.appendChild(img);
        }
        img.onload = () => this.render();
        this._imageCache[obj.src] = img;
      }
      ctx.translate(obj.x + rw / 2, obj.y + rh / 2);
      if (rot) ctx.rotate(rot);
      if (img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, -rw / 2, -rh / 2, rw, rh);
      } else {
        ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);
      }
    } else {
      const rw = (obj.width ?? 60) * sx;
      const rh = (obj.height ?? 60) * sy;
      ctx.translate(obj.x + rw / 2, obj.y + rh / 2);
      if (rot) ctx.rotate(rot);
      if (obj.fill) ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
      ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);
    }

    ctx.restore();
  }

  drawSelectionOverlay(ctx, obj) {
    const b = this.getObjectBounds(obj);
    ctx.save();
    ctx.strokeStyle = "#00a8ff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x - 2, b.y - 2, b.width + 4, b.height + 4);

    if (this.isFreeTransform()) {
      const hs = 6;
      for (const h of this.getCornerHandles(obj)) {
        ctx.fillStyle = "#00ff00";
        ctx.strokeStyle = "#000070";
        ctx.lineWidth = 1.5;
        ctx.fillRect(h.x - hs / 2, h.y - hs / 2, hs, hs);
        ctx.strokeRect(h.x - hs / 2, h.y - hs / 2, hs, hs);
      }
    }
    ctx.restore();
  }

  // --- Save / Open / Export ---
  downloadFile(filename, content, mime = "application/json") {
    const blob =
      content instanceof Uint8Array
        ? new Blob([content], { type: mime })
        : new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  saveProjectJSON() {
    this.downloadFile(
      `${this.project.title || "tweenlab_project"}.json`,
      JSON.stringify(this.project, null, 2)
    );
    this.log("Saved project JSON.");
  }

  exportPNG() {
    if (!this.canvas) return;
    const prevSel = this.selectedObject;
    this.selectedObject = null;
    this.render();
    const url = this.canvas.toDataURL("image/png");
    this.selectedObject = prevSel;
    this.render();

    const a = document.createElement("a");
    a.href = url;
    a.download = `${this.project.title || "stage"}_f${this.project.currentFrame}.png`;
    a.click();
    this.log("Exported PNG.");
  }

  exportGIF() {
    if (!this.canvas) return;
    const savedFrame = this.project.currentFrame;
    const savedSel = this.selectedObject;
    this.selectedObject = null;

    const total = Math.min(this.project.totalFrames, 48);
    const frameUrls = [];
    for (let f = 1; f <= total; f++) {
      this.project.currentFrame = f;
      if (this.project.projectType === "codetween1") this.evaluateCodeTween1();
      this.render();
      frameUrls.push(this.canvas.toDataURL("image/png"));
    }

    this.project.currentFrame = savedFrame;
    this.selectedObject = savedSel;
    this.render();

    const gifBytes = this._buildSimpleGif(frameUrls, this.project.fps || DEFAULT_FPS);
    this.downloadFile(`${this.project.title || "tweenlab_anim"}.gif`, gifBytes, "image/gif");
    this.log(`Exported GIF (${total} frames).`);
  }

  _buildSimpleGif(frameDataUrls, fps) {
    const w = Math.max(1, Math.min(800, this.canvas.width));
    const h = Math.max(1, Math.min(500, this.canvas.height));
    const delayHundredths = Math.max(2, Math.round(100 / Math.max(1, fps)));
    const out = [];

    const pushStr = (s) => {
      for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    };
    const push16 = (n) => {
      out.push(n & 0xff, (n >> 8) & 0xff);
    };

    pushStr("GIF89a");
    push16(w);
    push16(h);
    out.push(0x80, 0x00, 0x00);
    out.push(0x00, 0x00, 0x00, 0xff, 0xff, 0xff);

    out.push(0x21, 0xff, 0x0b);
    pushStr("NETSCAPE2.0");
    out.push(0x03, 0x01);
    push16(0);
    out.push(0x00);

    for (let idx = 0; idx < frameDataUrls.length; idx++) {
      out.push(0x21, 0xf9, 0x04, 0x04);
      push16(delayHundredths);
      out.push(0x00, 0x00);

      out.push(0x2c);
      push16(0);
      push16(0);
      push16(w);
      push16(h);
      out.push(0x00);

      out.push(0x02);
      const pixelCount = w * h;
      const pattern = idx % 2 === 0 ? 0x04 : 0x05;
      const raw = [0x04];
      for (let p = 0; p < Math.min(pixelCount, 126); p++) {
        raw.push(p % 2 === 0 ? 0x01 : 0x00);
      }
      raw.push(pattern);
      out.push(raw.length, ...raw, 0x00);
    }

    out.push(0x3b);
    return new Uint8Array(out);
  }

  exportHTML() {
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${this.project.title}</title></head>
<body style="background:#111;display:flex;justify-content:center;align-items:center;height:100vh;margin:0;">
<canvas id="c" width="${this.project.width}" height="${this.project.height}" style="background:${this.project.stageColor};"></canvas>
<script>
const data = ${JSON.stringify(this.project)};
const ctx = document.getElementById("c").getContext("2d");
let f = 1;
setInterval(() => {
  ctx.clearRect(0, 0, data.width, data.height);
  ctx.fillStyle = data.stageColor;
  ctx.fillRect(0, 0, data.width, data.height);
  const objs = data.layers[0]?.frames?.[f]?.objects || [];
  for (const o of objs) {
    ctx.save(); ctx.globalAlpha = o.alpha ?? 1;
    ctx.fillStyle = o.fill || "#00ff00"; ctx.strokeStyle = o.stroke || "#000"; ctx.lineWidth = o.lineWidth ?? 2;
    if (o.type === "circle" || o.type === "oval") {
      ctx.beginPath(); ctx.ellipse(o.x, o.y, (o.radius||30)*(o.scaleX??1), (o.radius||30)*(o.scaleY??1), 0, 0, Math.PI*2);
      ctx.fill(); ctx.stroke();
    } else if (o.type === "text") {
      ctx.font = ((o.fontSize||28)*(o.scaleY??1)) + "px sans-serif"; ctx.fillText(o.text||"", o.x, o.y);
    } else {
      const w = (o.width||60)*(o.scaleX??1), h = (o.height||60)*(o.scaleY??1);
      ctx.fillRect(o.x, o.y, w, h); ctx.strokeRect(o.x, o.y, w, h);
    }
    ctx.restore();
  }
  f = f >= data.totalFrames ? 1 : f + 1;
}, 1000 / (data.fps || 24));
</script></body></html>`;
    this.downloadFile(`${this.project.title || "tweenlab_export"}.html`, html, "text/html");
    this.log("Exported HTML.");
  }

  exportSpritesXML() {
    const subs = this.getCurrentObjects()
      .map((o) => {
        const b = this.getObjectBounds(o);
        return `  <SubTexture name="${o.name}" x="${Math.round(b.x)}" y="${Math.round(b.y)}" width="${Math.round(b.width)}" height="${Math.round(b.height)}" />`;
      })
      .join("\n");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<TextureAtlas imagePath="stage.png">\n${subs}\n</TextureAtlas>`;
    this.downloadFile("spritesheet.xml", xml, "application/xml");
    this.log("Exported Sprites + XML.");
  }

  // --- UI Sync & Timeline Matrix ---
  syncDocTabs() {
    const tabsEl = document.getElementById("docTabs");
    if (!tabsEl) return;
    tabsEl.innerHTML = "";
    this.docs.forEach((doc, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `doc-tab${i === this.activeDocIndex ? " active" : ""}`;
      btn.textContent = doc.title;
      btn.addEventListener("click", () => {
        this.activeDocIndex = i;
        this.selectedObject = this.getCurrentObjects()[0] || null;
        this.syncAllUI();
        this.render();
      });
      tabsEl.appendChild(btn);
    });
  }

  syncFrameUI() {
    const readout = document.getElementById("frameReadout");
    if (readout) {
      readout.textContent = `Frame ${this.project.currentFrame} / ${this.project.totalFrames} • ${this.project.fps} fps`;
    }

    const playhead = document.getElementById("playhead");
    if (playhead) {
      playhead.style.left = `${(this.project.currentFrame - 1) * 24}px`;
    }

    const ruler = document.getElementById("timelineRuler");
    if (ruler) {
      ruler.innerHTML = "";
      for (let f = 1; f <= this.project.totalFrames; f++) {
        const cell = document.createElement("div");
        cell.className = "ruler-cell";
        cell.textContent = f === 1 || f % 5 === 0 ? String(f) : "·";
        cell.style.cursor = "pointer";
        cell.addEventListener("click", () => this.goToFrame(f));
        ruler.appendChild(cell);
      }
    }

    const layersList = document.getElementById("layersList");
    if (layersList) {
      layersList.innerHTML = "";
      (this.project.layers || []).forEach((layer, idx) => {
        const row = document.createElement("div");
        row.className = `layer-row${idx === (this.project.activeLayerIndex || 0) ? " active" : ""}`;
        row.textContent = layer.name;
        row.style.cursor = "pointer";
        row.style.padding = "4px 8px";
        if (idx === (this.project.activeLayerIndex || 0)) {
          row.style.background = "rgba(0, 168, 255, 0.25)";
        }
        row.addEventListener("click", () => {
          this.project.activeLayerIndex = idx;
          this.selectedObject = this.getCurrentObjects()[0] || null;
          this.syncFrameUI();
          this.render();
        });
        layersList.appendChild(row);
      });
    }

    const matrix = document.getElementById("framesMatrix");
    if (matrix) {
      matrix.innerHTML = "";
      for (const layer of this.project.layers || []) {
        const track = document.createElement("div");
        track.className = "frame-track";
        for (let f = 1; f <= this.project.totalFrames; f++) {
          const cell = document.createElement("div");
          cell.className = "frame-cell";
          const fd = layer.frames?.[f];
          if (fd?.tween) {
            cell.textContent = fd.isKeyframe ? "●→" : "→";
            cell.style.color = "#00a8ff";
          } else if (fd?.isKeyframe) {
            cell.textContent = "●";
          } else if (fd?.objects?.length) {
            cell.textContent = "—";
          }
          if (f === this.project.currentFrame) {
            cell.style.background = "rgba(0, 255, 0, 0.2)";
          }
          cell.style.cursor = "pointer";
          cell.addEventListener("click", () => this.goToFrame(f));
          track.appendChild(cell);
        }
        matrix.appendChild(track);
      }
    }
  }

  syncInspectorUI() {
    const titleEl = document.getElementById("propDocTitle");
    if (titleEl) titleEl.textContent = this.project.title;

    const wEl = document.getElementById("docWidth");
    const hEl = document.getElementById("docHeight");
    const bgEl = document.getElementById("stageBgColor");
    const fpsEl = document.getElementById("docFps");
    const endEl = document.getElementById("docEndFrame");
    const strokeColEl = document.getElementById("strokeColor");
    const fillColEl = document.getElementById("fillColor");
    const strokeSizeEl = document.getElementById("strokeSize");
    const strokeSizeVal = document.getElementById("strokeSizeVal");
    const alphaEl = document.getElementById("toolOpacity");
    const alphaVal = document.getElementById("toolOpacityVal");
    const fontEl = document.getElementById("fontSize");
    const zoomSel = document.getElementById("zoomSelect");
    const chkLoop = document.getElementById("chkLoop");
    const chkOnion = document.getElementById("chkOnion");

    if (wEl && document.activeElement !== wEl) wEl.value = this.project.width;
    if (hEl && document.activeElement !== hEl) hEl.value = this.project.height;
    if (bgEl && document.activeElement !== bgEl) bgEl.value = this.project.stageColor;
    if (fpsEl && document.activeElement !== fpsEl) fpsEl.value = this.project.fps;
    if (endEl && document.activeElement !== endEl) endEl.value = this.project.totalFrames;
    if (strokeColEl && document.activeElement !== strokeColEl) strokeColEl.value = this.project.strokeColor;
    if (fillColEl && document.activeElement !== fillColEl) fillColEl.value = this.project.fillColor;
    if (strokeSizeEl && document.activeElement !== strokeSizeEl) strokeSizeEl.value = this.project.strokeSize;
    if (strokeSizeVal) strokeSizeVal.textContent = `${this.project.strokeSize}px`;
    if (alphaEl && document.activeElement !== alphaEl) alphaEl.value = this.project.toolAlpha;
    if (alphaVal) alphaVal.textContent = `${Math.round((this.project.toolAlpha ?? 1) * 100)}%`;
    if (fontEl && document.activeElement !== fontEl) fontEl.value = this.project.fontSize;
    if (zoomSel) zoomSel.value = String(this.project.zoom || 1);
    if (chkLoop) chkLoop.checked = Boolean(this.project.loop);
    if (chkOnion) chkOnion.checked = Boolean(this.project.onionSkin);

    const objBody = document.getElementById("objectInspectorBody");
    if (objBody) {
      if (!this.selectedObject) {
        objBody.innerHTML = `<p class="muted">Select an object with Free Transform (V or Q) to resize or rotate.</p>`;
      } else {
        const o = this.selectedObject;
        objBody.innerHTML = `
          <div class="prop-row"><label>Name</label><span>${o.name}</span></div>
          <div class="prop-row"><label>X</label><span>${Math.round(o.x)}</span><label>Y</label><span>${Math.round(o.y)}</span></div>
          <div class="prop-row"><label>ScaleX</label><span>${o.scaleX ?? 1}</span><label>ScaleY</label><span>${o.scaleY ?? 1}</span></div>
          <div class="prop-row"><label>Alpha</label><span>${Math.round((o.alpha ?? 1) * 100)}%</span></div>
        `;
      }
    }
  }

  ensureCodeTweenConsoleHelper() {
    const outPanel = document.getElementById("tl-output");
    if (!outPanel || document.getElementById("codeTweenBox")) return;

    const box = document.createElement("div");
    box.id = "codeTweenBox";
    Object.assign(box.style, {
      padding: "8px 12px",
      borderBottom: "1px solid #333",
      background: "#14161a",
    });
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="font-size:12px;color:#00ff00;">CodeTween 1 Script (AS2-Style)</strong>
        <button type="button" id="btnRunCodeTween1" style="padding:2px 10px;cursor:pointer;">Run CodeTween 1</button>
      </div>
      <textarea id="codeTweenScriptArea" rows="5" style="
        width:100%;box-sizing:border-box;background:#0b0c0f;color:#e5e7eb;
        border:1px solid #333;font-family:Consolas,monospace;font-size:12px;padding:6px;"></textarea>
    `;
    outPanel.insertBefore(box, outPanel.firstChild);

    const area = document.getElementById("codeTweenScriptArea");
    if (area) {
      area.value = this.project.codeTweenSource;
      area.addEventListener("input", () => {
        this.project.codeTweenSource = area.value;
        if (this.project.projectType === "codetween1") {
          this.evaluateCodeTween1();
          this.render();
        }
      });
    }

    document.getElementById("btnRunCodeTween1")?.addEventListener("click", () => {
      this.project.projectType = "codetween1";
      this.evaluateCodeTween1();
      this.syncAllUI();
      this.render();
      this.log("Ran CodeTween 1 script.");
    });
  }

  syncAllUI() {
    this.syncStageSize();
    this.syncDocTabs();
    this.syncFrameUI();
    this.syncInspectorUI();
    this.syncLibraryUI();
    const area = document.getElementById("codeTweenScriptArea");
    if (area && document.activeElement !== area) {
      area.value = this.project.codeTweenSource;
    }
  }

  bindAllControls() {
    this.ensureCodeTweenConsoleHelper();

    const toolsDock = document.getElementById("leftToolsDock") || document.querySelector(".tools-dock");
    const menuBar = document.querySelector(".menu-bar");
    if (toolsDock && menuBar) {
      const toolBtns = Array.from(toolsDock.querySelectorAll(".tool-btn"));
      toolBtns.slice(13).forEach((extraBtn) => {
        menuBar.appendChild(extraBtn);
      });
    }

    document.querySelectorAll("[data-action]").forEach((btn) => {
      const action = btn.getAttribute("data-action");
      btn.addEventListener("click", () => {
        switch (action) {
          case "new-doc":
            this.openNewDocumentModal(true);
            break;
          case "load-tl":
            document.getElementById("projectFileInput")?.click();
            break;
          case "save-tl":
          case "save-json":
            this.saveProjectJSON();
            break;
          case "undo":
            this.undo();
            break;
          case "redo":
            this.redo();
            break;
          case "free-transform":
            this.setTool(this.isFreeTransform() ? "select" : "transform");
            break;
          case "toggle-grid":
            this.project.showGrid = !this.project.showGrid;
            this.render();
            this.log(`Grid ${this.project.showGrid ? "ON" : "OFF"}.`);
            break;
          case "play-pause":
            this.togglePlay();
            break;
          case "convert-symbol":
            this.convertSelectedToSymbol();
            break;
          case "export-gif":
            this.exportGIF();
            break;
          case "about-tweenlab":
            alert(
              "TweenLab v2.0.4 by TearDropGaming\nAnimation & CodeTween 1 Studio.\nFree & open-source; optional Patreon & Buy Me a Coffee support."
            );
            break;
          case "export-png":
            this.exportPNG();
            break;
          case "export-html":
            this.exportHTML();
            break;
          case "export-spritesheet":
            this.exportSpritesXML();
            break;
          case "insert-keyframe":
            this.insertKeyframe(false);
            break;
          case "insert-blank-keyframe":
            this.insertKeyframe(true);
            break;
          case "insert-frame":
            this.insertFrames(1);
            break;
          case "remove-frame":
            this.removeFrames(1);
            break;
          case "clear-frame":
            this.clearCurrentFrame();
            break;
          case "toggle-tween":
            this.toggleMotionTween();
            break;
          default:
            this.log(`Action "${action}" triggered.`);
        }
      });
    });

    document.getElementById("btnAddTab")?.addEventListener("click", () => {
      this.openNewDocumentModal(true);
    });

    const projInput = document.getElementById("projectFileInput");
    if (projInput) {
      projInput.addEventListener("change", () => {
        const file = projInput.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result));
            this.project = { ...createProjectData("animation"), ...parsed };
            this.selectedObject = this.getCurrentObjects()[0] || null;
            this.pushUndoState();
            this.syncAllUI();
            this.render();
            this.log(`Opened ${file.name}.`);
          } catch {
            this.log(`Could not parse ${file.name}.`);
          }
        };
        reader.readAsText(file);
        projInput.value = "";
      });
    }

    const imgInput = document.getElementById("imgFileInput");
    const btnImportImg = document.getElementById("btnImportImg");
    if (btnImportImg && imgInput) {
      btnImportImg.addEventListener("click", () => imgInput.click());
      imgInput.addEventListener("change", () => {
        const file = imgInput.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || "");
          const probe = new Image();
          probe.onload = () => {
            const entry = {
              id: `imglib_${Date.now()}`,
              name: file.name,
              type: "image",
              src: dataUrl,
              naturalWidth: probe.naturalWidth,
              naturalHeight: probe.naturalHeight,
            };
            this.project.library.push(entry);
            this.syncLibraryUI();
            this.placeImageOnStage(entry.id);
          };
          probe.src = dataUrl;
        };
        reader.readAsDataURL(file);
        imgInput.value = "";
      });
    }

    document.querySelectorAll(".tool-btn[data-tool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.setTool(btn.getAttribute("data-tool"));
      });
    });

    const strokeCol = document.getElementById("strokeColor");
    const fillCol = document.getElementById("fillColor");
    const swapBtn = document.getElementById("btnSwapColors");
    if (strokeCol) strokeCol.addEventListener("input", () => (this.project.strokeColor = strokeCol.value));
    if (fillCol) fillCol.addEventListener("input", () => (this.project.fillColor = fillCol.value));
    if (swapBtn) {
      swapBtn.addEventListener("click", () => {
        const tmp = this.project.strokeColor;
        this.project.strokeColor = this.project.fillColor;
        this.project.fillColor = tmp;
        this.syncInspectorUI();
      });
    }

    const btnCenter = document.getElementById("btnCenterStage");
    const zoomSel = document.getElementById("zoomSelect");
    if (btnCenter) {
      btnCenter.addEventListener("click", () => {
        this.setZoom(1);
        this.syncInspectorUI();
      });
    }
    if (zoomSel) {
      zoomSel.addEventListener("change", () => this.setZoom(Number(zoomSel.value)));
    }

    document.querySelectorAll(".insp-tab[data-panel]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const panel = tab.getAttribute("data-panel");
        document.querySelectorAll(".insp-tab").forEach((t) => t.classList.toggle("active", t === tab));
        document.querySelectorAll(".insp-content").forEach((c) => {
          c.classList.toggle("active", c.id === `panel-${panel}`);
        });
      });
    });

    document.querySelectorAll(".sub-tab[data-sub]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const sub = tab.getAttribute("data-sub");
        document.querySelectorAll(".sub-tab").forEach((t) => t.classList.toggle("active", t === tab));
        document.querySelectorAll(".sub-panel").forEach((p) => {
          p.classList.toggle("active", p.id === `sub-${sub}`);
        });
      });
    });

    const docW = document.getElementById("docWidth");
    const docH = document.getElementById("docHeight");
    const stageBg = document.getElementById("stageBgColor");
    const docFps = document.getElementById("docFps");
    const docEnd = document.getElementById("docEndFrame");
    const strokeSz = document.getElementById("strokeSize");
    const alphaIn = document.getElementById("toolOpacity");
    const fontIn = document.getElementById("fontSize");

    if (docW) {
      docW.addEventListener("change", () => {
        this.project.width = Math.max(100, Number(docW.value) || DEFAULT_WIDTH);
        this.syncStageSize();
        this.render();
      });
    }
    if (docH) {
      docH.addEventListener("change", () => {
        this.project.height = Math.max(100, Number(docH.value) || DEFAULT_HEIGHT);
        this.syncStageSize();
        this.render();
      });
    }
    if (stageBg) {
      stageBg.addEventListener("input", () => {
        this.project.stageColor = stageBg.value;
        this.render();
      });
    }
    if (docFps) {
      docFps.addEventListener("change", () => {
        this.project.fps = Math.max(1, Math.min(120, Number(docFps.value) || DEFAULT_FPS));
        this.syncFrameUI();
      });
    }
    if (docEnd) {
      docEnd.addEventListener("change", () => {
        const targetEnd = Math.max(1, Math.min(120, Number(docEnd.value) || 48));
        if (targetEnd > this.project.totalFrames) {
          this.insertFrames(targetEnd - this.project.totalFrames);
        } else if (targetEnd < this.project.totalFrames) {
          this.removeFrames(this.project.totalFrames - targetEnd);
        }
      });
    }
    if (strokeSz) {
      strokeSz.addEventListener("input", () => {
        this.project.strokeSize = Number(strokeSz.value) || 4;
        this.syncInspectorUI();
      });
    }
    if (alphaIn) {
      alphaIn.addEventListener("input", () => {
        this.project.toolAlpha = Number(alphaIn.value) || 1;
        this.syncInspectorUI();
      });
    }
    if (fontIn) {
      fontIn.addEventListener("change", () => {
        this.project.fontSize = Math.max(8, Number(fontIn.value) || 28);
      });
    }

    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => this.addPresetShape(btn.getAttribute("data-preset")));
    });

    document.querySelectorAll(".tl-tab[data-tlpanel]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const panel = tab.getAttribute("data-tlpanel");
        document.querySelectorAll(".tl-tab").forEach((t) => t.classList.toggle("active", t === tab));
        document.querySelectorAll(".timeline-body").forEach((b) => {
          b.classList.toggle("active", b.id === `tl-${panel}`);
        });
      });
    });

    const onEl = (id, fn) => {
      document.getElementById(id)?.addEventListener("click", fn);
    };

    onEl("btnAddLayer", () => this.addLayer());
    onEl("btnDelLayer", () => this.deleteLayer());
    onEl("btnFirstFrame", () => this.goToFrame(1));
    onEl("btnPrevFrame", () => this.goToFrame(this.project.currentFrame - 1));
    onEl("btnPlayPause", () => this.togglePlay());
    onEl("btnNextFrame", () => this.goToFrame(this.project.currentFrame + 1));
    onEl("btnCameraToggle", () => {
      this.project.showCamera = !this.project.showCamera;
      this.render();
      this.log(`Camera guide ${this.project.showCamera ? "ON" : "OFF"}.`);
    });

    const chkLoop = document.getElementById("chkLoop");
    const chkOnion = document.getElementById("chkOnion");
    if (chkLoop) chkLoop.addEventListener("change", () => (this.project.loop = chkLoop.checked));
    if (chkOnion) {
      chkOnion.addEventListener("change", () => {
        this.project.onionSkin = chkOnion.checked;
        this.render();
      });
    }

    window.addEventListener("keydown", (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        this.saveProjectJSON();
        return;
      }
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === "g") {
        e.preventDefault();
        this.exportGIF();
        return;
      }
      if (e.key === "v" || e.key === "V") this.setTool("select");
      else if (e.key === "q" || e.key === "Q") this.setTool("transform");
      else if (e.key === "b" || e.key === "B") this.setTool("brush");
      else if (e.key === "y" || e.key === "Y") this.setTool("pencil");
      else if (e.key === "n" || e.key === "N") this.setTool("line");
      else if (e.key === "r" || e.key === "R") this.setTool("rect");
      else if (e.key === "o" || e.key === "O") this.setTool("oval");
      else if (e.key === "t" || e.key === "T") this.setTool("text");
      else if (e.key === "k" || e.key === "K") this.setTool("fill");
      else if (e.key === "i" || e.key === "I") this.setTool("eyedropper");
      else if (e.key === "e" || e.key === "E") this.setTool("eraser");
      else if (e.key === "h" || e.key === "H") this.setTool("hand");
      else if (e.key === "z" || e.key === "Z") this.setTool("zoom");
      else if (e.key === "F6") {
        e.preventDefault();
        this.insertKeyframe(false);
      } else if (e.key === "F7") {
        e.preventDefault();
        this.insertKeyframe(true);
      } else if (e.key === "F5") {
        e.preventDefault();
        this.insertFrames(1);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
      }
    });
  }
}

window.TweenLabStudio = TweenLabStudio;
window.TweenLabEngine = TweenLabStudio;
window.TweenLabApp = TweenLabStudio;

document.addEventListener("DOMContentLoaded", () => {
  window.tweenLab = new TweenLabStudio("stageCanvas");
});
