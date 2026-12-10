// TweenLab v2.0.4 — Complete Studio Engine, Drag/Free Transform, Project Type Modal & CodeTween 1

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

function createEmptyProject(projectType = "animation") {
  const isCode = projectType === "codetween1";

  const initialObj = isCode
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
        fill: "#00A8FF",
        stroke: "#111111",
        lineWidth: 2,
      };

  const frames = {};
  for (let f = 1; f <= 48; f++) {
    frames[f] = {
      isKeyframe: f === 1,
      objects: initialObj && f === 1 ? [JSON.parse(JSON.stringify(initialObj))] : [],
    };
  }

  return {
    app: "TweenLab",
    version: "2.0.4",
    author: "TearDropGaming",
    projectType: isCode ? "codetween1" : "animation", // "animation" | "codetween1"
    title: isCode ? "CodeTween1-Untitled" : "Untitled-1",
    sceneName: "Scene 1",
    fps: DEFAULT_FPS,
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    stageColor: "#FFFFFF",
    zoom: 1,
    showGrid: false,
    loop: true,
    onionSkin: false,
    currentFrame: 1,
    totalFrames: 48,
    isPlaying: false,
    tool: "select", // "select" | "freeTransform" | "rect" | "circle" | "line" | "brush" | "pen" | "eraser" | "fill" | "eyedropper" | "hand" | "zoom" | "text"
    fillColor: "#00A8FF",
    strokeColor: "#111111",
    strokeWidth: 2,
    codeTweenSource: [
      `// CodeTween 1 — ActionScript 2.0 inspired, made readable`,
      `fps(24)`,
      `stageSize(800, 500)`,
      `createCircle("ball", 160, 220, 32, "#00FF00")`,
      `createBox("block", 120, 110, 90, 70, "#00A8FF")`,
      `moveTo("ball", frame=24, x=560, y=220, ease="easeInOutQuad")`,
      `scaleTo("ball", frame=36, sx=1.35, sy=0.75, ease="easeOutBack")`,
      `rotateTo("block", frame=36, angle=90, ease="easeInOutQuad")`,
      `fadeTo("ball", frame=48, alpha=0.75, ease="linear")`,
    ].join("\n"),
    layers: [
      {
        name: "Layer 1",
        visible: true,
        locked: false,
        frames,
        tweens: [],
      },
    ],
    library: [],
  };
}

class TweenLabStudio {
  constructor(options = {}) {
    this.canvas =
      typeof options.canvasId === "string"
        ? document.getElementById(options.canvasId)
        : options.canvas ||
          document.getElementById("stageCanvas") ||
          document.querySelector("canvas");

    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this.project = createEmptyProject("animation");

    this.selectedObject = null;
    this.dragMode = null; // null | "move" | "resize-tl" | "resize-tr" | "resize-bl" | "resize-br" | "draw"
    this.dragOffsetX = 0;
    this.dragOffsetY = 0;
    this.dragStartObj = null;
    this.dragStartBounds = null;
    this.activeDrawShape = null;

    this.undoStack = [];
    this.redoStack = [];
    this.logs = [];

    this._rafId = null;
    this._lastTick = 0;
    this._frameAccumulator = 0;

    this.ensureCodeTweenEditor();
    this.propagateFrameObjects(1, this.project.totalFrames);
    this.log("TweenLab v2.0.4 studio ready.");
    this.pushUndoState();
    this.bindStageEvents();
    this.bindStudioUI();
    this.syncAllUI();
    this.render();
  }

  // --- Logging & Output Panel ---
  log(msg) {
    const line = `[Frame ${this.project.currentFrame}] ${msg}`;
    this.logs.push(line);
    if (this.logs.length > 300) this.logs.shift();
    const out =
      document.getElementById("outputLog") ||
      document.getElementById("outputPanel") ||
      document.querySelector("[data-output]");
    if (out) {
      out.textContent = this.logs.join("\n");
      out.scrollTop = out.scrollHeight;
    }
  }

  // --- Project Type Modal Before Creating a Project ---
  promptProjectType(onSelect, allowCancel = true) {
    const existing = document.getElementById("tweenlab-type-modal");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "tweenlab-type-modal";
    Object.assign(overlay.style, {
      position: "fixed",
      inset: "0",
      background: "rgba(0, 0, 0, 0.75)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: "99999",
      fontFamily: "Segoe UI, Tahoma, sans-serif",
    });

    const box = document.createElement("div");
    Object.assign(box.style, {
      width: "480px",
      maxWidth: "92vw",
      background: "#1c1d22",
      color: "#f3f4f6",
      border: "1px solid #3f434e",
      borderRadius: "6px",
      padding: "20px",
      boxShadow: "0 16px 42px rgba(0,0,0,0.65)",
    });

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h3 style="margin:0;font-size:17px;color:#00ff00;">Choose Project Type</h3>
        <span style="font-size:12px;color:#9ca3af;">TweenLab v2.0.4</span>
      </div>
      <p style="margin:0 0 16px;font-size:13px;color:#cbd5e1;line-height:1.45;">
        Select how you want to build this project before creating it:
      </p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;">
        <button id="btnChooseAnimation" type="button" style="
          text-align:left;padding:14px;border-radius:5px;cursor:pointer;
          background:#262830;border:1px solid #484d59;color:#fff;">
          <div style="font-weight:700;font-size:14px;color:#00a8ff;margin-bottom:6px;">
            TweenLab Animation
          </div>
          <div style="font-size:12px;color:#cbd5e1;line-height:1.4;">
            24 FPS timeline, keyframes, tweens, layers, Select &amp; Free Transform on stage.
          </div>
        </button>
        <button id="btnChooseCodeTween1" type="button" style="
          text-align:left;padding:14px;border-radius:5px;cursor:pointer;
          background:#262830;border:1px solid #484d59;color:#fff;">
          <div style="font-weight:700;font-size:14px;color:#00ff00;margin-bottom:6px;">
            CodeTween 1
          </div>
          <div style="font-size:12px;color:#cbd5e1;line-height:1.4;">
            ActionScript 2.0–inspired, human-readable commands for spawns, moves, scales &amp; fades.
          </div>
        </button>
      </div>
      <div style="display:flex;justify-content:flex-end;">
        ${
          allowCancel
            ? `<button id="btnCancelProjectType" type="button" style="
                padding:6px 14px;border-radius:4px;cursor:pointer;
                background:#2f323b;border:1px solid #484d59;color:#e5e7eb;font-size:12px;">
                Cancel
              </button>`
            : ""
        }
      </div>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();

    box.querySelector("#btnChooseAnimation").addEventListener("click", () => {
      close();
      if (typeof onSelect === "function") onSelect("animation");
    });

    box.querySelector("#btnChooseCodeTween1").addEventListener("click", () => {
      close();
      if (typeof onSelect === "function") onSelect("codetween1");
    });

    const cancelBtn = box.querySelector("#btnCancelProjectType");
    if (cancelBtn) cancelBtn.addEventListener("click", close);

    if (allowCancel) {
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) close();
      });
    }
  }

  createNewProject(projectType = "animation") {
    this.stop();
    this.project = createEmptyProject(projectType);
    this.selectedObject = null;
    this.dragMode = null;
    this.undoStack = [];
    this.redoStack = [];
    if (this.project.projectType === "animation") {
      this.propagateFrameObjects(1, this.project.totalFrames);
    } else {
      this.evaluateCodeTween1();
    }
    this.pushUndoState();
    this.syncAllUI();
    this.render();
    this.log(
      `Created ${
        this.project.projectType === "codetween1" ? "CodeTween 1" : "TweenLab Animation"
      } project.`
    );
  }

  openNewProjectWizard(allowCancel = true) {
    this.promptProjectType((type) => this.createNewProject(type), allowCancel);
  }

  // --- Layer, Frame & Object Helpers ---
  getActiveLayer() {
    return this.project.layers[0];
  }

  getFrameData(frameNum = this.project.currentFrame, layer = this.getActiveLayer()) {
    if (!layer) return null;
    if (!layer.frames[frameNum]) {
      layer.frames[frameNum] = { isKeyframe: frameNum === 1, objects: [] };
    }
    return layer.frames[frameNum];
  }

  getCurrentObjects() {
    const fd = this.getFrameData();
    return fd ? fd.objects : [];
  }

  propagateFrameObjects(fromFrame, toFrame, layer = this.getActiveLayer()) {
    if (!layer) return;
    const sourceObj = layer.frames[fromFrame]?.objects?.[0];
    if (!sourceObj) return;
    for (let f = fromFrame + 1; f <= toFrame; f++) {
      const fd = this.getFrameData(f, layer);
      if (!fd.isKeyframe && fd.objects.length === 0) {
        fd.objects.push(JSON.parse(JSON.stringify(sourceObj)));
      }
    }
  }

  insertKeyframe(blank = false) {
    const layer = this.getActiveLayer();
    if (!layer) return;
    const f = this.project.currentFrame;
    const prevObjs = !blank ? this.getCurrentObjects().map((o) => JSON.parse(JSON.stringify(o))) : [];
    layer.frames[f] = { isKeyframe: true, objects: prevObjs };
    this.selectedObject = layer.frames[f].objects[0] || null;
    this.pushUndoState();
    this.syncAllUI();
    this.render();
    this.log(blank ? `Inserted blank keyframe at ${f}.` : `Inserted keyframe at ${f}.`);
  }

  addFrames(count = 1) {
    const layer = this.getActiveLayer();
    if (!layer) return;
    this.project.totalFrames += count;
    for (let f = 1; f <= this.project.totalFrames; f++) {
      if (!layer.frames[f]) layer.frames[f] = { isKeyframe: false, objects: [] };
    }
    this.pushUndoState();
    this.syncAllUI();
    this.render();
  }

  removeFrame() {
    if (this.project.totalFrames <= 1) return;
    const layer = this.getActiveLayer();
    const last = this.project.totalFrames;
    if (layer && layer.frames[last]) delete layer.frames[last];
    this.project.totalFrames -= 1;
    if (this.project.currentFrame > this.project.totalFrames) {
      this.project.currentFrame = this.project.totalFrames;
    }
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
    this.render();
  }

  addTweenBetweenKeyframes() {
    const layer = this.getActiveLayer();
    if (!layer) return;
    const startF = this.project.currentFrame;
    const endF = Math.min(this.project.totalFrames, startF + 12);
    const startObjs = this.getFrameData(startF, layer)?.objects || [];
    if (!startObjs.length) {
      this.log("Place an object on the current frame before adding a tween.");
      return;
    }

    const endFd = this.getFrameData(endF, layer);
    endFd.isKeyframe = true;
    if (!endFd.objects.length) {
      endFd.objects = startObjs.map((o) => ({ ...JSON.parse(JSON.stringify(o)), x: o.x + 120 }));
    }

    for (let f = startF + 1; f < endF; f++) {
      const t = (f - startF) / (endF - startF);
      const midFd = this.getFrameData(f, layer);
      midFd.objects = startObjs.map((a, idx) => {
        const b = endFd.objects[idx] || a;
        return {
          ...JSON.parse(JSON.stringify(a)),
          x: Math.round(a.x + (b.x - a.x) * t),
          y: Math.round(a.y + (b.y - a.y) * t),
          scaleX: Number(((a.scaleX ?? 1) + ((b.scaleX ?? 1) - (a.scaleX ?? 1)) * t).toFixed(3)),
          scaleY: Number(((a.scaleY ?? 1) + ((b.scaleY ?? 1) - (a.scaleY ?? 1)) * t).toFixed(3)),
          rotation: Number(((a.rotation ?? 0) + ((b.rotation ?? 0) - (a.rotation ?? 0)) * t).toFixed(2)),
          alpha: Number(((a.alpha ?? 1) + ((b.alpha ?? 1) - (a.alpha ?? 1)) * t).toFixed(3)),
        };
      });
    }

    layer.tweens.push({ startFrame: startF, endFrame: endF, ease: "linear" });
    this.pushUndoState();
    this.render();
    this.log(`Added motion tween from frame ${startF} to ${endF}.`);
  }

  // --- Tool & Coordinate Helpers ---
  setTool(toolName) {
    this.project.tool = toolName;
    if (this.canvas) {
      this.canvas.style.cursor = this.canMoveObjects(toolName) ? "grab" : "crosshair";
    }
    this.syncInspectorUI();
    this.render();
  }

  canMoveObjects(tool = this.project.tool) {
    return (
      tool === "select" ||
      tool === "arrow" ||
      tool === "freeTransform" ||
      tool === "free-transform" ||
      tool === "transform"
    );
  }

  isFreeTransform(tool = this.project.tool) {
    return tool === "freeTransform" || tool === "free-transform" || tool === "transform";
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
    this.canvas.style.transform = `scale(${this.project.zoom || 1})`;
    this.canvas.style.transformOrigin = "top left";
  }

  getStageMousePos(event) {
    if (!this.canvas) return { x: 0, y: 0 };
    const rect = this.canvas.getBoundingClientRect();
    const zoom = this.project.zoom || 1;
    const scaleX = this.canvas.width / (rect.width || this.canvas.width);
    const scaleY = this.canvas.height / (rect.height || this.canvas.height);
    return {
      x: ((event.clientX - rect.left) * scaleX) / zoom,
      y: ((event.clientY - rect.top) * scaleY) / zoom,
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
      const minX = Math.min(x1, x2);
      const minY = Math.min(y1, y2);
      return {
        x: minX,
        y: minY,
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

  // --- Stage Mouse & Dragging Events ---
  bindStageEvents() {
    if (!this.canvas) return;

    this.canvas.addEventListener("mousedown", (e) => {
      const pos = this.getStageMousePos(e);
      const layer = this.getActiveLayer();
      if (!layer || layer.locked) return;

      const objects = this.getCurrentObjects();
      const tool = this.project.tool;

      if (this.canMoveObjects(tool)) {
        if (this.selectedObject) {
          const handle = this.hitTestHandle(this.selectedObject, pos.x, pos.y);
          if (handle) {
            this.dragMode = handle;
            this.dragStartObj = JSON.parse(JSON.stringify(this.selectedObject));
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
          alpha: 1,
          fill: this.project.fillColor || "#00FF00",
          stroke: this.project.strokeColor || "#111111",
          lineWidth: this.project.strokeWidth || 2,
        };
        objects.push(created);
        this.selectedObject = created;
        this.pushUndoState();
        this.syncInspectorUI();
        this.render();
      } else if (tool === "circle" || tool === "oval") {
        const created = {
          id: `obj_${Date.now()}`,
          name: `Circle_${objects.length + 1}`,
          type: "circle",
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          radius: 35,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          alpha: 1,
          fill: this.project.fillColor || "#00A8FF",
          stroke: this.project.strokeColor || "#111111",
          lineWidth: this.project.strokeWidth || 2,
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
          alpha: 1,
          stroke: this.project.strokeColor || "#111111",
          lineWidth: this.project.strokeWidth || 2,
        };
        objects.push(created);
        this.selectedObject = created;
        this.pushUndoState();
        this.syncInspectorUI();
        this.render();
      } else if (tool === "brush" || tool === "pen") {
        const created = {
          id: `obj_${Date.now()}`,
          name: `Stroke_${objects.length + 1}`,
          type: "path",
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          width: 20,
          height: 20,
          points: [{ x: Math.round(pos.x), y: Math.round(pos.y) }],
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          alpha: 1,
          stroke: this.project.strokeColor || "#111111",
          lineWidth: tool === "brush" ? 8 : this.project.strokeWidth || 2,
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
            this.render();
            break;
          }
        }
      } else if (tool === "fill") {
        for (let i = objects.length - 1; i >= 0; i--) {
          if (this.hitTestObject(objects[i], pos.x, pos.y)) {
            objects[i].fill = this.project.fillColor || "#00A8FF";
            this.pushUndoState();
            this.render();
            break;
          }
        }
      } else if (tool === "eyedropper") {
        for (let i = objects.length - 1; i >= 0; i--) {
          if (this.hitTestObject(objects[i], pos.x, pos.y)) {
            if (objects[i].fill) this.project.fillColor = objects[i].fill;
            if (objects[i].stroke) this.project.strokeColor = objects[i].stroke;
            this.setTool("select");
            this.log(`Picked color ${this.project.fillColor}.`);
            break;
          }
        }
      } else if (tool === "text") {
        const content = window.prompt("Enter text:", "Text");
        if (content) {
          const created = {
            id: `obj_${Date.now()}`,
            name: `Text_${objects.length + 1}`,
            type: "text",
            text: content,
            x: Math.round(pos.x),
            y: Math.round(pos.y),
            width: Math.max(40, content.length * 9),
            height: 24,
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            alpha: 1,
            fill: this.project.strokeColor || "#111111",
            stroke: this.project.strokeColor || "#111111",
          };
          objects.push(created);
          this.selectedObject = created;
          this.pushUndoState();
          this.render();
        }
      } else if (tool === "zoom") {
        this.setZoom((this.project.zoom || 1) >= 2 ? 1 : (this.project.zoom || 1) + 0.25);
      }
    });

    window.addEventListener("mousemove", (e) => {
      if (!this.dragMode) return;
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
        const dx = Math.round(pos.x - this.dragOffsetX) - obj.x;
        const dy = Math.round(pos.y - this.dragOffsetY) - obj.y;
        obj.x += dx;
        obj.y += dy;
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
      this.dragMode = null;
      this.activeDrawShape = null;
      this.dragStartObj = null;
      this.dragStartBounds = null;
      if (this.canvas) {
        this.canvas.style.cursor = this.canMoveObjects() ? "grab" : "crosshair";
      }
      this.pushUndoState();
    });
  }

  // --- CodeTween 1 Engine (ActionScript 2.0–inspired, Easy to Understand) ---
  parseCodeTween1(source = this.project.codeTweenSource) {
    const lines = source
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
          fill: fill || "#00A8FF",
          stroke: "#111111",
          lineWidth: 2,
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
          fill: fill || "#00FF00",
          stroke: "#111111",
          lineWidth: 2,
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

  // --- Playback ---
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

    ctx.fillStyle = this.project.stageColor || "#FFFFFF";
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

    for (const layer of this.project.layers) {
      if (!layer.visible) continue;
      const objs = layer.frames[this.project.currentFrame]?.objects || [];
      for (const obj of objs) {
        this.drawObject(ctx, obj);
      }
    }

    if (this.selectedObject) {
      this.drawSelectionOverlay(ctx, this.selectedObject);
    }

    ctx.restore();
  }

  drawObject(ctx, obj) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, obj.alpha ?? 1));
    ctx.fillStyle = obj.fill || "#00A8FF";
    ctx.strokeStyle = obj.stroke || "#111111";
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
      ctx.font = `${Math.round(18 * sy)}px Segoe UI, sans-serif`;
      ctx.textBaseline = "top";
      ctx.fillStyle = obj.fill || "#111111";
      ctx.fillText(obj.text || "Text", obj.x, obj.y);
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
    ctx.strokeStyle = "#00A8FF";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x - 2, b.y - 2, b.width + 4, b.height + 4);

    if (this.isFreeTransform()) {
      const hs = 6;
      for (const h of this.getCornerHandles(obj)) {
        ctx.fillStyle = "#00FF00";
        ctx.strokeStyle = "#000070";
        ctx.lineWidth = 1.5;
        ctx.fillRect(h.x - hs / 2, h.y - hs / 2, hs, hs);
        ctx.strokeRect(h.x - hs / 2, h.y - hs / 2, hs, hs);
      }
    }
    ctx.restore();
  }

  // --- Save / Open / Exports ---
  downloadFile(filename, content, mime = "application/json") {
    const blob = new Blob([content], { type: mime });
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

  openProjectFile() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          this.project = { ...createEmptyProject("animation"), ...parsed };
          this.selectedObject = this.getCurrentObjects()[0] || null;
          this.pushUndoState();
          this.syncAllUI();
          this.render();
          this.log(`Opened ${file.name}.`);
        } catch {
          this.log("Failed to open JSON file.");
        }
      };
      reader.readAsText(file);
    });
    input.click();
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
    this.log("Exported PNG frame.");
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
function draw() {
  ctx.clearRect(0, 0, data.width, data.height);
  ctx.fillStyle = data.stageColor;
  ctx.fillRect(0, 0, data.width, data.height);
  const objs = data.layers[0]?.frames?.[f]?.objects || [];
  for (const o of objs) {
    ctx.save(); ctx.globalAlpha = o.alpha ?? 1;
    ctx.fillStyle = o.fill || "#00A8FF"; ctx.strokeStyle = o.stroke || "#111"; ctx.lineWidth = o.lineWidth ?? 2;
    if (o.type === "circle") {
      ctx.beginPath(); ctx.ellipse(o.x, o.y, (o.radius||30)*(o.scaleX??1), (o.radius||30)*(o.scaleY??1), 0, 0, Math.PI*2);
      ctx.fill(); ctx.stroke();
    } else {
      const w = (o.width||60)*(o.scaleX??1), h = (o.height||60)*(o.scaleY??1);
      ctx.fillRect(o.x, o.y, w, h); ctx.strokeRect(o.x, o.y, w, h);
    }
    ctx.restore();
  }
  f = f >= data.totalFrames ? 1 : f + 1;
}
setInterval(draw, 1000 / (data.fps || 24));
</script></body></html>`;
    this.downloadFile(`${this.project.title || "tweenlab_export"}.html`, html, "text/html");
    this.log("Exported standalone HTML.");
  }

  exportSpritesXML() {
    const objs = this.getCurrentObjects();
    const subs = objs
      .map((o) => {
        const b = this.getObjectBounds(o);
        return `  <SubTexture name="${o.name}" x="${Math.round(b.x)}" y="${Math.round(b.y)}" width="${Math.round(b.width)}" height="${Math.round(b.height)}" />`;
      })
      .join("\n");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<TextureAtlas imagePath="stage.png">\n${subs}\n</TextureAtlas>`;
    this.downloadFile("spritesheet.xml", xml, "application/xml");
    this.log("Exported Sprites + XML.");
  }

  // --- UI Sync & Binding ---
  ensureCodeTweenEditor() {
    if (document.getElementById("codeTweenEditor")) return;
    const outputContainer =
      document.getElementById("outputTabContent") ||
      document.getElementById("outputPanel") ||
      document.querySelector(".output-panel");
    if (!outputContainer) return;

    const wrap = document.createElement("div");
    wrap.id = "codeTweenDock";
    Object.assign(wrap.style, {
      marginTop: "8px",
      padding: "8px",
      background: "#16171b",
      borderTop: "1px solid #333740",
    });

    wrap.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span style="font-size:12px;font-weight:600;color:#00ff00;">CodeTween 1 Script (AS2-Style)</span>
        <button id="btnRunCodeTween" type="button" style="padding:3px 10px;cursor:pointer;">Run Script</button>
      </div>
      <textarea id="codeTweenEditor" rows="6" style="
        width:100%;box-sizing:border-box;background:#0e0f12;color:#e5e7eb;
        border:1px solid #333740;font-family:Consolas,monospace;font-size:12px;padding:6px;"></textarea>
    `;
    outputContainer.appendChild(wrap);
  }

  syncFrameUI() {
    const text = `Frame ${this.project.currentFrame} / ${this.project.totalFrames} • ${this.project.fps} fps`;
    document.querySelectorAll("[data-frame-indicator]").forEach((el) => {
      el.textContent = text;
    });
    const footer = Array.from(document.querySelectorAll("div, span, p")).find(
      (el) => /Frame\s+\d+\s*\/\s*\d+/i.test(el.textContent || "") && el.children.length === 0
    );
    if (footer) footer.textContent = text;
  }

  syncInspectorUI() {
    const wInput = document.getElementById("docWidth") || document.querySelector('input[name="width"]');
    const hInput = document.getElementById("docHeight") || document.querySelector('input[name="height"]');
    const fpsInput = document.getElementById("docFps") || document.querySelector('input[name="fps"]');
    if (wInput && document.activeElement !== wInput) wInput.value = this.project.width;
    if (hInput && document.activeElement !== hInput) hInput.value = this.project.height;
    if (fpsInput && document.activeElement !== fpsInput) fpsInput.value = this.project.fps;

    const ed = document.getElementById("codeTweenEditor");
    if (ed && document.activeElement !== ed && ed.value !== this.project.codeTweenSource) {
      ed.value = this.project.codeTweenSource;
    }
  }

  syncAllUI() {
    this.syncStageSize();
    this.syncFrameUI();
    this.syncInspectorUI();
  }

  bindStudioUI() {
    const byLabel = (label) =>
      Array.from(document.querySelectorAll("button")).find(
        (b) => (b.textContent || "").trim().toLowerCase() === label.toLowerCase()
      );

    const onClick = (el, fn) => {
      if (el) el.addEventListener("click", fn);
    };

    onClick(document.getElementById("btnNew") || byLabel("New"), () =>
      this.openNewProjectWizard(true)
    );
    onClick(document.getElementById("btnOpen") || byLabel("Open"), () => this.openProjectFile());
    onClick(document.getElementById("btnSave") || byLabel("Save"), () => this.saveProjectJSON());
    onClick(document.getElementById("btnUndo") || byLabel("Undo"), () => this.undo());
    onClick(document.getElementById("btnRedo") || byLabel("Redo"), () => this.redo());
    onClick(document.getElementById("btnFreeTransform") || byLabel("Free Transform"), () =>
      this.setTool(this.isFreeTransform() ? "select" : "freeTransform")
    );
    onClick(document.getElementById("btnGrid") || byLabel("Grid"), () => {
      this.project.showGrid = !this.project.showGrid;
      this.render();
    });
    onClick(document.getElementById("btnPlay") || byLabel("Play"), () => this.togglePlay());
    onClick(document.getElementById("btnAbout") || byLabel("About"), () =>
      alert(
        "TweenLab v2.0.4 by TearDropGaming\nFree, open-source animation & CodeTween 1 studio.\nSupported by optional Patreon & Buy Me a Coffee donations."
      )
    );

    // Timeline buttons
    onClick(byLabel("Keyframe"), () => this.insertKeyframe(false));
    onClick(byLabel("Blank Key"), () => this.insertKeyframe(true));
    onClick(byLabel("+ Frame"), () => this.addFrames(1));
    onClick(byLabel("- Frame"), () => this.removeFrame());
    onClick(byLabel("Clear"), () => this.clearCurrentFrame());
    onClick(byLabel("Tween"), () => this.addTweenBetweenKeyframes());

    // Publish buttons
    onClick(byLabel("PNG"), () => this.exportPNG());
    onClick(byLabel("JSON"), () => this.saveProjectJSON());
    onClick(byLabel("HTML"), () => this.exportHTML());
    onClick(byLabel("Sprites + XML"), () => this.exportSpritesXML());

    // Tool rail buttons
    const toolMap = [
      { keys: ["select", "arrow", "pointer"], tool: "select" },
      { keys: ["free transform", "freetransform", "transform"], tool: "freeTransform" },
      { keys: ["rect", "rectangle", "square", "box"], tool: "rect" },
      { keys: ["circle", "oval", "ellipse"], tool: "circle" },
      { keys: ["line"], tool: "line" },
      { keys: ["brush"], tool: "brush" },
      { keys: ["pen", "pencil"], tool: "pen" },
      { keys: ["eraser", "erase"], tool: "eraser" },
      { keys: ["fill", "bucket"], tool: "fill" },
      { keys: ["eyedropper", "picker", "dropper"], tool: "eyedropper" },
      { keys: ["hand", "pan"], tool: "hand" },
      { keys: ["zoom", "magnifier"], tool: "zoom" },
      { keys: ["text", "type"], tool: "text" },
    ];

    document.querySelectorAll("button, [role='button'], .tool-btn, [data-tool]").forEach((el) => {
      if (el.closest("#tweenlab-type-modal")) return;
      const explicitTool = el.getAttribute("data-tool");
      if (explicitTool) {
        el.addEventListener("click", () => this.setTool(explicitTool));
        return;
      }
      const label = (
        el.getAttribute("title") ||
        el.getAttribute("aria-label") ||
        el.textContent ||
        ""
      )
        .trim()
        .toLowerCase();
      if (!label) return;
      const match = toolMap.find((entry) => entry.keys.some((k) => label.includes(k)));
      if (match) {
        el.addEventListener("click", () => this.setTool(match.tool));
      }
    });

    // Zoom dropdown
    document.querySelectorAll("select").forEach((sel) => {
      const hasZoomOption = Array.from(sel.options).some((o) => o.textContent.includes("%"));
      if (hasZoomOption) {
        sel.addEventListener("change", () => {
          const pct = parseFloat(sel.value || sel.options[sel.selectedIndex]?.textContent || "100");
          if (Number.isFinite(pct) && pct > 0) this.setZoom(pct / 100);
        });
      }
    });

    // CodeTween 1 editor
    const editor = document.getElementById("codeTweenEditor");
    if (editor) {
      editor.value = this.project.codeTweenSource;
      editor.addEventListener("input", () => {
        this.project.codeTweenSource = editor.value;
        if (this.project.projectType === "codetween1") {
          this.evaluateCodeTween1();
          this.render();
        }
      });
    }

    const runCodeBtn = document.getElementById("btnRunCodeTween");
    if (runCodeBtn) {
      runCodeBtn.addEventListener("click", () => {
        if (this.project.projectType !== "codetween1") {
          this.project.projectType = "codetween1";
        }
        this.evaluateCodeTween1();
        this.syncAllUI();
        this.render();
        this.log("Executed CodeTween 1 script.");
      });
    }
  }
}

window.TweenLabStudio = TweenLabStudio;
window.TweenLabEngine = TweenLabStudio;
window.TweenLabApp = TweenLabStudio;

document.addEventListener("DOMContentLoaded", () => {
  window.tweenLab = new TweenLabStudio();
});
