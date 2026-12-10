toggleMotionTween() {
    const layer = this.getActiveLayer();
    if (!layer) return;

    const startF = this.project.currentFrame;
    const startObjs = this.getFrameData(startF, layer)?.objects || [];
    if (!startObjs.length) {
      this.log("Add or select an object on the current frame first to create a tween.");
      return;
    }

    // Look for an existing later keyframe first; otherwise create one 12 frames ahead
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
      this.log("Move to an earlier frame or add more frames to tween.");
      return;
    }

    const endFd = this.getFrameData(endF, layer);
    endFd.isKeyframe = true;
    if (!endFd.objects.length) {
      endFd.objects = startObjs.map((o) => ({
        ...JSON.parse(JSON.stringify(o)),
        x: o.x + 120,
      }));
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

    layer.tweens.push({ startFrame: startF, endFrame: endF });
    this.pushUndoState();
    this.syncAllUI();
    this.render();
    this.log(`Tweened frames ${startF} → ${endF}.`);
  }
