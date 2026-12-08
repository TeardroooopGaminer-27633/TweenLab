class TweenLab {
  constructor() {
    this.version = "0.1.0";
    this.canvas = document.getElementById("stageCanvas") || document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.isPlaying = false;
    this.playTimer = null;
    this.selectedObjId = null;

    this.doc = {
      id: "doc_1",
      title: "Untitled-1",
      width: 1280,
      height: 720,
      bgColor: "#ffffff",
      fps: 24,
      endFrame: 48,
      currentFrame: 1,
      loop: true,
      onionSkin: false,
      layers: [
        { id: "layer_1", name: "Layer 1", visible: true, locked: false, keyframes: {} },
        { id: "layer_2", name: "Layer 2", visible: true, locked: false, keyframes: {} }
      ],
      library: []
    };

    this.resizeCanvas();
    this.bindEvents();
    this.goToFrame(1);
    this.log(`TweenLab v${this.version} ready.`);
  }

  resizeCanvas() {
    this.canvas.width = this.doc.width;
    this.canvas.height = this.doc.height;
  }

  log(msg) {
    const out = document.getElementById("outputLog") || document.querySelector(".output-log");
    if (out) {
      const line = document.createElement("div");
      line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
      out.appendChild(line);
      out.scrollTop = out.scrollHeight;
    }
  }

  bindEvents() {
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      this.handleAction(btn.dataset.action, btn);
    });

    const fileInput = document.getElementById("projectFileInput");
    if (fileInput) {
      fileInput.setAttribute("accept", ".tl,.json,application/json,text/json");
      fileInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) this.loadProjectFile(file);
        fileInput.value = "";
      });
    }
  }

  handleAction(action) {
    switch (action) {
      case "play":
        this.togglePlay();
        break;
      case "save-tl":
        this.saveTL();
        break;
      case "load-tl":
      case "load-json":
      case "open-project":
        this.triggerLoadProject();
        break;
      case "export-png":
        this.exportPNG();
        break;
      case "export-webm":
        this.exportVideoWebM();
        break;
      case "save-json":
      case "export-json":
        this.exportJSON();
        break;
      case "export-html":
        this.exportHTML5Player();
        break;
      case "export-spritesheet":
        this.exportSpritesheetAndXML();
        break;
      case "export-seq":
        this.exportPNGSequence();
        break;
      default:
        break;
    }
  }

  goToFrame(frame) {
    const clamped = Math.max(1, Math.min(this.doc.endFrame, frame));
    this.doc.currentFrame = clamped;
    this.updatePlayheadUI();
    this.renderStage(this.ctx, clamped, this.doc.onionSkin);
  }

  updatePlayheadUI() {
    const label = document.getElementById("frameIndicator") || document.querySelector(".frame-indicator");
    if (label) {
      label.textContent = `Frame ${this.doc.currentFrame} / ${this.doc.endFrame} • ${this.doc.fps} fps`;
    }
  }

  togglePlay() {
    if (this.isPlaying) {
      this.isPlaying = false;
      clearInterval(this.playTimer);
      this.playTimer = null;
      return;
    }

    this.isPlaying = true;
    const intervalMs = 1000 / this.doc.fps;
    this.playTimer = setInterval(() => {
      let next = this.doc.currentFrame + 1;
      if (next > this.doc.endFrame) {
        if (this.doc.loop) {
          next = 1;
        } else {
          this.togglePlay();
          return;
        }
      }
      this.goToFrame(next);
    }, intervalMs);
  }

  interpolateObject(kfA, kfB, t) {
    const lerp = (a, b, alpha) => a + (b - a) * alpha;
    return {
      ...kfA,
      x: lerp(kfA.x ?? 0, kfB.x ?? kfA.x ?? 0, t),
      y: lerp(kfA.y ?? 0, kfB.y ?? kfA.y ?? 0, t),
      scaleX: lerp(kfA.scaleX ?? 1, kfB.scaleX ?? kfA.scaleX ?? 1, t),
      scaleY: lerp(kfA.scaleY ?? 1, kfB.scaleY ?? kfA.scaleY ?? 1, t),
      rotation: lerp(kfA.rotation ?? 0, kfB.rotation ?? kfA.rotation ?? 0, t),
      alpha: lerp(kfA.alpha ?? 1, kfB.alpha ?? kfA.alpha ?? 1, t)
    };
  }

  getLayerObjectsAtFrame(layer, frame) {
    const keys = Object.keys(layer.keyframes || {})
      .map(Number)
      .sort((a, b) => a - b);

    if (keys.length === 0) return [];

    let prevKey = keys[0];
    let nextKey = null;

    for (let i = 0; i < keys.length; i++) {
      if (keys[i] <= frame) {
        prevKey = keys[i];
        nextKey = keys[i + 1] ?? null;
      } else {
        break;
      }
    }

    if (frame < keys[0]) return [];

    const prevList = layer.keyframes[prevKey] || [];
    if (!nextKey || frame === prevKey) {
      return prevList.map((item) => ({ ...item }));
    }

    const nextList = layer.keyframes[nextKey] || [];
    const span = nextKey - prevKey;
    const t = span > 0 ? (frame - prevKey) / span : 0;

    return prevList.map((objA) => {
      const objB = nextList.find((item) => item.id === objA.id);
      return objB && objA.tween ? this.interpolateObject(objA, objB, t) : { ...objA };
    });
  }

  drawObject(ctx, obj) {
    ctx.save();
    ctx.globalAlpha = obj.alpha ?? 1;
    ctx.translate(obj.x ?? 0, obj.y ?? 0);
    ctx.rotate(((obj.rotation ?? 0) * Math.PI) / 180);
    ctx.scale(obj.scaleX ?? 1, obj.scaleY ?? 1);

    if (obj._imgEl) {
      ctx.drawImage(obj._imgEl, -(obj.width || 64) / 2, -(obj.height || 64) / 2, obj.width || 64, obj.height || 64);
    } else if (obj.type === "circle") {
      ctx.beginPath();
      ctx.arc(0, 0, obj.radius || 32, 0, Math.PI * 2);
      ctx.fillStyle = obj.fill || "#00ff00";
      ctx.fill();
      ctx.lineWidth = obj.strokeWidth || 2;
      ctx.strokeStyle = obj.stroke || "#000000";
      ctx.stroke();
    } else {
      ctx.fillStyle = obj.fill || "#cccccc";
      ctx.fillRect(-(obj.width || 64) / 2, -(obj.height || 64) / 2, obj.width || 64, obj.height || 64);
    }

    ctx.restore();
  }

  renderStage(ctx, frame, showOnionSkin = false) {
    ctx.clearRect(0, 0, this.doc.width, this.doc.height);
    ctx.fillStyle = this.doc.bgColor || "#ffffff";
    ctx.fillRect(0, 0, this.doc.width, this.doc.height);

    if (showOnionSkin && frame > 1) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      for (const layer of this.doc.layers) {
        if (!layer.visible) continue;
        for (const obj of this.getLayerObjectsAtFrame(layer, frame - 1)) {
          this.drawObject(ctx, obj);
        }
      }
      ctx.restore();
    }

    for (const layer of this.doc.layers) {
      if (!layer.visible) continue;
      for (const obj of this.getLayerObjectsAtFrame(layer, frame)) {
        this.drawObject(ctx, obj);
      }
    }
  }

  downloadBlob(blob, filename) {
    if (!blob) {
      this.log(`Export failed for ${filename}: empty file data.`);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  serializeDoc() {
    return JSON.stringify(
      {
        format: "tweenlab.project",
        version: this.version,
        doc: this.doc
      },
      (k, v) => (k === "_imgEl" ? undefined : v),
      2
    );
  }

  saveTL() {
    const blob = new Blob([this.serializeDoc()], { type: "application/json" });
    this.downloadBlob(blob, `${this.doc.title}.tl`);
    this.log(`Saved project: ${this.doc.title}.tl`);
  }

  triggerLoadProject() {
    const input = document.getElementById("projectFileInput");
    if (input) {
      input.setAttribute("accept", ".tl,.json,application/json,text/json");
      input.click();
    }
  }

  extractDocFromParsed(parsed) {
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.doc && typeof parsed.doc === "object") return parsed.doc;
    if (Array.isArray(parsed.layers) || typeof parsed.endFrame === "number" || typeof parsed.fps === "number") {
      return parsed;
    }
    return null;
  }

  loadProjectFile(file) {
    const lowerName = (file.name || "").toLowerCase();
    if (!lowerName.endsWith(".tl") && !lowerName.endsWith(".json")) {
      this.log(`Unsupported file type for ${file.name}. Please choose a .tl or .json file.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const loadedDoc = this.extractDocFromParsed(parsed);
        if (!loadedDoc) {
          this.log(`Invalid TweenLab project structure in ${file.name}.`);
          return;
        }

        this.doc = {
          ...this.doc,
          ...loadedDoc,
          layers: Array.isArray(loadedDoc.layers) ? loadedDoc.layers : this.doc.layers,
          library: Array.isArray(loadedDoc.library) ? loadedDoc.library : this.doc.library,
          currentFrame: 1
        };

        this.resizeCanvas();
        this.goToFrame(1);
        this.log(`Opened project: ${file.name}`);
      } catch (err) {
        this.log(`Failed to open ${file.name}: ${err.message}`);
      }
    };
    reader.readAsText(file);
  }

  exportPNG() {
    this.renderStage(this.ctx, this.doc.currentFrame, false);
    this.canvas.toBlob((blob) => {
      if (!blob) return;
      const name = `${this.doc.title}_frame_${this.doc.currentFrame}.png`;
      this.downloadBlob(blob, name);
      this.log(`Exported PNG: ${name}`);
    }, "image/png");
  }

  exportJSON() {
    const projectData = {
      format: "tweenlab.js",
      version: this.version,
      id: this.doc.id,
      title: this.doc.title,
      width: this.doc.width,
      height: this.doc.height,
      bgColor: this.doc.bgColor,
      fps: this.doc.fps,
      endFrame: this.doc.endFrame,
      layers: this.doc.layers,
      library: this.doc.library
    };

    const serialized = JSON.stringify(projectData, (k, v) => (k === "_imgEl" ? undefined : v), 2);
    const jsCode = `const tweenLabProject = ${serialized};\n\nexport default tweenLabProject;\n`;
    const filename = `${this.doc.title}.js`;

    this.downloadBlob(new Blob([jsCode], { type: "application/javascript" }), filename);
    this.log(`Exported JS module: ${filename}`);
  }

  exportVideoWebM() {
    if (typeof MediaRecorder === "undefined" || typeof this.canvas.captureStream !== "function") {
      this.log("MediaRecorder not supported in this browser; falling back to HTML5 player.");
      return this.exportHTML5Player();
    }

    const mimeTypes = [
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm"
    ];
    const mimeType = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type)) || "";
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
        setTimeout(() => {
          recorder.stop();
        }, frameDuration);
      }
    };

    this.log(`Recording ${this.doc.title}.webm...`);
    step();
  }

  exportPNGSequence() {
    const total = this.doc.endFrame;
    const stepDelay = 120;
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
      }, (f - 1) * stepDelay);
    }
  }

  exportSpritesheetAndXML() {
    const cols = Math.ceil(Math.sqrt(this.doc.endFrame));
    const rows = Math.ceil(this.doc.endFrame / cols);
    const fw = this.doc.width;
    const fh = this.doc.height;

    const sheet = document.createElement("canvas");
    sheet.width = cols * fw;
    sheet.height = rows * fh;
    const sctx = sheet.getContext("2d");

    const subTextures = [];

    for (let f = 1; f <= this.doc.endFrame; f++) {
      const idx = f - 1;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = col * fw;
      const y = row * fh;

      const frameCanvas = document.createElement("canvas");
      frameCanvas.width = fw;
      frameCanvas.height = fh;
      this.renderStage(frameCanvas.getContext("2d"), f, false);
      sctx.drawImage(frameCanvas, x, y);

      const padded = String(f).padStart(4, "0");
      subTextures.push(
        `  <SubTexture name="${this.doc.title}_${padded}" x="${x}" y="${y}" width="${fw}" height="${fh}" />`
      );
    }

    const xml = [
      `<?xml version="1.0" encoding="utf-8"?>`,
      `<TextureAtlas imagePath="${this.doc.title}.png">`,
      ...subTextures,
      `</TextureAtlas>`
    ].join("\n");

    sheet.toBlob((blob) => {
      if (blob) {
        this.downloadBlob(blob, `${this.doc.title}.png`);
      }
    }, "image/png");

    this.downloadBlob(new Blob([xml], { type: "application/xml" }), `${this.doc.title}.xml`);
    this.log(`Exported spritesheet (${cols}x${rows} grid) + Sparrow XML for ${this.doc.title}.`);
  }

  exportHTML5Player() {
    const safeData = this.serializeDoc().replace(/</g, "\\u003c");
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${this.doc.title} — TweenLab Player</title>
  <style>
    body { margin: 0; background: #141414; color: #f0f0f0; font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; }
    canvas { background: #ffffff; max-width: 95vw; max-height: 80vh; border: 1px solid #333; }
    .bar { margin-top: 10px; display: flex; gap: 10px; align-items: center; }
  </style>
</head>
<body>
  <canvas id="playerCanvas"></canvas>
  <div class="bar">
    <button id="playBtn">Pause</button>
    <span id="info"></span>
  </div>
  <script>
    const bundle = ${safeData};
    const doc = bundle.doc;
    const canvas = document.getElementById("playerCanvas");
    const ctx = canvas.getContext("2d");
    canvas.width = doc.width;
    canvas.height = doc.height;
    let frame = 1;
    let playing = true;

    function draw() {
      ctx.fillStyle = doc.bgColor || "#ffffff";
      ctx.fillRect(0, 0, doc.width, doc.height);
      for (const layer of doc.layers || []) {
        if (!layer.visible) continue;
        const keys = Object.keys(layer.keyframes || {}).map(Number).sort((a, b) => a - b);
        let activeKey = null;
        for (const k of keys) {
          if (k <= frame) activeKey = k;
        }
        if (activeKey !== null) {
          for (const obj of layer.keyframes[activeKey] || []) {
            ctx.save();
            ctx.globalAlpha = obj.alpha ?? 1;
            ctx.translate(obj.x ?? 0, obj.y ?? 0);
            ctx.rotate(((obj.rotation ?? 0) * Math.PI) / 180);
            ctx.scale(obj.scaleX ?? 1, obj.scaleY ?? 1);
            if (obj.type === "circle") {
              ctx.beginPath();
              ctx.arc(0, 0, obj.radius || 32, 0, Math.PI * 2);
              ctx.fillStyle = obj.fill || "#00ff00";
              ctx.fill();
              ctx.lineWidth = obj.strokeWidth || 2;
              ctx.strokeStyle = obj.stroke || "#000000";
              ctx.stroke();
            } else {
              ctx.fillStyle = obj.fill || "#cccccc";
              ctx.fillRect(-(obj.width || 64) / 2, -(obj.height || 64) / 2, obj.width || 64, obj.height || 64);
            }
            ctx.restore();
          }
        }
      }
      document.getElementById("info").textContent = "Frame " + frame + " / " + doc.endFrame;
    }

    setInterval(() => {
      if (!playing) return;
      frame = frame >= doc.endFrame ? 1 : frame + 1;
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
}

window.addEventListener("DOMContentLoaded", () => {
  window.tweenLab = new TweenLab();
});
