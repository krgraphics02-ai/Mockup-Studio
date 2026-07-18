# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

RideWear Mockup Studio — a single-page tool for compositing a logo/embroidery onto a garment photo, then optionally sending the flattened composite to FLUX.1 Kontext (via fal.ai) for a photorealistic render (embroidery/print/patch). UI copy and comments are in French.

## Commands

```bash
npm install
cp .env.local.example .env.local   # add your fal.ai key (FAL_KEY)

npm run dev        # vite dev server only, http://localhost:5173 — positioner works, but /api/render will 404
npm run build       # vite build
npm run preview     # preview the production build

npm i -g vercel
vercel dev          # serves front + /api/render together on http://localhost:3000 — needed to test AI render locally
```

There is no test suite or linter configured.

To test the AI render end-to-end, `vercel dev` must be running (it needs `FAL_KEY` in `.env.local`); `vite.config.js` proxies `/api` from :5173 to :3000 as a fallback if running both dev servers in parallel.

## Architecture

Two-part system, split across client and a single serverless function:

- [src/MockupStudio.jsx](src/MockupStudio.jsx) — the entire app is one component (~430 lines): file upload, canvas-based logo transform (drag/resize/rotate via hit-testing in `hitTest`/`onDown`/`onMove`), fabric-integration effects (blend mode, opacity, an "embroidery relief" effect done with two draw passes using shadow + overlay compositing), PNG export, and the UI panel. There is no state management library or routing — everything is local `useState`/`useRef`.
- [api/render.js](api/render.js) — Vercel serverless function. Receives a flattened composite (data URI) from the canvas, picks a prompt from the `PROMPTS` map based on `mode` (`broderie` / `print` / `patch`), and calls `fal.run/fal-ai/flux-pro/kontext`. `FAL_KEY` lives only here — never sent to the client.

Key mechanic: the logo transform `t` (`x`, `y`, `scale`, `rot`, `opacity`) is stored in **full-resolution garment photo coordinates**, not screen/display coordinates. The `draw()` function is shared between the on-screen canvas (at `view.scale`, with a yellow selection frame drawn only when `scale === view.scale`) and the offscreen export/AI composite (`buildComposite()`, at natural resolution or capped to 1024px for the AI call, without the selection frame). Any change to how the logo is rendered must go through `draw()` so both paths stay in sync.

Editing prompts: the `PROMPTS` object in [api/render.js](api/render.js:15) is the only place render-quality tuning happens (one prompt per garment-marking type).

## Deployment

Deploys to Vercel; `api/render.js` is auto-detected as a serverless function. Requires the `FAL_KEY` env var to be set in the Vercel dashboard (Settings → Environment Variables).
