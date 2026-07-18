import React, { useRef, useState, useEffect, useCallback } from "react";
import { Upload, Download, RotateCcw, Shirt, Sparkles, Move, Wand2, Loader2, AlertCircle } from "lucide-react";

// ── RideWear Mockup Studio ────────────────────────────────────────────────
// Outil interne : photo de vêtement + logo/brodage → mockup positionné.
// Drag pour déplacer, poignées d'angle pour redimensionner/pivoter,
// réglages d'intégration au tissu (opacité, fusion, effet broderie), export PNG.

const BLEND_MODES = [
  { id: "source-over", label: "Normal" },
  { id: "multiply", label: "Multiply (tissu clair)" },
  { id: "screen", label: "Screen (tissu foncé)" },
  { id: "overlay", label: "Overlay (contraste)" },
  { id: "soft-light", label: "Soft light (doux)" },
];

const RENDER_MODES = [
  { id: "broderie", label: "Broderie" },
  { id: "print", label: "Print / sérigraphie" },
  { id: "patch", label: "Patch cousu" },
];

const spinKeyframes = `@keyframes mkspin{to{transform:rotate(360deg)}}`;

export default function MockupStudio() {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const garmentImg = useRef(null);
  const logoImg = useRef(null);

  const [hasGarment, setHasGarment] = useState(false);
  const [hasLogo, setHasLogo] = useState(false);
  const [view, setView] = useState({ w: 600, h: 600, scale: 1 }); // display size
  const [natural, setNatural] = useState({ w: 600, h: 600 }); // full-res garment

  // Transform du logo, exprimé en coordonnées de la photo pleine résolution
  const [t, setT] = useState({ x: 300, y: 300, scale: 0.3, rot: 0, opacity: 1 });
  const [blend, setBlend] = useState("multiply");
  const [embroidery, setEmbroidery] = useState(true);

  // Rendu IA
  const [renderMode, setRenderMode] = useState("broderie");
  const [rendering, setRendering] = useState(false);
  const [resultUrl, setResultUrl] = useState(null);
  const [renderError, setRenderError] = useState(null);

  const drag = useRef(null); // { mode, startX, startY, orig }

  // ── Chargement des images ───────────────────────────────────────────────
  const loadImage = (file, cb) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => cb(img, url);
    img.src = url;
  };

  const onGarment = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    loadImage(f, (img) => {
      garmentImg.current = img;
      setNatural({ w: img.naturalWidth, h: img.naturalHeight });
      // taille d'affichage bornée à 640px de large
      const maxW = 640;
      const s = Math.min(1, maxW / img.naturalWidth);
      setView({ w: Math.round(img.naturalWidth * s), h: Math.round(img.naturalHeight * s), scale: s });
      setT((p) => ({ ...p, x: img.naturalWidth / 2, y: img.naturalHeight / 2 }));
      setHasGarment(true);
    });
  };

  const onLogo = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    loadImage(f, (img) => {
      logoImg.current = img;
      setHasLogo(true);
      // scale initial : ~25% de la largeur du vêtement
      setT((p) => ({ ...p, scale: (natural.w * 0.25) / img.naturalWidth }));
    });
  };

  // ── Dessin ──────────────────────────────────────────────────────────────
  const draw = useCallback(
    (ctx, W, H, scale) => {
      ctx.clearRect(0, 0, W, H);
      if (garmentImg.current) ctx.drawImage(garmentImg.current, 0, 0, W, H);
      if (!logoImg.current) return;

      const lw = logoImg.current.naturalWidth * t.scale * scale;
      const lh = logoImg.current.naturalHeight * t.scale * scale;
      const cx = t.x * scale;
      const cy = t.y * scale;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((t.rot * Math.PI) / 180);
      ctx.globalAlpha = t.opacity;
      ctx.globalCompositeOperation = blend;

      if (embroidery) {
        // léger relief : ombre portée douce + rehaut pour simuler le fil
        ctx.shadowColor = "rgba(0,0,0,0.35)";
        ctx.shadowBlur = Math.max(1.5, lw * 0.01);
        ctx.shadowOffsetX = 1;
        ctx.shadowOffsetY = 1.5;
      }
      ctx.drawImage(logoImg.current, -lw / 2, -lh / 2, lw, lh);

      if (embroidery) {
        // passe de rehaut en overlay pour marquer les points
        ctx.shadowColor = "transparent";
        ctx.globalCompositeOperation = "overlay";
        ctx.globalAlpha = t.opacity * 0.35;
        ctx.drawImage(logoImg.current, -lw / 2, -lh / 2, lw, lh);
      }
      ctx.restore();

      // cadre de sélection (uniquement à l'écran, pas à l'export)
      if (scale === view.scale) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((t.rot * Math.PI) / 180);
        ctx.strokeStyle = "#C8FF00";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(-lw / 2, -lh / 2, lw, lh);
        ctx.setLineDash([]);
        // poignée de redimensionnement (coin bas-droit)
        ctx.fillStyle = "#C8FF00";
        ctx.beginPath();
        ctx.arc(lw / 2, lh / 2, 6, 0, Math.PI * 2);
        ctx.fill();
        // poignée de rotation (haut-centre)
        ctx.beginPath();
        ctx.arc(0, -lh / 2 - 22, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -lh / 2);
        ctx.lineTo(0, -lh / 2 - 16);
        ctx.stroke();
        ctx.restore();
      }
    },
    [t, blend, embroidery, view.scale]
  );

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    c.width = view.w;
    c.height = view.h;
    const ctx = c.getContext("2d");
    draw(ctx, view.w, view.h, view.scale);
  }, [draw, view, hasGarment, hasLogo]);

  // ── Interaction souris ──────────────────────────────────────────────────
  const localPoint = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const hitTest = (p) => {
    if (!logoImg.current) return null;
    const s = view.scale;
    const cx = t.x * s;
    const cy = t.y * s;
    const lw = logoImg.current.naturalWidth * t.scale * s;
    const lh = logoImg.current.naturalHeight * t.scale * s;
    // dé-rotation du point pour tester dans le repère du logo
    const a = (-t.rot * Math.PI) / 180;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const rx = dx * Math.cos(a) - dy * Math.sin(a);
    const ry = dx * Math.sin(a) + dy * Math.cos(a);
    const handle = { x: lw / 2, y: lh / 2 };
    const rotH = { x: 0, y: -lh / 2 - 22 };
    if (Math.hypot(rx - handle.x, ry - handle.y) < 12) return "resize";
    if (Math.hypot(rx - rotH.x, ry - rotH.y) < 12) return "rotate";
    if (Math.abs(rx) < lw / 2 && Math.abs(ry) < lh / 2) return "move";
    return null;
  };

  const onDown = (e) => {
    const p = localPoint(e);
    const mode = hitTest(p);
    if (!mode) return;
    drag.current = { mode, start: p, orig: { ...t } };
  };

  const onMove = (e) => {
    if (!drag.current) return;
    const p = localPoint(e);
    const { mode, start, orig } = drag.current;
    const s = view.scale;
    if (mode === "move") {
      setT((prev) => ({
        ...prev,
        x: orig.x + (p.x - start.x) / s,
        y: orig.y + (p.y - start.y) / s,
      }));
    } else if (mode === "resize") {
      const cx = orig.x * s;
      const cy = orig.y * s;
      const d0 = Math.hypot(start.x - cx, start.y - cy);
      const d1 = Math.hypot(p.x - cx, p.y - cy);
      const factor = d1 / Math.max(1, d0);
      setT((prev) => ({ ...prev, scale: Math.max(0.02, orig.scale * factor) }));
    } else if (mode === "rotate") {
      const cx = orig.x * s;
      const cy = orig.y * s;
      const ang = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90;
      setT((prev) => ({ ...prev, rot: Math.round(ang) }));
    }
  };

  const onUp = () => (drag.current = null);

  // Composite aplati (sans cadre de sélection), largeur bornée pour l'API IA
  const buildComposite = (maxW) => {
    const s = maxW ? Math.min(1, maxW / natural.w) : 1;
    const W = Math.round(natural.w * s);
    const H = Math.round(natural.h * s);
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    draw(off.getContext("2d"), W, H, s); // s !== view.scale → pas de cadre jaune
    return off;
  };

  // ── Rendu réaliste IA ─────────────────────────────────────────────────────
  const renderRealistic = async () => {
    setRendering(true);
    setRenderError(null);
    setResultUrl(null);
    try {
      // 1024px : résolution de travail de Kontext + reste sous la limite de body Vercel
      const dataUrl = buildComposite(1024).toDataURL("image/png");
      const res = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl, mode: renderMode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Rendu échoué");
      setResultUrl(json.url);
    } catch (e) {
      setRenderError(e.message);
    } finally {
      setRendering(false);
    }
  };

  // ── Export ──────────────────────────────────────────────────────────────
  const exportPng = () => {
    const url = buildComposite().toDataURL("image/png"); // pleine résolution
    const a = document.createElement("a");
    a.href = url;
    a.download = "mockup-ridewear.png";
    a.click();
  };

  const reset = () =>
    setT({ x: natural.w / 2, y: natural.h / 2, scale: (natural.w * 0.25) / (logoImg.current?.naturalWidth || 400), rot: 0, opacity: 1 });

  // ── UI ────────────────────────────────────────────────────────────────
  const S = {
    page: { fontFamily: "system-ui, sans-serif", background: "#0d0d0d", color: "#e8e8e8", minHeight: "100vh", padding: 24 },
    lime: "#C8FF00",
    panel: { background: "#161616", border: "1px solid #262626", borderRadius: 14, padding: 18 },
    label: { fontSize: 12, textTransform: "uppercase", letterSpacing: 1, color: "#888", marginBottom: 8, fontWeight: 600 },
    btn: (primary) => ({
      display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 16px", borderRadius: 10,
      border: primary ? "none" : "1px solid #333", background: primary ? "#C8FF00" : "transparent",
      color: primary ? "#0d0d0d" : "#e8e8e8", fontWeight: 600, cursor: "pointer", fontSize: 14,
    }),
    row: { display: "flex", alignItems: "center", gap: 10, marginBottom: 14 },
    slider: { flex: 1, accentColor: "#C8FF00" },
    val: { width: 42, textAlign: "right", fontSize: 13, color: "#aaa", fontVariantNumeric: "tabular-nums" },
  };

  return (
    <div style={S.page}>
      <div style={{ maxWidth: 1080, margin: "0 auto" }}>
        <header style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: S.lime, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Shirt size={20} color="#0d0d0d" />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Mockup Studio</h1>
            <p style={{ margin: 0, fontSize: 13, color: "#888" }}>Photo de vêtement + logo/brodage → mockup produit</p>
          </div>
        </header>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 20, alignItems: "start" }}>
          {/* Canvas */}
          <div style={S.panel}>
            {!hasGarment ? (
              <label style={{ ...S.btn(false), width: "100%", justifyContent: "center", padding: "60px 0", flexDirection: "column", borderStyle: "dashed" }}>
                <Upload size={28} color="#C8FF00" />
                <span style={{ marginTop: 10 }}>Charger la photo du vêtement</span>
                <span style={{ fontSize: 12, color: "#777", fontWeight: 400 }}>JPG ou PNG, idéalement fond neutre</span>
                <input type="file" accept="image/*" onChange={onGarment} style={{ display: "none" }} />
              </label>
            ) : (
              <div ref={wrapRef} style={{ display: "flex", justifyContent: "center" }}>
                <canvas
                  ref={canvasRef}
                  onMouseDown={onDown}
                  onMouseMove={onMove}
                  onMouseUp={onUp}
                  onMouseLeave={onUp}
                  style={{ maxWidth: "100%", borderRadius: 10, cursor: hasLogo ? "move" : "default", touchAction: "none" }}
                />
              </div>
            )}
          </div>

          {/* Contrôles */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={S.panel}>
              <div style={S.label}>1 · Logo / brodage</div>
              <label style={{ ...S.btn(false), width: "100%", justifyContent: "center" }}>
                <Upload size={16} />
                {hasLogo ? "Remplacer le logo" : "Charger le logo (PNG transparent)"}
                <input type="file" accept="image/*" onChange={onLogo} style={{ display: "none" }} />
              </label>
            </div>

            {hasLogo && (
              <div style={S.panel}>
                <div style={S.label}>2 · Placement</div>
                <div style={{ fontSize: 12, color: "#777", marginBottom: 14, display: "flex", alignItems: "center", gap: 6 }}>
                  <Move size={13} /> Glisse le logo · poignée jaune = taille · point haut = rotation
                </div>

                <div style={S.row}>
                  <span style={{ width: 70, fontSize: 13 }}>Taille</span>
                  <input style={S.slider} type="range" min="2" max="120" value={Math.round(t.scale * 100)}
                    onChange={(e) => setT({ ...t, scale: +e.target.value / 100 })} />
                  <span style={S.val}>{Math.round(t.scale * 100)}%</span>
                </div>
                <div style={S.row}>
                  <span style={{ width: 70, fontSize: 13 }}>Rotation</span>
                  <input style={S.slider} type="range" min="-180" max="180" value={t.rot}
                    onChange={(e) => setT({ ...t, rot: +e.target.value })} />
                  <span style={S.val}>{t.rot}°</span>
                </div>
                <div style={S.row}>
                  <span style={{ width: 70, fontSize: 13 }}>Opacité</span>
                  <input style={S.slider} type="range" min="10" max="100" value={Math.round(t.opacity * 100)}
                    onChange={(e) => setT({ ...t, opacity: +e.target.value / 100 })} />
                  <span style={S.val}>{Math.round(t.opacity * 100)}%</span>
                </div>
              </div>
            )}

            {hasLogo && (
              <div style={S.panel}>
                <div style={S.label}>3 · Intégration au tissu</div>
                <div style={{ ...S.row, marginBottom: 12 }}>
                  <span style={{ width: 70, fontSize: 13 }}>Fusion</span>
                  <select value={blend} onChange={(e) => setBlend(e.target.value)}
                    style={{ flex: 1, background: "#0d0d0d", color: "#e8e8e8", border: "1px solid #333", borderRadius: 8, padding: "8px 10px", fontSize: 13 }}>
                    {BLEND_MODES.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                  </select>
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 14 }}>
                  <input type="checkbox" checked={embroidery} onChange={(e) => setEmbroidery(e.target.checked)}
                    style={{ accentColor: "#C8FF00", width: 16, height: 16 }} />
                  <Sparkles size={15} color="#C8FF00" /> Effet relief broderie
                </label>
              </div>
            )}

            {hasLogo && (
              <div style={{ display: "flex", gap: 10 }}>
                <button style={S.btn(false)} onClick={exportPng}><Download size={16} /> Export PNG</button>
                <button style={S.btn(false)} onClick={reset}><RotateCcw size={16} /> Reset</button>
              </div>
            )}

            {hasLogo && (
              <div style={{ ...S.panel, borderColor: "#3a4a00" }}>
                <div style={S.label}>4 · Rendu réaliste (IA)</div>
                <div style={{ ...S.row, marginBottom: 12 }}>
                  <span style={{ width: 70, fontSize: 13 }}>Type</span>
                  <select value={renderMode} onChange={(e) => setRenderMode(e.target.value)}
                    style={{ flex: 1, background: "#0d0d0d", color: "#e8e8e8", border: "1px solid #333", borderRadius: 8, padding: "8px 10px", fontSize: 13 }}>
                    {RENDER_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </div>
                <button style={{ ...S.btn(true), width: "100%", justifyContent: "center", opacity: rendering ? 0.7 : 1 }}
                  onClick={renderRealistic} disabled={rendering}>
                  {rendering
                    ? <><Loader2 size={16} style={{ animation: "mkspin 1s linear infinite" }} /> Rendu en cours…</>
                    : <><Wand2 size={16} /> Générer le rendu réaliste</>}
                </button>
                <p style={{ fontSize: 11, color: "#666", margin: "10px 0 0" }}>
                  Envoie le composite à FLUX Kontext. Le logo garde sa position exacte et devient une vraie broderie qui suit les plis.
                </p>
                {renderError && (
                  <div style={{ display: "flex", gap: 6, alignItems: "flex-start", marginTop: 10, fontSize: 12, color: "#ff8080" }}>
                    <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} /> {renderError}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Résultat IA */}
        {resultUrl && (
          <div style={{ ...S.panel, marginTop: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div style={S.label}>Rendu réaliste</div>
              <a href={resultUrl} download="mockup-rendu.png" target="_blank" rel="noreferrer" style={{ ...S.btn(true), textDecoration: "none" }}>
                <Download size={16} /> Télécharger
              </a>
            </div>
            <div style={{ display: "flex", justifyContent: "center" }}>
              <img src={resultUrl} alt="Rendu réaliste" style={{ maxWidth: "100%", borderRadius: 10 }} />
            </div>
          </div>
        )}
      </div>
      <style>{spinKeyframes}</style>
    </div>
  );
}
