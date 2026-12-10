// TweenLab v2.0.4 — Studio Engine, Drag/Free Transform, Project Type Picker & CodeTween 1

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

function createProjectData(projectType = "animation") {
  const isCodeTween = projectType === "codetween1";

  return {
    app: "TweenLab",
    version: "2.0.4",
    author: "TearDropGaming",
    projectType: isCodeTween ? "codetween1" : "animation", // "animation" | "codetween1"
    title: isCodeTween ? "CodeTween1-Untitled" : "Untitled-1",
    fps: DEFAULT_FPS,
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    stageColor: "#FFFFFF",
    zoom: 1,
    showGrid: false,
    loop: true,
    currentFrame: 1,
    totalFrames: 48,
    isPlaying: false,
    tool: "select", // "select" | "freeTransform" | "rect" | "circle" | "pen"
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
        objects: isCodeTween
          ? []
          : [
              {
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
              },
            ],
      },
    ],
    library: [],
  };
}

class TweenLabEngine {
  constructor(options = {}) {
    this.canvas =
      typeof options.canvasId === "string"
        ? document.getElementById(options.canvasId)
        : options.canvas ||
          document.getElementById("stageCanvas") ||
          document.querySelector("canvas");

    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this.project = createProjectData("animation");
    this.baseObjectsByLayer = new Map();

    this.selectedObject = null;
    this.dragMode = null; // null | "move" | "resize-tl" | "resize-tr" | "resize-bl" | "resize-br"
    this.dragOffsetX = 0;
    this.dragOffsetY = 0;
    this.dragStartBounds = null;
    this.dragStartObj = null;

    this.undoStack = [];
    this.redoStack = [];
    this.logs = [];

    this._rafId = null;
    this._lastTick = 0;
    this._frameAccumulator = 0;

    this.log("TweenLab v2.0.4 initialized.");
    this.pushUndoState();
    this.bindEvents();
    this.bindUIControls();
    this.syncStageSize();
    this.render();
  }

  log(message) {
    const entry = `[Frame ${this.project.currentFrame}] ${message}`;
    this.logs.push(entry);
    if (this.logs.length > 200) this.logs.shift();
    const outEl =
      document.getElementById("outputPanel") ||
      document.querySelector("[data-output]") ||
      document.querySelector(".output-content");
    if (outEl) {
      outEl.textContent = this.logs.join("\n");
      outEl.scrollTop = outEl.scrollHeight;
    }
  }

  // --- Pre-Creation Project Type Modal ---
  promptProjectType(onChoose) {
    const existing = document.getElementById("tweenlab-project-modal");
    if (existing) existing.remove();

    const backdrop = document.createElement("div");
    backdrop.id = "tweenlab-project-modal";
    Object.assign(backdrop.style, {
      position: "fixed",
      inset: "0",
      background: "rgba(0, 0, 0, 0.72)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: "99999",
      fontFamily: "Segoe UI, Tahoma, sans-serif",
    });

    const modal = document.createElement("div");
    Object.assign(modal.style, {
      width: "460px",
      maxWidth: "92vw",
      background: "#1b1c20",
      color: "#f2f3f5",
      border: "1px solid #3a3d45",
      borderRadius: "6px",
      padding: "20px",
      boxShadow: "0 14px 40px rgba(0,0,0,0.65)",
    });

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 style="margin:0;font-size:17px;color:#00ff00;">New TweenLab Project</h3>
        <span style="font-size:12px;color:#9aa0a6;">v2.0.4</span>
      </div>
      <p style="margin:0 0 16px;font-size:13px;color:#c7cbd1;line-height:1.45;">
        Choose a project type before creating your workspace:
      </p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;">
        <button id="pick-anim-project" type="button" style="
          text-align:left;padding:14px;border-radius:5px;cursor:pointer;
          background:#25272d;border:1px solid #454954;color:#fff;">
          <div style="font-weight:700;font-size:14px;color:#00a8ff;margin-bottom:6px;">
            TweenLab Animation
          </div>
          <div style="font-size:12px;color:#b8bec6;line-height:1.4;">
            Classic 24 FPS stage, layers, keyframes, tweens, Select &amp; Free Transform.
          </div>
        </button>
        <button id="pick-codetween-project" type="button" style="
          text-align:left;padding:14px;border-radius:5px;cursor:pointer;
          background:#25272d;border:1px solid #454954;color:#fff;">
          <div style="font-weight:700;font-size:14px;color:#00ff00;margin-bottom:6px;">
            CodeTween 1
          </div>
          <div style="font-size:12px;color:#b8bec6;line-height:1.4;">
            ActionScript 2.0–inspired script syntax made clear and easy to read.
          </div>
        </button>
      </div>
      <div style="display:flex;justify-content:flex-end;">
        <button id="cancel-new-project" type="button" style="
          padding:6px 14px;border-radius:4px;cursor:pointer;
          background:#2e3138;border:1px solid #454954;color:#ddd;font-size:12px;">
          Cancel
        </button>
      </div>
    `;

    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();

    modal.querySelector("#pick-anim-project").addEventListener("click", () => {
      close();
      if (typeof onChoose === "function") onChoose("animation");
    });

    modal.querySelector("#pick-codetween-project").addEventListener("click", () => {
      close();
      if (typeof onChoose === "function") onChoose("codetween1");
    });

    modal.querySelector("#cancel-new-project").addEventListener("click", close);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });
  }

  createNewProject(projectType = "animation") {
    this.stop();
    this.project = createProjectData(projectType);
    this.selectedObject = null;
    this.dragMode = null;
    this.baseObjectsByLayer.clear();
    this.undoStack = [];
    this.redoStack = [];
    this.pushUndoState();
    this.syncStageSize();
    this.evaluateFrame();
    this.syncScriptEditorFromProject();
    this.log(
      `Created new ${
        this.project.projectType === "codetween1" ? "CodeTween 1" : "TweenLab Animation"
      } project.`
    );
    this.render();
  }

  openNewProjectDialog() {
    this.promptProjectType((type) => this.createNewProject(type));
  }

  // --- Stage & Tool Helpers ---
  syncStageSize() {
    if (!this.canvas) return;
    this.canvas.width = this.project.width || DEFAULT_WIDTH;
    this.canvas.height = this.project.height || DEFAULT_HEIGHT;
    this.canvas.style.transform = `scale(${this.project.zoom || 1})`;
    this.canvas.style.transformOrigin = "top left";
  }

  setZoom(zoomValue) {
    const z = Number(zoomValue);
    if (!Number.isFinite(z) || z <= 0) return;
    this.project.zoom = z;
    this.syncStageSize();
    this.render();
  }

  setTool(toolName) {
    this.project.tool = toolName;
    if (this.canvas) {
      this.canvas.style.cursor = this.canMoveObjects(toolName) ? "grab" : "crosshair";
    }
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

  getActiveLayer() {
    return this.project.layers[0];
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
      return {
        x: obj.x - rx,
        y: obj.y - ry,
        width: rx * 2,
        height: ry * 2,
        rx,
        ry,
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
    const hitRadius = 7;
    for (const h of this.getCornerHandles(obj)) {
      if (Math.abs(mx - h.x) <= hitRadius && Math.abs(my - h.y) <= hitRadius) {
        return h.mode;
      }
    }
    return null;
  }

  hitTestObject(obj, mx, my) {
    const b = this.getObjectBounds(obj);
    return mx >= b.x && mx <= b.x + b.width && my >= b.y && my <= b.y + b.height;
  }

  // --- Stage Pointer Events (Select, Free Transform, Draw) ---
  bindEvents() {
    if (!this.canvas) return;

    this.canvas.addEventListener("mousedown", (e) => {
      const pos = this.getStageMousePos(e);
      const layer = this.getActiveLayer();
      if (!layer) return;

      if (this.canMoveObjects()) {
        // 1. Check corner handles first when Free Transform is active
        if (this.selectedObject) {
          const handleMode = this.hitTestHandle(this.selectedObject, pos.x, pos.y);
          if (handleMode) {
            this.dragMode = handleMode;
            this.dragStartObj = { ...this.selectedObject };
            this.dragStartBounds = this.getObjectBounds(this.selectedObject);
            this.canvas.style.cursor = "nwse-resize";
            this.render();
            return;
          }
        }

        // 2. Hit-test topmost object
        let hit = null;
        for (let i = layer.objects.length - 1; i >= 0; i--) {
          if (this.hitTestObject(layer.objects[i], pos.x, pos.y)) {
            hit = layer.objects[i];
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

      if (this.project.tool === "rect") {
        const created = {
          id: `obj_${Date.now()}`,
          name: `Rect_${layer.objects.length + 1}`,
          type: "rect",
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          width: 80,
          height: 60,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          alpha: 1,
          fill: "#00FF00",
          stroke: "#111111",
        };
        layer.objects.push(created);
        this.selectedObject = created;
        this.pushUndoState();
        this.syncInspectorUI();
        this.render();
      } else if (this.project.tool === "circle") {
        const created = {
          id: `obj_${Date.now()}`,
          name: `Circle_${layer.objects.length + 1}`,
          type: "circle",
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          radius: 35,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          alpha: 1,
          fill: "#00A8FF",
          stroke: "#111111",
        };
        layer.objects.push(created);
        this.selectedObject = created;
        this.pushUndoState();
        this.syncInspectorUI();
        this.render();
      }
    });

    window.addEventListener("mousemove", (e) => {
      if (!this.dragMode || !this.selectedObject || !this.canMoveObjects()) return;
      const pos = this.getStageMousePos(e);
      const obj = this.selectedObject;

      if (this.dragMode === "move") {
        obj.x = Math.round(pos.x - this.dragOffsetX);
        obj.y = Math.round(pos.y - this.dragOffsetY);
      } else if (this.dragMode.startsWith("resize-") && this.dragStartBounds) {
        const start = this.dragStartBounds;
        const minSize = 12;
        const newW = Math.max(minSize, Math.abs(pos.x - (this.dragMode.includes("r") ? start.x : start.x + start.width)));
        const newH = Math.max(minSize, Math.abs(pos.y - (this.dragMode.includes("b") ? start.y : start.y + start.height)));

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
      this.dragStartObj = null;
      this.dragStartBounds = null;
      if (this.canvas) {
        this.canvas.style.cursor = this.canMoveObjects() ? "grab" : "crosshair";
      }
      this.pushUndoState();
    });
  }

  // --- CodeTween 1 (ActionScript 2.0–inspired, Human-Readable Syntax) ---
  // Supported syntax examples:
  //   fps(24)
  //   stageSize(800, 500)
  //   createBox("name", x, y, w, h, "#fill")
  //   createCircle("name", x, y, r, "#fill")
  //   moveTo("name", frame=24, x=400, y=200, ease="easeInOutQuad")
  //   scaleTo("name", frame=30, sx=1.5, sy=1.5, ease="easeOutBack")
  //   rotateTo("name", frame=36, angle=45, ease="linear")
  //   fadeTo("name", frame=48, alpha=0.5, ease="linear")
  parseCodeTween1(source = this.project.codeTweenSource) {
    const lines = source
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("//") && !l.startsWith("#"));

    const spawns = [];
    const actions = [];
    let fps = this.project.fps || DEFAULT_FPS;
    let size = { width: this.project.width, height: this.project.height };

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
        });
        continue;
      }

      const tweenMatch = line.match(/^(moveTo|scaleTo|rotateTo|fadeTo)\s*\(\s*"([^"]+)"\s*,\s*(.+)\)\s*;?$/);
      if (tweenMatch) {
        const [, kind, targetName, argsStr] = tweenMatch;
        const getNum = (key) => {
          const m = argsStr.match(new RegExp(`${key}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`));
          return m ? Number(m[1]) : null;
        };
        const easeMatch = argsStr.match(/ease\s*=\s*"([^"]+)"/);
        actions.push({
          kind,
          targetName,
          frame: getNum("frame") ?? 1,
          x: getNum("x"),
          y: getNum("y"),
          sx: getNum("sx"),
          sy: getNum("sy"),
          angle: getNum("angle"),
          alpha: getNum("alpha"),
          ease: easeMatch ? easeMatch[1] : "linear",
        });
      }
    }

    return { fps, size, spawns, actions };
  }

  evaluateFrame() {
    const layer = this.getActiveLayer();
    if (!layer) return;

    if (this.project.projectType === "codetween1") {
      const parsed = this.parseCodeTween1(this.project.codeTweenSource);
      this.project.fps = parsed.fps;
      if (
        this.project.width !== parsed.size.width ||
        this.project.height !== parsed.size.height
      ) {
        this.project.width = parsed.size.width;
        this.project.height = parsed.size.height;
        this.syncStageSize();
      }

      layer.objects = parsed.spawns.map((s) => ({ ...s }));
      const frame = this.project.currentFrame;

      for (const act of parsed.actions) {
        const target = layer.objects.find((o) => o.name === act.targetName);
        if (!target || frame < act.frame) continue;

        const duration = 12;
        const progress = Math.min(1, Math.max(0, (frame - act.frame) / duration));
        const easeFn = EASE_FUNCTIONS[act.ease] || EASE_FUNCTIONS.linear;
        const t = easeFn(progress);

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
    }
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
        this.evaluateFrame();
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
    if (this.undoStack.length > 50) this.undoStack.shift();
    this.redoStack = [];
  }

  undo() {
    if (this.undoStack.length <= 1) return;
    const current = this.undoStack.pop();
    this.redoStack.push(current);
    this.project = JSON.parse(this.undoStack[this.undoStack.length - 1]);
    this.selectedObject = null;
    this.syncStageSize();
    this.syncScriptEditorFromProject();
    this.render();
  }

  redo() {
    if (!this.redoStack.length) return;
    const next = this.redoStack.pop();
    this.undoStack.push(next);
    this.project = JSON.parse(next);
    this.selectedObject = null;
    this.syncStageSize();
    this.syncScriptEditorFromProject();
    this.render();
  }

  // --- Rendering ---
  render() {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    // Stage background
    ctx.fillStyle = this.project.stageColor || "#FFFFFF";
    ctx.fillRect(0, 0, w, h);

    // Optional grid
    if (this.project.showGrid) {
      ctx.save();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.12)";
      ctx.lineWidth = 1;
      const step = 25;
      for (let gx = step; gx < w; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = step; gy < h; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Layer objects
    for (const layer of this.project.layers) {
      if (!layer.visible) continue;
      for (const obj of layer.objects) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, obj.alpha ?? 1));
        ctx.fillStyle = obj.fill || "#00A8FF";
        ctx.strokeStyle = obj.stroke || "#111111";
        ctx.lineWidth = 2;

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
          ctx.fill();
          ctx.stroke();
        } else {
          const rw = (obj.width ?? 60) * sx;
          const rh = (obj.height ?? 60) * sy;
          ctx.translate(obj.x + rw / 2, obj.y + rh / 2);
          if (rot) ctx.rotate(rot);
          ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
          ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);
        }

        ctx.restore();
      }
    }

    // Selection / Free Transform overlay
    if (this.selectedObject) {
      this.drawSelectionOverlay(ctx, this.selectedObject);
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

  // --- Optional UI Binding ---
  syncFrameUI() {
    document.querySelectorAll("[data-frame-indicator]").forEach((el) => {
      el.textContent = `Frame ${this.project.currentFrame} / ${this.project.totalFrames} • ${this.project.fps} fps`;
    });
  }

  syncInspectorUI() {
    if (!this.selectedObject) return;
    const xInput = document.getElementById("propX");
    const yInput = document.getElementById("propY");
    if (xInput) xInput.value = Math.round(this.selectedObject.x);
    if (yInput) yInput.value = Math.round(this.selectedObject.y);
  }

  syncScriptEditorFromProject() {
    const editor =
      document.getElementById("codeTweenEditor") ||
      document.getElementById("tweenScriptEditor");
    if (editor && editor.value !== this.project.codeTweenSource) {
      editor.value = this.project.codeTweenSource;
    }
  }

  bindUIControls() {
    const byText = (tag, text) =>
      Array.from(document.querySelectorAll(tag)).find(
        (el) => el.textContent.trim().toLowerCase() === text.toLowerCase()
      );

    const newBtn = document.getElementById("btnNew") || byText("button", "New");
    if (newBtn) newBtn.addEventListener("click", () => this.openNewProjectDialog());

    const undoBtn = document.getElementById("btnUndo") || byText("button", "Undo");
    if (undoBtn) undoBtn.addEventListener("click", () => this.undo());

    const redoBtn = document.getElementById("btnRedo") || byText("button", "Redo");
    if (redoBtn) redoBtn.addEventListener("click", () => this.redo());

    const ftBtn =
      document.getElementById("btnFreeTransform") || byText("button", "Free Transform");
    if (ftBtn) {
      ftBtn.addEventListener("click", () => {
        this.setTool(this.isFreeTransform() ? "select" : "freeTransform");
      });
    }

    const gridBtn = document.getElementById("btnGrid") || byText("button", "Grid");
    if (gridBtn) {
      gridBtn.addEventListener("click", () => {
        this.project.showGrid = !this.project.showGrid;
        this.render();
      });
    }

    const playBtn = document.getElementById("btnPlay") || byText("button", "Play");
    if (playBtn) playBtn.addEventListener("click", () => this.togglePlay());

    const scriptEditor =
      document.getElementById("codeTweenEditor") ||
      document.getElementById("tweenScriptEditor");
    if (scriptEditor) {
      scriptEditor.value = this.project.codeTweenSource;
      scriptEditor.addEventListener("input", () => {
        this.project.codeTweenSource = scriptEditor.value;
        this.evaluateFrame();
        this.render();
      });
    }
  }

  // --- Exports ---
  exportJSON() {
    return JSON.stringify(this.project, null, 2);
  }

  exportPNGDataURL() {
    return this.canvas ? this.canvas.toDataURL("image/png") : "";
  }

  exportSpritesXML() {
    const layer = this.getActiveLayer();
    const items = (layer?.objects || [])
      .map((obj) => {
        const b = this.getObjectBounds(obj);
        return `  <SubTexture name="${obj.name}" x="${Math.round(b.x)}" y="${Math.round(b.y)}" width="${Math.round(b.width)}" height="${Math.round(b.height)}" />`;
      })
      .join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<TextureAtlas imagePath="tweenlab_stage.png">\n${items}\n</TextureAtlas>`;
  }
}

window.TweenLabEngine = TweenLabEngine;
window.TweenLabApp = TweenLabEngine;

document.addEventListener("DOMContentLoaded", () => {
  window.tweenLab = new TweenLabEngine();
});
