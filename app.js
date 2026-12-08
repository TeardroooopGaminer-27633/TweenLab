/**
 * TweenLab v0.1.0 — Web Animation Studio Engine
 */

class TweenLabApp {
  constructor() {
    this.version = "0.1.0";
    this.canvas = document.getElementById("stageCanvas");
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;

    this.documents = [];
    this.activeDocIndex = 0;

    this.tool = "select";
    this.strokeColor = "#000000";
    this.fillColor = "#00ff00";
    this.strokeSize = 4;
    this.opacity = 1;
    this.fontSize = 28;
    this.zoom = 1;

    this.isPlaying = false;
    this.loop = true;
    this.onionSkin = false;
    this.showGrid = false;
    this.showCamera = false;
    this.playTimer = null;

    this.isDrawing = false;
    this.dragMode = null; // "draw" | "resize" | "rotate"
    this.resizeHandle = null;
    this.transformStart = null;
    this.startPt = { x: 0, y: 0 };
    this.currentStroke = null;
    this.selectedObjId = null;

    this.MAX_TIMELINE_FRAMES = 120;
    this._eventsBound = false;
    this._actionLock = false;

    this.init();
  }

  init() {
    if (!this.canvas || !this.ctx) return;
    this.createDocument("Untitled-1");
    this.bindUIEvents();
    this.bindCanvasEvents();
    this.bindKeyboardShortcuts();
    this.refreshAll();
    this.log(
      `TweenLab Engine v${this.version} initialized. Shortcuts: V (Select/Transform), B (Brush), R (Rect), O (Oval), Ctrl+K (Keyframe), Ctrl+T+W (Tween), Ctrl+Shift+S (Symbol), Ctrl+W+H (About), Enter (Play).`
    );
  }

  /* =========================================================
     DOCUMENT & LAYER DATA MODEL
  ========================================================= */
  createDocument(title = `Untitled-${this.documents.length + 1}`) {
    const doc = {
      format: "tweenlab.project",
      version: this.version,
      id: "doc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      title,
      width: 800,
      height: 500,
      bgColor: "#ffffff",
      fps: 24,
      endFrame: 48,
      currentFrame: 1,
      activeLayerIndex: 0,
      library: [],
      undoStack: [],
      redoStack: [],
      layers: [this.createLayerObject("Layer 1")]
    };
    this.documents.push(doc);
    this.activeDocIndex = this.documents.length - 1;
    this.selectedObjId = null;
    this.syncStageDimensions();
    this.refreshAll();
  }

  createLayerObject(name) {
    return {
      id: "layer_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      name,
      visible: true,
      locked: false,
      keyframes: {
        1: { objects: [], tween: false }
      }
    };
  }

  get doc() {
    return this.documents[this.activeDocIndex];
  }

  get activeLayer() {
    return this.doc.layers[this.doc.activeLayerIndex];
  }

  /* =========================================================
     HISTORY (UNDO / REDO)
  ========================================================= */
  pushUndo() {
    const snapshot = JSON.stringify({
      layers: this.doc.layers,
      endFrame: this.doc.endFrame,
      bgColor: this.doc.bgColor
    });
    this.doc.undoStack.push(snapshot);
    if (this.doc.undoStack.length > 40) this.doc.undoStack.shift();
    this.doc.redoStack = [];
  }

  undo() {
    if (!this.doc.undoStack.length) return;
    const current = JSON.stringify({
      layers: this.doc.layers,
      endFrame: this.doc.endFrame,
      bgColor: this.doc.bgColor
    });
    this.doc.redoStack.push(current);
    const prev = JSON.parse(this.doc.undoStack.pop());
    this.doc.layers = prev.layers;
    this.doc.endFrame = prev.endFrame;
    this.doc.bgColor = prev.bgColor;
    this.selectedObjId = null;
    this.refreshAll();
    this.setStatus("Undo");
  }

  redo() {
    if (!this.doc.redoStack.length) return;
    const current = JSON.stringify({
      layers: this.doc.layers,
      endFrame: this.doc.endFrame,
      bgColor: this.doc.bgColor
    });
    this.doc.undoStack.push(current);
    const next = JSON.parse(this.doc.redoStack.pop());
    this.doc.layers = next.layers;
    this.doc.endFrame = next.endFrame;
    this.doc.bgColor = next.bgColor;
    this.selectedObjId = null;
    this.refreshAll();
    this.setStatus("Redo");
  }

  /* =========================================================
     TIMELINE & TWEEN RESOLUTION
  ========================================================= */
  getKeyframeAtOrBefore(layer, frame) {
    const keys = Object.keys(layer.keyframes).map(Number).sort((a, b) => a - b);
    let found = null;
    for (const k of keys) {
      if (k <= frame) found = k;
      else break;
    }
    return found;
  }

  getNextKeyframeAfter(layer, frame) {
    const keys = Object.keys(layer.keyframes).map(Number).sort((a, b) => a - b);
    for (const k of keys) {
      if (k > frame) return k;
    }
    return null;
  }

  ensureEditableKeyframe(layer, frame) {
    if (!layer.keyframes[frame]) {
      const prevKey = this.getKeyframeAtOrBefore(layer, frame);
      const cloned = prevKey
        ? JSON.parse(JSON.stringify(layer.keyframes[prevKey].objects))
        : [];
      layer.keyframes[frame] = { objects: cloned, tween: false };
    }
    return layer.keyframes[frame];
  }

  getResolvedObjectsForLayer(layer, frame) {
    const startKey = this.getKeyframeAtOrBefore(layer, frame);
    if (!startKey) return [];
    const startData = layer.keyframes[startKey];
    if (startKey === frame || !startData.tween) {
      return startData.objects;
    }

    const nextKey = this.getNextKeyframeAfter(layer, startKey);
    if (!nextKey) return startData.objects;

    const endData = layer.keyframes[nextKey];
    const t = (frame - startKey) / (nextKey - startKey);

    return startData.objects.map((obj, idx) => {
      const target = endData.objects.find(o => o.id === obj.id) || endData.objects[idx];
      if (!target) return obj;
      const lerped = JSON.parse(JSON.stringify(obj));
      lerped.x = obj.x + (target.x - obj.x) * t;
      lerped.y = obj.y + (target.y - obj.y) * t;
      if (typeof obj.w === "number" && typeof target.w === "number") {
        lerped.w = obj.w + (target.w - obj.w) * t;
        lerped.h = obj.h + (target.h - obj.h) * t;
      }
      if (typeof obj.rotation === "number" && typeof target.rotation === "number") {
        lerped.rotation = obj.rotation + (target.rotation - obj.rotation) * t;
      }
      if (typeof obj.opacity === "number" && typeof target.opacity === "number") {
        lerped.opacity = obj.opacity + (target.opacity - obj.opacity) * t;
      }
      return lerped;
    });
  }

  insertKeyframe(blank = false) {
    const layer = this.activeLayer;
    if (layer.locked) return this.setStatus("Layer is locked!");
    this.pushUndo();
    const f = this.doc.currentFrame;
    if (blank) {
      layer.keyframes[f] = { objects: [], tween: false };
    } else {
      const prevKey = this.getKeyframeAtOrBefore(layer, f);
      const cloned = prevKey ? JSON.parse(JSON.stringify(layer.keyframes[prevKey].objects)) : [];
      layer.keyframes[f] = { objects: cloned, tween: false };
    }
    if (f > this.doc.endFrame) this.doc.endFrame = f;
    this.refreshAll();
    this.setStatus(blank ? `Inserted Blank Keyframe at ${f}` : `Inserted Keyframe at ${f}`);
  }

  insertFrame() {
    this.pushUndo();
    this.doc.endFrame += 1;
    this.refreshAll();
    this.setStatus(`Extended timeline to ${this.doc.endFrame} frames`);
  }

  removeFrame() {
    this.pushUndo();
    const f = this.doc.currentFrame;
    if (f > 1 && this.activeLayer.keyframes[f]) {
      delete this.activeLayer.keyframes[f];
    } else if (this.doc.endFrame > 1) {
      this.doc.endFrame -= 1;
      if (this.doc.currentFrame > this.doc.endFrame) {
        this.doc.currentFrame = this.doc.endFrame;
      }
    }
    this.refreshAll();
  }

  clearCurrentFrame() {
    if (this.activeLayer.locked) return;
    this.pushUndo();
    const kf = this.ensureEditableKeyframe(this.activeLayer, this.doc.currentFrame);
    kf.objects = [];
    this.selectedObjId = null;
    this.refreshAll();
    this.setStatus(`Cleared frame ${this.doc.currentFrame}`);
  }

  toggleMotionTween() {
    const layer = this.activeLayer;
    const startKey = this.getKeyframeAtOrBefore(layer, this.doc.currentFrame);
    if (!startKey) return;
    this.pushUndo();
    layer.keyframes[startKey].tween = !layer.keyframes[startKey].tween;
    this.refreshAll();
    this.setStatus(layer.keyframes[startKey].tween ? "Motion Tween Enabled" : "Motion Tween Removed");
  }

  /* =========================================================
     PLAYBACK ENGINE
  ========================================================= */
  togglePlay() {
    this.isPlaying = !this.isPlaying;
    const btn = document.getElementById("btnPlayPause");
    if (btn) {
      btn.textContent = this.isPlaying ? "⏸" : "▶";
      btn.classList.toggle("playing", this.isPlaying);
    }

    if (this.isPlaying) {
      this.selectedObjId = null;
      const interval = 1000 / this.doc.fps;
      this.playTimer = setInterval(() => {
        if (this.doc.currentFrame < this.doc.endFrame) {
          this.doc.currentFrame++;
        } else if (this.loop) {
          this.doc.currentFrame = 1;
        } else {
          this.togglePlay();
          return;
        }
        this.updatePlayheadUI();
        this.renderStage();
      }, interval);
    } else {
      clearInterval(this.playTimer);
      this.playTimer = null;
      this.renderStage();
    }
  }

  stopPlayback() {
    if (this.isPlaying) this.togglePlay();
    this.doc.currentFrame = 1;
    this.updatePlayheadUI();
    this.renderStage();
  }

  goToFrame(frame) {
    this.doc.currentFrame = Math.max(1, Math.min(this.MAX_TIMELINE_FRAMES, frame));
    this.selectedObjId = null;
    this.updatePlayheadUI();
    this.updateObjectInspector();
    this.renderStage();
  }

  /* =========================================================
     FREE TRANSFORM MATH & HANDLES (RESIZE + ROTATE ONLY)
  ========================================================= */
  getObjectBounds(obj) {
    const rawW = obj.w ?? 40;
    const rawH = obj.h ?? 40;
    const x = rawW < 0 ? obj.x + rawW : obj.x;
    const y = rawH < 0 ? obj.y + rawH : obj.y;
    const w = Math.abs(rawW) || 40;
    const h = Math.abs(rawH) || 40;
    return {
      x,
      y,
      w,
      h,
      cx: x + w / 2,
      cy: y + h / 2,
      rotation: obj.rotation || 0
    };
  }

  getTransformHandles(obj) {
    const b = this.getObjectBounds(obj);
    const rad = (b.rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const toWorld = (lx, ly) => {
      const dx = lx - b.cx;
      const dy = ly - b.cy;
      return {
        x: b.cx + dx * cos - dy * sin,
        y: b.cy + dx * sin + dy * cos
      };
    };

    const left = b.x;
    const right = b.x + b.w;
    const top = b.y;
    const bottom = b.y + b.h;
    const midX = (left + right) / 2;
    const midY = (top + bottom) / 2;
    const rotAnchor = toWorld(midX, top - 24);

    return [
      { id: "nw", ...toWorld(left, top) },
      { id: "n", ...toWorld(midX, top) },
      { id: "ne", ...toWorld(right, top) },
      { id: "e", ...toWorld(right, midY) },
      { id: "se", ...toWorld(right, bottom) },
      { id: "s", ...toWorld(midX, bottom) },
      { id: "sw", ...toWorld(left, bottom) },
      { id: "w", ...toWorld(left, midY) },
      { id: "rot", x: rotAnchor.x, y: rotAnchor.y, isRotate: true }
    ];
  }

  hitTestHandle(obj, px, py) {
    const handles = this.getTransformHandles(obj);
    for (const h of handles) {
      if (Math.hypot(px - h.x, py - h.y) <= 7) {
        return h.id;
      }
    }
    return null;
  }

  applyFreeTransform(obj, startState, handle, pt) {
    const rad = ((startState.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(-rad);
    const sin = Math.sin(-rad);

    const toLocal = (wx, wy) => {
      const dx = wx - startState.cx;
      const dy = wy - startState.cy;
      return {
        x: startState.cx + dx * cos - dy * sin,
        y: startState.cy + dx * sin + dy * cos
      };
    };

    if (handle === "rot") {
      const angle = (Math.atan2(pt.y - startState.cy, pt.x - startState.cx) * 180) / Math.PI + 90;
      obj.rotation = Math.round(angle);
      return;
    }

    const localPt = toLocal(pt.x, pt.y);
    let left = startState.x;
    let right = startState.x + startState.w;
    let top = startState.y;
    let bottom = startState.y + startState.h;

    if (handle.includes("w")) left = Math.min(localPt.x, right - 8);
    if (handle.includes("e")) right = Math.max(localPt.x, left + 8);
    if (handle.includes("n")) top = Math.min(localPt.y, bottom - 8);
    if (handle.includes("s")) bottom = Math.max(localPt.y, top + 8);

    const newW = Math.max(8, right - left);
    const newH = Math.max(8, bottom - top);

    const scaleX = startState.w > 0 ? newW / startState.w : 1;
    const scaleY = startState.h > 0 ? newH / startState.h : 1;

    if (Array.isArray(obj.points) && obj.points.length > 0 && Array.isArray(startState.points)) {
      obj.points = startState.points.map(p => ({
        x: p.x * scaleX,
        y: p.y * scaleY
      }));
    }

    obj.x = left;
    obj.y = top;
    obj.w = newW;
    obj.h = newH;
  }

  /* =========================================================
     CANVAS DRAWING & OBJECT INTERACTION
  ========================================================= */
  getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: Math.round((e.clientX - rect.left) / this.zoom),
      y: Math.round((e.clientY - rect.top) / this.zoom)
    };
  }

  bindCanvasEvents() {
    this.canvas.addEventListener("mousedown", (e) => {
      if (this.isPlaying) return;
      const pt = this.getCanvasCoords(e);
      this.startPt = pt;

      if (this.tool === "zoom") {
        this.setZoom(e.altKey ? Math.max(0.25, this.zoom - 0.25) : Math.min(3, this.zoom + 0.25));
        return;
      }

      if (this.activeLayer.locked) {
        this.setStatus("Active layer is locked.");
        return;
      }

      // Immediate Free Transform mode on Select tool (resize/rotate handles only, no position move)
      if (this.tool === "select") {
        const objs = this.getResolvedObjectsForLayer(this.activeLayer, this.doc.currentFrame);

        if (this.selectedObjId) {
          const currentSel = objs.find(o => o.id === this.selectedObjId);
          if (currentSel) {
            const handle = this.hitTestHandle(currentSel, pt.x, pt.y);
            if (handle) {
              this.pushUndo();
              const kf = this.ensureEditableKeyframe(this.activeLayer, this.doc.currentFrame);
              const target = kf.objects.find(o => o.id === currentSel.id);
              const bounds = this.getObjectBounds(target);
              this.transformStart = {
                ...bounds,
                points: target.points ? target.points.map(p => ({ ...p })) : null
              };
              this.resizeHandle = handle;
              this.dragMode = handle === "rot" ? "rotate" : "resize";
              this.isDrawing = true;
              return;
            }
          }
        }

        const hit = [...objs].reverse().find(o => this.hitTest(o, pt.x, pt.y));
        this.selectedObjId = hit ? hit.id : null;
        this.dragMode = null;
        this.resizeHandle = null;
        this.transformStart = null;
        this.isDrawing = false;
        this.updateObjectInspector();
        this.renderStage();
        return;
      }

      if (this.tool === "eyedropper") {
        const pixel = this.ctx.getImageData(pt.x, pt.y, 1, 1).data;
        const hex = "#" + [pixel[0], pixel[1], pixel[2]].map(v => v.toString(16).padStart(2, "0")).join("");
        this.fillColor = hex;
        const fillEl = document.getElementById("fillColor");
        if (fillEl) fillEl.value = hex;
        this.setStatus(`Sampled color ${hex}`);
        return;
      }

      if (this.tool === "fill") {
        const objs = this.getResolvedObjectsForLayer(this.activeLayer, this.doc.currentFrame);
        const hit = [...objs].reverse().find(o => this.hitTest(o, pt.x, pt.y));
        if (hit) {
          this.pushUndo();
          const kf = this.ensureEditableKeyframe(this.activeLayer, this.doc.currentFrame);
          const target = kf.objects.find(o => o.id === hit.id);
          if (target) target.fill = this.fillColor;
          this.renderStage();
        } else {
          this.pushUndo();
          this.doc.bgColor = this.fillColor;
          const bgEl = document.getElementById("stageBgColor");
          if (bgEl) bgEl.value = this.fillColor;
          this.renderStage();
        }
        return;
      }

      if (this.tool === "text") {
        const text = prompt("Enter stage text:", "TweenLab!");
        if (!text) return;
        this.pushUndo();
        const kf = this.ensureEditableKeyframe(this.activeLayer, this.doc.currentFrame);
        kf.objects.push({
          id: "obj_" + Date.now(),
          type: "text",
          text,
          x: pt.x,
          y: pt.y,
          w: Math.max(24, text.length * (this.fontSize * 0.55)),
          h: Math.max(20, this.fontSize),
          fill: this.fillColor,
          fontSize: this.fontSize,
          rotation: 0,
          opacity: this.opacity
        });
        this.renderStage();
        this.renderTimeline();
        return;
      }

      this.pushUndo();
      const kf = this.ensureEditableKeyframe(this.activeLayer, this.doc.currentFrame);
      this.isDrawing = true;
      this.dragMode = "draw";

      const baseObj = {
        id: "obj_" + Date.now(),
        type: this.tool,
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
        stroke: this.tool === "eraser" ? this.doc.bgColor : this.strokeColor,
        fill: this.fillColor,
        strokeSize: this.tool === "eraser" ? this.strokeSize * 3 : this.strokeSize,
        rotation: 0,
        opacity: this.opacity,
        points: [{ x: 0, y: 0 }]
      };

      kf.objects.push(baseObj);
      this.currentStroke = baseObj;
      this.renderStage();
    });

    window.addEventListener("mousemove", (e) => {
      if (!this.isDrawing) return;
      const pt = this.getCanvasCoords(e);

      if ((this.dragMode === "resize" || this.dragMode === "rotate") && this.selectedObjId && this.transformStart) {
        const kf = this.activeLayer.keyframes[this.doc.currentFrame];
        const obj = kf?.objects.find(o => o.id === this.selectedObjId);
        if (obj) {
          this.applyFreeTransform(obj, this.transformStart, this.resizeHandle, pt);
          this.updateObjectInspector();
          this.renderStage();
        }
        return;
      }

      if (this.dragMode === "draw" && this.currentStroke) {
        const obj = this.currentStroke;
        if (obj.type === "brush" || obj.type === "pencil" || obj.type === "eraser") {
          obj.points.push({ x: pt.x - obj.x, y: pt.y - obj.y });
        } else {
          obj.w = pt.x - obj.x;
          obj.h = pt.y - obj.y;
        }
        this.renderStage();
      }
    });

    window.addEventListener("mouseup", () => {
      if (!this.isDrawing) return;
      if (
        this.currentStroke &&
        (this.currentStroke.type === "brush" ||
          this.currentStroke.type === "pencil" ||
          this.currentStroke.type === "eraser")
      ) {
        const xs = this.currentStroke.points.map(p => p.x);
        const ys = this.currentStroke.points.map(p => p.y);
        this.currentStroke.w = Math.max(12, Math.max(...xs) - Math.min(...xs));
        this.currentStroke.h = Math.max(12, Math.max(...ys) - Math.min(...ys));
      }
      this.isDrawing = false;
      this.dragMode = null;
      this.resizeHandle = null;
      this.transformStart = null;
      this.currentStroke = null;
      this.renderTimeline();
      this.renderStage();
    });
  }

  hitTest(obj, px, py) {
    const b = this.getObjectBounds(obj);
    return px >= b.x - 6 && px <= b.x + b.w + 6 && py >= b.y - 6 && py <= b.y + b.h + 6;
  }

  /* =========================================================
     STAGE RENDERING (WITH FREE TRANSFORM HANDLES & GUIDES)
  ========================================================= */
  renderStage(targetCtx = this.ctx, frameOverride = null, includeGuides = true) {
    const ctx = targetCtx;
    const frame = frameOverride ?? this.doc.currentFrame;

    ctx.save();
    ctx.clearRect(0, 0, this.doc.width, this.doc.height);
    ctx.fillStyle = this.doc.bgColor;
    ctx.fillRect(0, 0, this.doc.width, this.doc.height);

    if (includeGuides && this.showGrid) {
      ctx.strokeStyle = "rgba(0,0,0,0.08)";
      ctx.lineWidth = 1;
      for (let x = 0; x < this.doc.width; x += 25) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.doc.height); ctx.stroke();
      }
      for (let y = 0; y < this.doc.height; y += 25) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.doc.width, y); ctx.stroke();
      }
    }

    if (includeGuides && this.onionSkin && !this.isPlaying) {
      if (frame > 1) {
        this.drawAllLayersAtFrame(ctx, frame - 1, 0.22, "#ff3b30");
      }
      if (frame < this.doc.endFrame) {
        this.drawAllLayersAtFrame(ctx, frame + 1, 0.22, "#34c759");
      }
    }

    this.drawAllLayersAtFrame(ctx, frame, 1, null);

    if (includeGuides && this.selectedObjId && !this.isPlaying) {
      const objs = this.getResolvedObjectsForLayer(this.activeLayer, frame);
      const sel = objs.find(o => o.id === this.selectedObjId);
      if (sel) {
        const b = this.getObjectBounds(sel);
        const handles = this.getTransformHandles(sel);
        const topMid = handles.find(h => h.id === "n");
        const rotHandle = handles.find(h => h.id === "rot");

        ctx.save();
        ctx.translate(b.cx, b.cy);
        ctx.rotate((b.rotation * Math.PI) / 180);
        ctx.strokeStyle = "#0078d7";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();

        if (topMid && rotHandle) {
          ctx.save();
          ctx.strokeStyle = "#0078d7";
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(topMid.x, topMid.y);
          ctx.lineTo(rotHandle.x, rotHandle.y);
          ctx.stroke();
          ctx.restore();
        }

        for (const h of handles) {
          ctx.save();
          ctx.fillStyle = h.isRotate ? "#00ff00" : "#ffffff";
          ctx.strokeStyle = "#0078d7";
          ctx.lineWidth = 1.5;
          if (h.isRotate) {
            ctx.beginPath();
            ctx.arc(h.x, h.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.fillRect(h.x - 4, h.y - 4, 8, 8);
            ctx.strokeRect(h.x - 4, h.y - 4, 8, 8);
          }
          ctx.restore();
        }
      }
    }

    if (includeGuides && this.showCamera) {
      ctx.save();
      ctx.strokeStyle = "#ff9800";
      ctx.lineWidth = 2;
      ctx.strokeRect(30, 30, this.doc.width - 60, this.doc.height - 60);
      ctx.restore();
    }

    ctx.restore();
  }

  drawAllLayersAtFrame(ctx, frame, alphaMultiplier, tintColor) {
    for (let i = this.doc.layers.length - 1; i >= 0; i--) {
      const layer = this.doc.layers[i];
      if (!layer.visible) continue;
      const objects = this.getResolvedObjectsForLayer(layer, frame);
      for (const obj of objects) {
        this.drawObject(ctx, obj, alphaMultiplier, tintColor);
      }
    }
  }

  drawObject(ctx, obj, alphaMultiplier = 1, tintColor = null) {
    ctx.save();
    ctx.globalAlpha = (obj.opacity ?? 1) * alphaMultiplier;

    const b = this.getObjectBounds(obj);
    if (obj.rotation) {
      ctx.translate(b.cx, b.cy);
      ctx.rotate((obj.rotation * Math.PI) / 180);
      ctx.translate(-b.cx, -b.cy);
    }

    ctx.strokeStyle = tintColor || obj.stroke || "#000000";
    ctx.fillStyle = tintColor || obj.fill || "#00ff00";
    ctx.lineWidth = obj.strokeSize || 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    switch (obj.type) {
      case "brush":
      case "pencil":
      case "eraser": {
        if (!obj.points || obj.points.length === 0) break;
        ctx.beginPath();
        ctx.moveTo(obj.x + obj.points[0].x, obj.y + obj.points[0].y);
        for (let i = 1; i < obj.points.length; i++) {
          ctx.lineTo(obj.x + obj.points[i].x, obj.y + obj.points[i].y);
        }
        ctx.stroke();
        break;
      }
      case "line": {
        ctx.beginPath();
        ctx.moveTo(obj.x, obj.y);
        ctx.lineTo(obj.x + (obj.w || 0), obj.y + (obj.h || 0));
        ctx.stroke();
        break;
      }
      case "rect": {
        ctx.fillRect(obj.x, obj.y, obj.w || 0, obj.h || 0);
        if (obj.strokeSize > 0) ctx.strokeRect(obj.x, obj.y, obj.w || 0, obj.h || 0);
        break;
      }
      case "oval": {
        const w = obj.w || 0;
        const h = obj.h || 0;
        ctx.beginPath();
        ctx.ellipse(
          obj.x + w / 2,
          obj.y + h / 2,
          Math.abs(w / 2),
          Math.abs(h / 2),
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        if (obj.strokeSize > 0) ctx.stroke();
        break;
      }
      case "text": {
        ctx.font = `bold ${obj.fontSize || 28}px sans-serif`;
        ctx.textBaseline = "top";
        ctx.fillText(obj.text, obj.x, obj.y);
        break;
      }
      case "image": {
        if (obj._imgEl) {
          ctx.drawImage(obj._imgEl, obj.x, obj.y, obj.w || obj._imgEl.width, obj.h || obj._imgEl.height);
        }
        break;
      }
    }
    ctx.restore();
  }

  /* =========================================================
     UI RENDERING (TABS, TIMELINE, INSPECTOR, LIBRARY)
  ========================================================= */
  refreshAll() {
    this.renderDocTabs();
    this.renderTimeline();
    this.updatePlayheadUI();
    this.updateDocInspector();
    this.updateObjectInspector();
    this.renderLibrary();
    this.renderStage();
  }

  renderDocTabs() {
    const container = document.getElementById("docTabs");
    if (!container) return;
    container.innerHTML = "";
    this.documents.forEach((d, idx) => {
      const tab = document.createElement("div");
      tab.className = "doc-tab" + (idx === this.activeDocIndex ? " active" : "");
      tab.innerHTML = `<span>${d.title}</span>${
        this.documents.length > 1 ? `<span class="close-tab" data-close="${idx}">✕</span>` : ""
      }`;
      tab.addEventListener("click", (e) => {
        if (e.target.dataset.close !== undefined) {
          this.documents.splice(Number(e.target.dataset.close), 1);
          this.activeDocIndex = Math.max(0, this.activeDocIndex - 1);
        } else {
          this.activeDocIndex = idx;
        }
        this.syncStageDimensions();
        this.refreshAll();
      });
      container.appendChild(tab);
    });
  }

  renderTimeline() {
    const layersList = document.getElementById("layersList");
    if (!layersList) return;
    layersList.innerHTML = "";
    this.doc.layers.forEach((layer, idx) => {
      const row = document.createElement("div");
      row.className = "layer-row" + (idx === this.doc.activeLayerIndex ? " active" : "");
      row.innerHTML = `
        <span>${layer.name}</span>
        <div class="layer-controls">
          <span class="layer-toggle" data-vis="${idx}" title="Toggle Visibility">${layer.visible ? "👁" : "🚫"}</span>
          <span class="layer-toggle" data-lock="${idx}" title="Toggle Lock">${layer.locked ? "🔒" : "🔓"}</span>
        </div>
      `;
      row.addEventListener("click", (e) => {
        if (e.target.dataset.vis !== undefined) {
          layer.visible = !layer.visible;
          this.refreshAll();
          return;
        }
        if (e.target.dataset.lock !== undefined) {
          layer.locked = !layer.locked;
          this.refreshAll();
          return;
        }
        this.doc.activeLayerIndex = idx;
        this.selectedObjId = null;
        this.refreshAll();
      });
      layersList.appendChild(row);
    });

    const ruler = document.getElementById("timelineRuler");
    if (ruler) {
      ruler.innerHTML = "";
      for (let f = 1; f <= this.MAX_TIMELINE_FRAMES; f++) {
        const cell = document.createElement("div");
        cell.className = "ruler-cell" + (f === 1 || f % 5 === 0 ? " fifth" : "");
        cell.textContent = f === 1 || f % 5 === 0 ? f : "";
        cell.addEventListener("click", () => this.goToFrame(f));
        ruler.appendChild(cell);
      }
    }

    const matrix = document.getElementById("framesMatrix");
    if (matrix) {
      matrix.innerHTML = "";
      this.doc.layers.forEach((layer, lIdx) => {
        const track = document.createElement("div");
        track.className = "frame-track";

        for (let f = 1; f <= this.MAX_TIMELINE_FRAMES; f++) {
          const cell = document.createElement("div");
          const isFifth = f % 5 === 0;
          const kf = layer.keyframes[f];
          const prevKey = this.getKeyframeAtOrBefore(layer, f);
          const inSpan = f <= this.doc.endFrame && prevKey !== null;
          const isTweened = inSpan && prevKey !== null && layer.keyframes[prevKey]?.tween;

          let cls = "frame-cell";
          if (isFifth) cls += " fifth";
          if (inSpan) cls += " has-span";
          if (isTweened) cls += " tweened";
          if (kf) {
            cls += " keyframe";
            if (kf.objects.length === 0) cls += " blank-keyframe";
          }
          if (lIdx === this.doc.activeLayerIndex && f === this.doc.currentFrame) {
            cls += " selected";
          }

          cell.className = cls;
          cell.addEventListener("click", () => {
            this.doc.activeLayerIndex = lIdx;
            this.goToFrame(f);
            this.renderTimeline();
          });
          track.appendChild(cell);
        }
        matrix.appendChild(track);
      });
    }
  }

  updatePlayheadUI() {
    const playhead = document.getElementById("playhead");
    if (playhead) playhead.style.left = `${(this.doc.currentFrame - 1) * 14}px`;
    const readout = document.getElementById("frameReadout");
    if (readout) {
      readout.textContent = `Frame ${this.doc.currentFrame} / ${this.doc.endFrame} • ${this.doc.fps} fps`;
    }
  }

  updateDocInspector() {
    const titleEl = document.getElementById("propDocTitle");
    if (titleEl) titleEl.textContent = this.doc.title;
    const wEl = document.getElementById("docWidth");
    if (wEl) wEl.value = this.doc.width;
    const hEl = document.getElementById("docHeight");
    if (hEl) hEl.value = this.doc.height;
    const bgEl = document.getElementById("stageBgColor");
    if (bgEl) bgEl.value = this.doc.bgColor;
    const fpsEl = document.getElementById("docFps");
    if (fpsEl) fpsEl.value = this.doc.fps;
    const endEl = document.getElementById("docEndFrame");
    if (endEl) endEl.value = this.doc.endFrame;
  }

  updateObjectInspector() {
    const body = document.getElementById("objectInspectorBody");
    if (!body) return;
    const objs = this.getResolvedObjectsForLayer(this.activeLayer, this.doc.currentFrame);
    const obj = objs.find(o => o.id === this.selectedObjId);

    if (!obj) {
      body.innerHTML = `<p class="muted">Select an object on the stage with the Free Transform tool (V) to resize or rotate.</p>`;
      return;
    }

    body.innerHTML = `
      <div class="prop-group-title">▾ Free Transform (${obj.type})</div>
      <div class="prop-row"><label>W</label><input type="number" id="objW" value="${Math.round(obj.w || 0)}" /></div>
      <div class="prop-row"><label>H</label><input type="number" id="objH" value="${Math.round(obj.h || 0)}" /></div>
      <div class="prop-row"><label>Rot</label><input type="number" id="objRot" value="${Math.round(obj.rotation || 0)}" /></div>
      <div class="prop-row"><label>Fill</label><input type="color" id="objFill" value="${obj.fill || "#00ff00"}" /></div>
      <button class="prop-btn wide" id="btnDeleteObj">Delete Object</button>
    `;

    const bindProp = (id, key, isNum = true) => {
      document.getElementById(id)?.addEventListener("input", (e) => {
        const kf = this.ensureEditableKeyframe(this.activeLayer, this.doc.currentFrame);
        const target = kf.objects.find(o => o.id === obj.id);
        if (target) {
          target[key] = isNum ? Number(e.target.value) : e.target.value;
          this.renderStage();
        }
      });
    };

    bindProp("objW", "w");
    bindProp("objH", "h");
    bindProp("objRot", "rotation");
    bindProp("objFill", "fill", false);

    document.getElementById("btnDeleteObj")?.addEventListener("click", () => this.deleteSelectedObject());
  }

  deleteSelectedObject() {
    if (!this.selectedObjId) return;
    this.pushUndo();
    const kf = this.ensureEditableKeyframe(this.activeLayer, this.doc.currentFrame);
    kf.objects = kf.objects.filter(o => o.id !== this.selectedObjId);
    this.selectedObjId = null;
    this.refreshAll();
  }

  renderLibrary() {
    const list = document.getElementById("libraryList");
    if (!list) return;
    if (!this.doc.library.length) {
      list.innerHTML = `<li class="muted">No symbols in library yet.</li>`;
      return;
    }
    list.innerHTML = "";
    this.doc.library.forEach((item, idx) => {
      const li = document.createElement("li");
      li.className = "library-item";
      li.innerHTML = `<span>📦 ${item.name}</span><button class="prop-btn" data-place="${idx}">Place</button>`;
      li.querySelector("button").addEventListener("click", () => {
        this.pushUndo();
        const kf = this.ensureEditableKeyframe(this.activeLayer, this.doc.currentFrame);
        const copy = JSON.parse(JSON.stringify(item.data));
        copy.id = "obj_" + Date.now();
        copy.x = 120;
        copy.y = 120;
        if (item.data._imgEl) copy._imgEl = item.data._imgEl;
        kf.objects.push(copy);
        this.renderStage();
        this.renderTimeline();
      });
      list.appendChild(li);
    });
  }

  syncStageDimensions() {
    this.canvas.width = this.doc.width;
    this.canvas.height = this.doc.height;
  }

  setZoom(val) {
    this.zoom = val;
    const wrapper = document.getElementById("canvasWrapper");
    if (wrapper) wrapper.style.transform = `scale(${val})`;
    const zoomSel = document.getElementById("zoomSelect");
    if (zoomSel) zoomSel.value = String(val);
  }

  setStatus(msg) {
    const statusEl = document.getElementById("statusText");
    if (statusEl) statusEl.textContent = `${msg} • v${this.version}`;
  }

  log(msg) {
    const el = document.getElementById("outputConsole");
    if (el) {
      el.textContent += `\n> ${msg}`;
      el.scrollTop = el.scrollHeight;
    }
  }

  showAboutTweenLab() {
    const info =
      `TweenLab v${this.version} is an HTML5, CSS, and JavaScript web animation studio ` +
      "with multi-layer timelines, keyframes, motion tweens, onion skinning, " +
      ".tl project files, and PNG / Spritesheet + XML / HTML5 exports.";
    this.setStatus("What is TweenLab?");
    this.log(info);
    alert(`What is TweenLab?\n\n${info}`);
  }

  /* =========================================================
     FILE I/O (.tl, .json) & SINGLE-TRIGGER EXPORTS
  ========================================================= */
  downloadBlob(blob, filename) {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  serializeProjectPayload(formatTag = "tweenlab.project") {
    return JSON.stringify(
      {
        format: formatTag,
        version: this.version,
        id: this.doc.id,
        title: this.doc.title,
        width: this.doc.width,
        height: this.doc.height,
        bgColor: this.doc.bgColor,
        fps: this.doc.fps,
        endFrame: this.doc.endFrame,
        currentFrame: this.doc.currentFrame,
        activeLayerIndex: this.doc.activeLayerIndex,
        layers: this.doc.layers,
        library: this.doc.library
      },
      (k, v) => (k === "_imgEl" ? undefined : v),
      2
    );
  }

  saveProjectTL() {
    const payload = this.serializeProjectPayload("tweenlab.project");
    this.downloadBlob(new Blob([payload], { type: "application/json" }), `${this.doc.title}.tl`);
    this.log(`Saved project ${this.doc.title}.tl`);
  }

  exportJSON() {
    const serialized = this.serializeProjectPayload("tweenlab.js");
    const jsCode = `const tweenLabProject = ${serialized};\n\nexport default tweenLabProject;\n`;
    this.downloadBlob(new Blob([jsCode], { type: "application/javascript" }), `${this.doc.title}.js`);
    this.log(`Exported JS file ${this.doc.title}.js`);
  }

  exportPNG() {
    this.renderStage(this.ctx, this.doc.currentFrame, false);
    this.canvas.toBlob((blob) => {
      this.downloadBlob(blob, `${this.doc.title}_frame_${this.doc.currentFrame}.png`);
      this.renderStage();
      this.log(`Exported PNG for frame ${this.doc.currentFrame}.`);
    }, "image/png");
  }

  exportVideoWebM() {
    if (typeof MediaRecorder === "undefined" || typeof this.canvas.captureStream !== "function") {
      this.log("MediaRecorder not supported in this browser; falling back to HTML5 player.");
      return this.exportHTML5Player();
    }

    const mimeTypes = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    const mimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported(type)) || "";
    const stream = this.canvas.captureStream(this.doc.fps);
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks = [];

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType || "video/webm" });
      this.downloadBlob(blob, `${this.doc.title}.webm`);
      this.goToFrame(1);
      this.log(`Exported video: ${this.doc.title}.webm (${this.doc.endFrame} frames @ ${this.doc.fps} fps)`);
    };

    if (this.isPlaying) this.togglePlay();
    this.selectedObjId = null;

    recorder.start();
    let frame = 1;
    const frameDuration = 1000 / this.doc.fps;

    const step = () => {
      this.doc.currentFrame = frame;
      this.updatePlayheadUI();
      this.renderStage(this.ctx, frame, false);

      if (frame < this.doc.endFrame) {
        frame++;
        setTimeout(step, frameDuration);
      } else {
        setTimeout(() => recorder.stop(), frameDuration);
      }
    };

    this.log(`Recording ${this.doc.title}.webm...`);
    step();
  }

  exportSpritesheetAndXML() {
    const cols = Math.ceil(Math.sqrt(this.doc.endFrame));
    const rows = Math.ceil(this.doc.endFrame / cols);
    const sheet = document.createElement("canvas");
    sheet.width = cols * this.doc.width;
    sheet.height = rows * this.doc.height;
    const sCtx = sheet.getContext("2d");

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<TextureAtlas imagePath="${this.doc.title}_sheet.png">\n`;

    for (let f = 1; f <= this.doc.endFrame; f++) {
      const idx = f - 1;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = col * this.doc.width;
      const y = row * this.doc.height;

      const temp = document.createElement("canvas");
      temp.width = this.doc.width;
      temp.height = this.doc.height;
      this.renderStage(temp.getContext("2d"), f, false);
      sCtx.drawImage(temp, x, y);

      xml += `  <SubTexture name="frame_${String(f).padStart(4, "0")}" x="${x}" y="${y}" width="${this.doc.width}" height="${this.doc.height}"/>\n`;
    }
    xml += `</TextureAtlas>`;

    sheet.toBlob((blob) => {
      this.downloadBlob(blob, `${this.doc.title}_sheet.png`);
      this.downloadBlob(new Blob([xml], { type: "application/xml" }), `${this.doc.title}_sheet.xml`);
      this.log(`Exported Spritesheet (${cols}x${rows}) + Sparrow XML.`);
    }, "image/png");
  }

  exportPNGSequence() {
    const total = this.doc.endFrame;
    const frameDuration = 140;
    this.log(`Exporting PNG sequence (${total} frames)...`);

    for (let f = 1; f <= total; f++) {
      setTimeout(() => {
        const temp = document.createElement("canvas");
        temp.width = this.doc.width;
        temp.height = this.doc.height;
        this.renderStage(temp.getContext("2d"), f, false);

        const padded = String(f).padStart(4, "0");
        temp.toBlob((blob) => {
          if (blob) {
            this.downloadBlob(blob, `${this.doc.title}_frame_${padded}.png`);
          }
        }, "image/png");

        if (f === total) {
          this.log(`Finished exporting ${total} PNG sequence frames.`);
        }
      }, (f - 1) * frameDuration);
    }
  }

  exportHTML5Player() {
    const projectPayload = JSON.parse(this.serializeProjectPayload("tweenlab.player"));
    const safeData = JSON.stringify(projectPayload).replace(/</g, "\\u003c");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${this.doc.title} — TweenLab Player</title>
  <style>
    body { margin: 0; background: #141414; color: #f0f0f0; font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; }
    canvas { background: #ffffff; max-width: 95vw; max-height: 80vh; border: 1px solid #333; box-shadow: 0 0 24px rgba(0, 0, 0, 0.75); }
    .bar { margin-top: 10px; display: flex; gap: 10px; align-items: center; }
    button { padding: 4px 12px; cursor: pointer; }
  </style>
</head>
<body>
  <canvas id="playerCanvas"></canvas>
  <div class="bar">
    <button id="playBtn">Pause</button>
    <span id="info"></span>
  </div>
  <script>
    const doc = ${safeData};
    const canvas = document.getElementById("playerCanvas");
    const ctx = canvas.getContext("2d");
    canvas.width = doc.width || 800;
    canvas.height = doc.height || 500;

    let frame = 1;
    let playing = true;

    function getKeyframeAtOrBefore(layer, f) {
      const keys = Object.keys(layer.keyframes || {}).map(Number).sort((a, b) => a - b);
      let found = null;
      for (const k of keys) {
        if (k <= f) found = k;
        else break;
      }
      return found;
    }

    function getNextKeyframeAfter(layer, f) {
      const keys = Object.keys(layer.keyframes || {}).map(Number).sort((a, b) => a - b);
      for (const k of keys) {
        if (k > f) return k;
      }
      return null;
    }

    function getResolvedObjects(layer, f) {
      const startKey = getKeyframeAtOrBefore(layer, f);
      if (!startKey) return [];
      const startData = layer.keyframes[startKey] || { objects: [], tween: false };
      const startObjs = Array.isArray(startData) ? startData : (startData.objects || []);
      if (startKey === f || !startData.tween) return startObjs;

      const nextKey = getNextKeyframeAfter(layer, startKey);
      if (!nextKey) return startObjs;

      const endData = layer.keyframes[nextKey] || { objects: [] };
      const endObjs = Array.isArray(endData) ? endData : (endData.objects || []);
      const t = (f - startKey) / (nextKey - startKey);

      return startObjs.map((obj, idx) => {
        const target = endObjs.find(o => o.id === obj.id) || endObjs[idx];
        if (!target) return obj;
        const copy = Object.assign({}, obj);
        if (typeof obj.x === "number" && typeof target.x === "number") copy.x = obj.x + (target.x - obj.x) * t;
        if (typeof obj.y === "number" && typeof target.y === "number") copy.y = obj.y + (target.y - obj.y) * t;
        if (typeof obj.w === "number" && typeof target.w === "number") copy.w = obj.w + (target.w - obj.w) * t;
        if (typeof obj.h === "number" && typeof target.h === "number") copy.h = obj.h + (target.h - obj.h) * t;
        if (typeof obj.rotation === "number" && typeof target.rotation === "number") copy.rotation = obj.rotation + (target.rotation - obj.rotation) * t;
        if (typeof obj.opacity === "number" && typeof target.opacity === "number") copy.opacity = obj.opacity + (target.opacity - obj.opacity) * t;
        return copy;
      });
    }

    function drawObject(obj) {
      ctx.save();
      ctx.globalAlpha = obj.opacity ?? 1;
      const rawW = obj.w ?? 40;
      const rawH = obj.h ?? 40;
      const bx = rawW < 0 ? obj.x + rawW : obj.x;
      const by = rawH < 0 ? obj.y + rawH : obj.y;
      const bw = Math.abs(rawW) || 40;
      const bh = Math.abs(rawH) || 40;
      if (obj.rotation) {
        ctx.translate(bx + bw / 2, by + bh / 2);
        ctx.rotate((obj.rotation * Math.PI) / 180);
        ctx.translate(-(bx + bw / 2), -(by + bh / 2));
      }
      ctx.strokeStyle = obj.stroke || "#000000";
      ctx.fillStyle = obj.fill || "#00ff00";
      ctx.lineWidth = obj.strokeSize || 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (obj.type === "brush" || obj.type === "pencil" || obj.type === "eraser") {
        if (obj.points && obj.points.length) {
          ctx.beginPath();
          ctx.moveTo(obj.x + obj.points[0].x, obj.y + obj.points[0].y);
          for (let i = 1; i < obj.points.length; i++) {
            ctx.lineTo(obj.x + obj.points[i].x, obj.y + obj.points[i].y);
          }
          ctx.stroke();
        }
      } else if (obj.type === "line") {
        ctx.beginPath();
        ctx.moveTo(obj.x, obj.y);
        ctx.lineTo(obj.x + (obj.w || 0), obj.y + (obj.h || 0));
        ctx.stroke();
      } else if (obj.type === "rect") {
        ctx.fillRect(obj.x, obj.y, obj.w || 0, obj.h || 0);
        if ((obj.strokeSize || 0) > 0) ctx.strokeRect(obj.x, obj.y, obj.w || 0, obj.h || 0);
      } else if (obj.type === "oval" || obj.type === "circle") {
        const w = obj.w ?? ((obj.radius || 32) * 2);
        const h = obj.h ?? ((obj.radius || 32) * 2);
        ctx.beginPath();
        ctx.ellipse(obj.x + w / 2, obj.y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
        ctx.fill();
        if ((obj.strokeSize || 0) > 0) ctx.stroke();
      } else if (obj.type === "text") {
        ctx.font = "bold " + (obj.fontSize || 28) + "px sans-serif";
        ctx.textBaseline = "top";
        ctx.fillText(obj.text || "", obj.x, obj.y);
      }
      ctx.restore();
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = doc.bgColor || "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const layers = doc.layers || [];
      for (let i = layers.length - 1; i >= 0; i--) {
        const layer = layers[i];
        if (!layer || layer.visible === false) continue;
        for (const obj of getResolvedObjects(layer, frame)) {
          drawObject(obj);
        }
      }

      document.getElementById("info").textContent = "Frame " + frame + " / " + (doc.endFrame || 48);
    }

    setInterval(() => {
      if (!playing) return;
      const total = doc.endFrame || 48;
      frame = frame >= total ? 1 : frame + 1;
      draw();
    }, 1000 / (doc.fps || 24));

    const playBtn = document.getElementById("playBtn");
    playBtn.addEventListener("click", () => {
      playing = !playing;
      playBtn.textContent = playing ? "Pause" : "Play";
    });

    draw();
  </script>
</body>
</html>`;

    this.downloadBlob(new Blob([html], { type: "text/html" }), `${this.doc.title}.html`);
    this.log(`Exported standalone HTML player: ${this.doc.title}.html`);
  }

  extractDocFromParsed(parsed) {
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.doc && typeof parsed.doc === "object") return parsed.doc;
    if (Array.isArray(parsed.layers) || typeof parsed.endFrame === "number" || typeof parsed.fps === "number") {
      return parsed;
    }
    return null;
  }

  /* =========================================================
     UI EVENT WIRING & KEYBOARD SHORTCUTS
  ========================================================= */
  bindUIEvents() {
    if (this._eventsBound) return;
    this._eventsBound = true;

    document.querySelectorAll(".tool-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tool-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.tool = btn.dataset.tool;
        this.setStatus(`Tool: ${this.tool.toUpperCase()}`);
      });
    });

    document.getElementById("strokeColor")?.addEventListener("input", (e) => (this.strokeColor = e.target.value));
    document.getElementById("fillColor")?.addEventListener("input", (e) => (this.fillColor = e.target.value));
    document.getElementById("btnSwapColors")?.addEventListener("click", () => {
      [this.strokeColor, this.fillColor] = [this.fillColor, this.strokeColor];
      const sEl = document.getElementById("strokeColor");
      const fEl = document.getElementById("fillColor");
      if (sEl) sEl.value = this.strokeColor;
      if (fEl) fEl.value = this.fillColor;
    });

    document.querySelectorAll(".insp-tab").forEach(tab => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".insp-tab, .insp-content").forEach(el => el.classList.remove("active"));
        tab.classList.add("active");
        document.getElementById(`panel-${tab.dataset.panel}`)?.classList.add("active");
      });
    });

    document.querySelectorAll(".sub-tab").forEach(tab => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".sub-tab, .sub-panel").forEach(el => el.classList.remove("active"));
        tab.classList.add("active");
        document.getElementById(`sub-${tab.dataset.sub}`)?.classList.add("active");
      });
    });

    document.querySelectorAll(".tl-tab").forEach(tab => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".tl-tab, .timeline-body").forEach(el => el.classList.remove("active"));
        tab.classList.add("active");
        document.getElementById(`tl-${tab.dataset.tlpanel}`)?.classList.add("active");
      });
    });

    document.getElementById("docWidth")?.addEventListener("change", (e) => {
      this.doc.width = Math.max(1, Number(e.target.value) || 800);
      this.syncStageDimensions();
      this.renderStage();
    });
    document.getElementById("docHeight")?.addEventListener("change", (e) => {
      this.doc.height = Math.max(1, Number(e.target.value) || 500);
      this.syncStageDimensions();
      this.renderStage();
    });
    document.getElementById("stageBgColor")?.addEventListener("input", (e) => {
      this.doc.bgColor = e.target.value;
      this.renderStage();
    });
    document.getElementById("docFps")?.addEventListener("change", (e) => {
      this.doc.fps = Math.max(1, Number(e.target.value) || 24);
      this.updatePlayheadUI();
    });
    document.getElementById("docEndFrame")?.addEventListener("change", (e) => {
      this.doc.endFrame = Math.max(1, Number(e.target.value) || 48);
      this.refreshAll();
    });

    document.getElementById("strokeSize")?.addEventListener("input", (e) => {
      this.strokeSize = Number(e.target.value);
      const valEl = document.getElementById("strokeSizeVal");
      if (valEl) valEl.textContent = `${this.strokeSize}px`;
    });
    document.getElementById("toolOpacity")?.addEventListener("input", (e) => {
      this.opacity = Number(e.target.value);
      const valEl = document.getElementById("toolOpacityVal");
      if (valEl) valEl.textContent = `${Math.round(this.opacity * 100)}%`;
    });
    document.getElementById("fontSize")?.addEventListener("change", (e) => {
      this.fontSize = Number(e.target.value);
    });

    document.getElementById("zoomSelect")?.addEventListener("change", (e) => this.setZoom(Number(e.target.value)));
    document.getElementById("btnCenterStage")?.addEventListener("click", () => this.setZoom(1));
    document.getElementById("btnAddTab")?.addEventListener("click", () => this.createDocument());

    document.getElementById("btnAddLayer")?.addEventListener("click", () => {
      this.pushUndo();
      this.doc.layers.unshift(this.createLayerObject(`Layer ${this.doc.layers.length + 1}`));
      this.doc.activeLayerIndex = 0;
      this.refreshAll();
    });
    document.getElementById("btnDelLayer")?.addEventListener("click", () => {
      if (this.doc.layers.length <= 1) return;
      this.pushUndo();
      this.doc.layers.splice(this.doc.activeLayerIndex, 1);
      this.doc.activeLayerIndex = Math.max(0, this.doc.activeLayerIndex - 1);
      this.refreshAll();
    });
    document.getElementById("btnFirstFrame")?.addEventListener("click", () => this.goToFrame(1));
    document.getElementById("btnPrevFrame")?.addEventListener("click", () => this.goToFrame(this.doc.currentFrame - 1));
    document.getElementById("btnNextFrame")?.addEventListener("click", () => this.goToFrame(this.doc.currentFrame + 1));
    document.getElementById("btnPlayPause")?.addEventListener("click", () => this.togglePlay());
    document.getElementById("btnCameraToggle")?.addEventListener("click", () => {
      this.showCamera = !this.showCamera;
      this.renderStage();
    });
    document.getElementById("chkLoop")?.addEventListener("change", (e) => (this.loop = e.target.checked));
    document.getElementById("chkOnion")?.addEventListener("change", (e) => {
      this.onionSkin = e.target.checked;
      this.renderStage();
    });

    document.querySelectorAll("[data-preset]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.pushUndo();
        const kf = this.ensureEditableKeyframe(this.activeLayer, this.doc.currentFrame);
        const type = btn.dataset.preset;
        kf.objects.push({
          id: "obj_" + Date.now(),
          type: type === "ball" ? "oval" : "text",
          text: type === "star" ? "★" : type === "arrow" ? "➔" : "💬",
          fontSize: 64,
          x: 340,
          y: 200,
          w: 80,
          h: 80,
          fill: this.fillColor,
          stroke: this.strokeColor,
          strokeSize: 3,
          rotation: 0,
          opacity: 1
        });
        this.renderStage();
        this.renderTimeline();
      });
    });

    document.getElementById("btnImportImg")?.addEventListener("click", () => {
      document.getElementById("imgFileInput")?.click();
    });
    document.getElementById("imgFileInput")?.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          this.doc.library.push({
            name: file.name,
            data: {
              type: "image",
              w: img.width,
              h: img.height,
              rotation: 0,
              opacity: 1,
              _imgEl: img
            }
          });
          this.renderLibrary();
          this.log(`Imported ${file.name} to Library.`);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
      e.target.value = "";
    });

    const projectFileInput = document.getElementById("projectFileInput");
    if (projectFileInput) {
      projectFileInput.setAttribute("accept", ".tl,.json,application/json,text/json");
      projectFileInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          try {
            const parsed = JSON.parse(String(ev.target.result));
            const loaded = this.extractDocFromParsed(parsed);
            if (!loaded) {
              this.log(`Invalid project structure in ${file.name}.`);
              return;
            }
            const newDoc = {
              format: "tweenlab.project",
              version: this.version,
              id: loaded.id || "doc_" + Date.now(),
              title: loaded.title || file.name.replace(/\.(tl|json)$/i, ""),
              width: loaded.width || 800,
              height: loaded.height || 500,
              bgColor: loaded.bgColor || "#ffffff",
              fps: loaded.fps || 24,
              endFrame: loaded.endFrame || 48,
              currentFrame: 1,
              activeLayerIndex: 0,
              layers: Array.isArray(loaded.layers) && loaded.layers.length
                ? loaded.layers
                : [this.createLayerObject("Layer 1")],
              library: Array.isArray(loaded.library) ? loaded.library : [],
              undoStack: [],
              redoStack: []
            };
            this.documents.push(newDoc);
            this.activeDocIndex = this.documents.length - 1;
            this.selectedObjId = null;
            this.syncStageDimensions();
            this.refreshAll();
            this.log(`Loaded project ${file.name}`);
          } catch (err) {
            this.log(`Failed to load ${file.name}: ${err.message}`);
          }
        };
        reader.readAsText(file);
        e.target.value = "";
      });
    }

    document.addEventListener("click", (e) => {
      const target = e.target.closest("[data-action]");
      if (!target) return;
      if (this._actionLock) return;
      this._actionLock = true;
      setTimeout(() => {
        this._actionLock = false;
      }, 250);
      this.handleAction(target.dataset.action);
    });
  }

  handleAction(action) {
    switch (action) {
      case "new-doc":
        this.createDocument();
        break;
      case "save-tl":
        this.saveProjectTL();
        break;
      case "load-tl":
      case "load-json":
      case "open-project":
        document.getElementById("projectFileInput")?.click();
        break;
      case "save-json":
      case "export-json":
        this.exportJSON();
        break;
      case "export-png":
        this.exportPNG();
        break;
      case "export-webm":
        this.exportVideoWebM();
        break;
      case "export-spritesheet":
        this.exportSpritesheetAndXML();
        break;
      case "export-seq":
        this.exportPNGSequence();
        break;
      case "export-html":
        this.exportHTML5Player();
        break;
      case "undo":
        this.undo();
        break;
      case "redo":
        this.redo();
        break;
      case "delete-selected":
        this.deleteSelectedObject();
        break;
      case "clear-frame":
        this.clearCurrentFrame();
        break;
      case "zoom-in":
        this.setZoom(Math.min(3, this.zoom + 0.25));
        break;
      case "zoom-out":
        this.setZoom(Math.max(0.25, this.zoom - 0.25));
        break;
      case "zoom-reset":
        this.setZoom(1);
        break;
      case "toggle-grid":
        this.showGrid = !this.showGrid;
        this.renderStage();
        break;
      case "toggle-onion":
        this.onionSkin = !this.onionSkin;
        const chkOnion = document.getElementById("chkOnion");
        if (chkOnion) chkOnion.checked = this.onionSkin;
        this.renderStage();
        break;
      case "insert-keyframe":
        this.insertKeyframe(false);
        break;
      case "insert-blank-keyframe":
        this.insertKeyframe(true);
        break;
      case "insert-frame":
        this.insertFrame();
        break;
      case "remove-frame":
        this.removeFrame();
        break;
      case "toggle-tween":
        this.toggleMotionTween();
        break;
      case "about-tweenlab":
        this.showAboutTweenLab();
        break;
      case "convert-symbol": {
        if (!this.selectedObjId) {
          return this.setStatus("Select an object on the stage first to make a Symbol.");
        }
        const objs = this.getResolvedObjectsForLayer(this.activeLayer, this.doc.currentFrame);
        const sel = objs.find(o => o.id === this.selectedObjId);
        if (!sel) return this.setStatus("Select an object first to convert to Symbol.");
        const name = prompt("Symbol Name:", `Symbol_${this.doc.library.length + 1}`);
        if (!name) return;
        this.doc.library.push({ name, data: JSON.parse(JSON.stringify(sel)) });
        this.renderLibrary();
        this.log(`Converted object to Symbol "${name}"`);
        break;
      }
      case "bring-front":
      case "send-back": {
        if (!this.selectedObjId) return;
        const kf = this.ensureEditableKeyframe(this.activeLayer, this.doc.currentFrame);
        const idx = kf.objects.findIndex(o => o.id === this.selectedObjId);
        if (idx === -1) return;
        const [item] = kf.objects.splice(idx, 1);
        if (action === "bring-front") kf.objects.push(item);
        else kf.objects.unshift(item);
        this.renderStage();
        break;
      }
      case "play-pause":
        this.togglePlay();
        break;
      case "stop":
        this.stopPlayback();
        break;
      case "toggle-loop":
        this.loop = !this.loop;
        const chkLoop = document.getElementById("chkLoop");
        if (chkLoop) chkLoop.checked = this.loop;
        break;
      default:
        break;
    }
  }

  bindKeyboardShortcuts() {
    const heldKeys = new Set();

    window.addEventListener("keydown", (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;

      const key = e.key.toLowerCase();
      heldKeys.add(key);

      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && e.shiftKey && key === "s") {
        e.preventDefault();
        if (!this.selectedObjId) {
          this.setStatus("Select an item first to make a new Symbol.");
          return;
        }
        this.handleAction("convert-symbol");
        return;
      }

      if (ctrl && !e.shiftKey && !e.altKey && key === "k") {
        e.preventDefault();
        this.insertKeyframe(false);
        return;
      }

      if (ctrl && heldKeys.has("t") && heldKeys.has("w")) {
        e.preventDefault();
        this.toggleMotionTween();
        return;
      }

      if (ctrl && heldKeys.has("w") && heldKeys.has("h")) {
        e.preventDefault();
        this.showAboutTweenLab();
        return;
      }

      if (ctrl && key === "z") { e.preventDefault(); this.undo(); }
      else if (ctrl && key === "y") { e.preventDefault(); this.redo(); }
      else if (e.key === "Enter") { e.preventDefault(); this.togglePlay(); }
      else if (e.key === "Delete" || e.key === "Backspace") { this.deleteSelectedObject(); }
      else if (e.key === "F5") { e.preventDefault(); this.insertFrame(); }
      else if (e.key === "F6") { e.preventDefault(); this.insertKeyframe(false); }
      else if (e.key === "F7") { e.preventDefault(); this.insertKeyframe(true); }
      else if (e.key === "F8") { e.preventDefault(); this.handleAction("convert-symbol"); }
      else if (key === ",") { this.goToFrame(this.doc.currentFrame - 1); }
      else if (key === ".") { this.goToFrame(this.doc.currentFrame + 1); }
      else if (!ctrl && !e.altKey) {
        const toolMap = {
          v: "select", b: "brush", y: "pencil", n: "line",
          r: "rect", o: "oval", t: "text", k: "fill",
          i: "eyedropper", e: "eraser", h: "hand", z: "zoom"
        };
        if (toolMap[key]) {
          document.querySelector(`.tool-btn[data-tool="${toolMap[key]}"]`)?.click();
        }
      }
    });

    window.addEventListener("keyup", (e) => {
      heldKeys.delete(e.key.toLowerCase());
    });

    window.addEventListener("blur", () => {
      heldKeys.clear();
    });
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.tweenlab = new TweenLabApp();
});
