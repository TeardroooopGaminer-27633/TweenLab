// TweenLab v2.0.4 — Core Stage, Timeline, Drag/Transform & TweenScript Engine

const DEFAULT_FPS = 24;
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

function createDefaultProject() {
  return {
    app: "TweenLab",
    version: "2.0.4",
    author: "TearDropGaming",
    fps: DEFAULT_FPS,
    width: 800,
    height: 450,
    zoom: 1,
    currentFrame: 1,
    totalFrames: 60,
    isPlaying: false,
    tool: "select", // "select" | "freeTransform" | "pen" | "rect" | "circle"
    script: [
      `fps 24`,
      `scene "Scene 1"`,
      ``,
      `layer "Layer 1" {`,
      `  at 1: spawn circle "ball" x=160 y=225 r=32 fill="#00FF00"`,
      `  at 24: tween "ball" x=560 y=225 ease="easeInOutQuad"`,
      `  at 36: tween "ball" scaleX=1.35 scaleY=0.75 alpha=0.85 ease="easeOutBack"`,
      `}`,
    ].join("\n"),
    layers: [
      {
        name: "Layer 1",
        visible: true,
        objects: [
          {
            id: "obj_1",
            name: "box_1",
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
            stroke: "#FFFFFF",
          },
        ],
        tweens: [],
      },
    ],
  };
}

class TweenLabApp {
  constructor(canvasId = "stageCanvas") {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this.project = createDefaultProject();

    this.selectedObject = null;
    this.isDraggingObject = false;
    this.dragOffsetX = 0;
    this.dragOffsetY = 0;

    this.undoStack = [];
    this.redoStack = [];
    this._rafId = null;
    this._lastTick = 0;
    this._frameAccumulator = 0;

    this.pushUndoState();
    this.bindEvents();
    this.render();
  }

  // --- Tool & Selection Helpers ---
  setTool(toolName) {
    this.project.tool = toolName;
    if (this.canvas) {
      this.canvas.style.cursor = this.canMoveObjects(toolName) ? "grab" : "crosshair";
    }
    this.render();
  }

  canMoveObjects(tool = this.project.tool) {
    return tool === "select" || tool === "freeTransform" || tool === "transform";
  }

  getActiveLayer() {
    return this.project.layers[0];
  }

  getStageMousePos(event) {
    if (!this.canvas) return { x: 0, y: 0 };
    const rect = this.canvas.getBoundingClientRect();
    const zoom = this.project.zoom || 1;
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: ((event.clientX - rect.left) * scaleX) / zoom,
      y: ((event.clientY - rect.top) * scaleY) / zoom,
    };
  }

  getObjectBounds(obj) {
    const sx = obj.scaleX ?? 1;
    const sy = obj.scaleY ?? 1;
    if (obj.type === "circle" && typeof obj.radius === "number") {
      const r = obj.radius;
      return {
        x: obj.x - r * sx,
        y: obj.y - r * sy,
        width: r * 2 * sx,
        height: r * 2 * sy,
      };
    }
    const w = (obj.width ?? 60) * sx;
    const h = (obj.height ?? 60) * sy;
    return { x: obj.x, y: obj.y, width: w, height: h };
  }

  hitTestObject(obj, mx, my) {
    const b = this.getObjectBounds(obj);
    return mx >= b.x && mx <= b.x + b.width && my >= b.y && my <= b.y + b.height;
  }

  // --- Drag & Move on Select / Free Transform ---
  bindEvents() {
    if (!this.canvas) return;

    this.canvas.addEventListener("mousedown", (e) => {
      const pos = this.getStageMousePos(e);
      const layer = this.getActiveLayer();
      if (!layer) return;

      if (this.canMoveObjects()) {
        let hit = null;
        for (let i = layer.objects.length - 1; i >= 0; i--) {
          if (this.hitTestObject(layer.objects[i], pos.x, pos.y)) {
            hit = layer.objects[i];
            break;
          }
        }

        this.selectedObject = hit;
        if (this.selectedObject) {
          this.isDraggingObject = true;
          this.dragOffsetX = pos.x - this.selectedObject.x;
          this.dragOffsetY = pos.y - this.selectedObject.y;
          this.canvas.style.cursor = "grabbing";
        }
        this.render();
        return;
      }

      if (this.project.tool === "rect") {
        const created = {
          id: `obj_${Date.now()}`,
          name: `rect_${layer.objects.length + 1}`,
          type: "rect",
          x: pos.x,
          y: pos.y,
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
        this.render();
      } else if (this.project.tool === "circle") {
        const created = {
          id: `obj_${Date.now()}`,
          name: `circle_${layer.objects.length + 1}`,
          type: "circle",
          x: pos.x,
          y: pos.y,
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
        this.render();
      }
    });

    this.canvas.addEventListener("mousemove", (e) => {
      if (!this.isDraggingObject || !this.selectedObject || !this.canMoveObjects()) return;
      const pos = this.getStageMousePos(e);
      this.selectedObject.x = Math.round(pos.x - this.dragOffsetX);
      this.selectedObject.y = Math.round(pos.y - this.dragOffsetY);
      this.render();
    });

    window.addEventListener("mouseup", () => {
      if (!this.isDraggingObject) return;
      this.isDraggingObject = false;
      if (this.canvas) {
        this.canvas.style.cursor = this.canMoveObjects() ? "grab" : "crosshair";
      }
      this.pushUndoState();
    });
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
    this.render();
  }

  redo() {
    if (!this.redoStack.length) return;
    const next = this.redoStack.pop();
    this.undoStack.push(next);
    this.project = JSON.parse(next);
    this.selectedObject = null;
    this.render();
  }

  // --- TweenScript Parser & Runner (v2.0.0 Foundation) ---
  runTweenScript(source = this.project.script) {
    this.project.script = source;
    const lines = source
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("//") && !l.startsWith("#"));

    let activeLayerName = "Layer 1";
    for (const line of lines) {
      if (line.startsWith("fps ")) {
        this.project.fps = Number(line.split(/\s+/)[1]) || DEFAULT_FPS;
        continue;
      }
      const layerMatch = line.match(/^layer\s+"([^"]+)"\s*\{$/);
      if (layerMatch) {
        activeLayerName = layerMatch[1];
        if (!this.project.layers.some((l) => l.name === activeLayerName)) {
          this.project.layers.push({ name: activeLayerName, visible: true, objects: [], tweens: [] });
        }
        continue;
      }
      if (line === "}") {
        activeLayerName = "Layer 1";
        continue;
      }

      const atMatch = line.match(/^at\s+(\d+)\s*:\s*(.+)$/);
      if (!atMatch) continue;
      const frame = Number(atMatch[1]);
      if (this.project.currentFrame < frame) continue;

      const body = atMatch[2].trim();
      const layer = this.project.layers.find((l) => l.name === activeLayerName) || this.getActiveLayer();

      const spawnCircle = body.match(
        /^spawn\s+circle\s+"([^"]+)"\s+x=(-?\d+(?:\.\d+)?)\s+y=(-?\d+(?:\.\d+)?)\s+r=(-?\d+(?:\.\d+)?)\s+fill="([^"]+)"/
      );
      if (spawnCircle) {
        const [, name, x, y, r, fill] = spawnCircle;
        let obj = layer.objects.find((o) => o.name === name);
        if (!obj) {
          obj = {
            id: `ts_${name}`,
            name,
            type: "circle",
            x: Number(x),
            y: Number(y),
            radius: Number(r),
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            alpha: 1,
            fill,
            stroke: "#111111",
          };
          layer.objects.push(obj);
        }
        continue;
      }

      const tweenMatch = body.match(/^tween\s+"([^"]+)"\s+(.+)$/);
      if (tweenMatch) {
        const [, targetName, propsPart] = tweenMatch;
        const target = layer.objects.find((o) => o.name === targetName);
        if (!target) continue;

        const numProp = (key) => {
          const m = propsPart.match(new RegExp(`${key}=(-?\\d+(?:\\.\\d+)?)`));
          return m ? Number(m[1]) : null;
        };
        const easeMatch = propsPart.match(/ease="([^"]+)"/);
        const easeFn = EASE_FUNCTIONS[easeMatch ? easeMatch[1] : "linear"] || EASE_FUNCTIONS.linear;
        const progress = Math.min(1, Math.max(0, (this.project.currentFrame - frame) / 12));
        const t = easeFn(progress);

        const tx = numProp("x");
        const ty = numProp("y");
        const tsx = numProp("scaleX");
        const tsy = numProp("scaleY");
        const ta = numProp("alpha");

        if (tx !== null) target.x = target.x + (tx - target.x) * t;
        if (ty !== null) target.y = target.y + (ty - target.y) * t;
        if (tsx !== null) target.scaleX = target.scaleX + (tsx - target.scaleX) * t;
        if (tsy !== null) target.scaleY = target.scaleY + (tsy - target.scaleY) * t;
        if (ta !== null) target.alpha = target.alpha + (ta - target.alpha) * t;
      }
    }

    this.render();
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
          this.project.currentFrame = 1;
        }
        this.runTweenScript();
      }
      this._rafId = requestAnimationFrame(step);
    };

    this._rafId = requestAnimationFrame(step);
  }

  stop() {
    this.project.isPlaying = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = null;
  }

  // --- Rendering ---
  render() {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const zoom = this.project.zoom || 1;

    ctx.save();
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.scale(zoom, zoom);

    // Stage background
    ctx.fillStyle = "#1E1E24";
    ctx.fillRect(0, 0, this.canvas.width / zoom, this.canvas.height / zoom);

    for (const layer of this.project.layers) {
      if (!layer.visible) continue;
      for (const obj of layer.objects) {
        ctx.save();
        ctx.globalAlpha = obj.alpha ?? 1;
        ctx.fillStyle = obj.fill || "#FFFFFF";
        ctx.strokeStyle = obj.stroke || "#000000";
        ctx.lineWidth = 2;

        if (obj.type === "circle") {
          ctx.beginPath();
          ctx.arc(
            obj.x,
            obj.y,
            obj.radius || 30,
            0,
            Math.PI * 2
          );
          ctx.scale(obj.scaleX ?? 1, obj.scaleY ?? 1);
          ctx.fill();
          ctx.stroke();
        } else {
          const w = (obj.width ?? 60) * (obj.scaleX ?? 1);
          const h = (obj.height ?? 60) * (obj.scaleY ?? 1);
          ctx.fillRect(obj.x, obj.y, w, h);
          ctx.strokeRect(obj.x, obj.y, w, h);
        }
        ctx.restore();
      }
    }

    if (this.selectedObject) {
      this.drawSelectionBox(ctx, this.selectedObject);
    }

    ctx.restore();
  }

  drawSelectionBox(ctx, obj) {
    const b = this.getObjectBounds(obj);
    ctx.save();
    ctx.strokeStyle = "#00FF00";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x - 3, b.y - 3, b.width + 6, b.height + 6);

    if (this.project.tool === "freeTransform" || this.project.tool === "transform") {
      const hs = 6;
      const handles = [
        [b.x - 3, b.y - 3],
        [b.x + b.width + 3, b.y - 3],
        [b.x - 3, b.y + b.height + 3],
        [b.x + b.width + 3, b.y + b.height + 3],
      ];
      ctx.fillStyle = "#000070";
      for (const [hx, hy] of handles) {
        ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
        ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
      }
    }
    ctx.restore();
  }

  // --- Export Helpers ---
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

window.TweenLabApp = TweenLabApp;
