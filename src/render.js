// Scene to Fabric objects, fonts and PNG export.
'use strict';
window.FH = window.FH || {};

// Fabric allows one shadow per object, so the glow is a first pass drawn with its own shadow.
FH.GlowText = class extends fabric.IText {
  render(ctx) {
    const glow = this.glow;
    if (glow && glow.blur > 0) {
      const drop = this.shadow;
      this.shadow = new fabric.Shadow({ color: glow.color, blur: glow.blur, offsetX: 0, offsetY: 0 });
      super.render(ctx);
      this.shadow = drop;
    }
    super.render(ctx);
  }
};

// Fabric's GPU filters only cover a 4096px tile (anything beyond is cut off), so bigger pictures are scaled down first.
FH.MAX_SOURCE = 4096;
FH.fitImage = function (img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const k = Math.min(1, FH.MAX_SOURCE / Math.max(w, h));
  if (k === 1) return img;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  return c;
};
