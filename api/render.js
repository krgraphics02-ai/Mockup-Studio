// api/render.js — Vercel Serverless Function
// Reçoit le composite aplati (vêtement + logo placé) depuis le canvas,
// et demande à FLUX.1 Kontext de transformer le logo plat en broderie/print
// réaliste qui épouse les plis et la lumière du tissu.
//
// ENV requise sur Vercel :  FAL_KEY = ta clé fal.ai
// La clé n'est JAMAIS exposée au front — tout passe par cette fonction.

export const config = {
  maxDuration: 60, // Kontext pro ~5s, mais on laisse de la marge (plan Pro).
                   // Sur le plan Hobby, la limite est 10s : en général suffisant.
};

// Presets de rendu selon le type de marquage
const PROMPTS = {
  broderie:
    "Transform the overlaid logo into realistic stitched embroidery integrated into the garment fabric. " +
    "Follow the exact folds, wrinkles, shadows and lighting of the fabric. Add subtle raised thread texture " +
    "and stitch detail. Keep the logo's exact position, size, shape and colors. Do not move or redraw it. " +
    "Photorealistic product photo, seamless integration, no flat sticker look.",
  print:
    "Transform the overlaid logo into a realistic screen print integrated into the garment fabric. " +
    "Follow the exact folds, wrinkles, shadows and lighting. Slightly matte ink texture that bends with the fabric. " +
    "Keep the logo's exact position, size, shape and colors. Do not move or redraw it. Photorealistic product photo.",
  patch:
    "Transform the overlaid logo into a realistic embroidered patch sewn onto the garment. " +
    "Add stitched border and slight raised edge with shadow. Follow the fabric's folds and lighting. " +
    "Keep the exact position, size, shape and colors. Photorealistic product photo.",
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const FAL_KEY = process.env.FAL_KEY;
  if (!FAL_KEY) {
    return res.status(500).json({ error: "FAL_KEY manquante côté serveur" });
  }

  try {
    const { image, mode = "broderie" } = req.body || {};
    if (!image || !image.startsWith("data:image")) {
      return res.status(400).json({ error: "Composite image (data URI) manquant" });
    }

    const prompt = PROMPTS[mode] || PROMPTS.broderie;

    // Endpoint synchrone de fal — renvoie directement le résultat.
    // fal accepte une data URI base64 comme image_url.
    const r = await fetch("https://fal.run/fal-ai/flux-pro/kontext", {
      method: "POST",
      headers: {
        Authorization: `Key ${FAL_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt,
        image_url: image,
        guidance_scale: 3.5,      // fidélité au prompt
        output_format: "png",
        num_images: 1,
        safety_tolerance: "2",
      }),
    });

    if (!r.ok) {
      const detail = await r.text();
      return res.status(502).json({ error: "Erreur fal.ai", detail });
    }

    const data = await r.json();
    const url = data?.images?.[0]?.url;
    if (!url) {
      return res.status(502).json({ error: "Pas d'image renvoyée", detail: data });
    }

    return res.status(200).json({ url });
  } catch (e) {
    return res.status(500).json({ error: "Rendu échoué", detail: String(e) });
  }
}
