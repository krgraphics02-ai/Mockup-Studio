# RideWear · Mockup Studio

Outil de mockup produit : photo de vêtement + logo/brodage → placement précis + rendu réaliste IA.

## Ce que ça fait

1. **Positionneur** (gratuit, tout côté client) : tu charges la photo du vêtement et ton logo (PNG transparent), tu le glisses, redimensionnes, pivotes. Réglages d'intégration au tissu (opacité, mode de fusion, effet relief broderie). Export PNG pleine résolution.
2. **Rendu réaliste IA** : envoie le composite aplati à FLUX.1 Kontext (via une serverless Vercel). Le logo garde sa position exacte et devient une vraie broderie / print / patch qui épouse les plis et la lumière. ~0,04 $ par rendu.

## Lancer en local

```bash
npm install
cp .env.local.example .env.local   # puis mets ta clé fal.ai dedans
```

Le positionneur seul tourne avec :

```bash
npm run dev            # http://localhost:5173
```

Pour tester **le rendu IA** en local, il faut servir aussi la serverless. Deux options :

```bash
# Option A — tout sur un port (recommandé)
npm i -g vercel
vercel dev             # sert front + /api/render sur http://localhost:3000

# Option B — les deux en parallèle
vercel dev             # port 3000 (serverless)
npm run dev            # port 5173, proxy /api → 3000 (déjà configuré dans vite.config.js)
```

## Déployer sur Vercel

```bash
vercel                 # premier déploiement
```

Puis dans le dashboard Vercel → **Settings → Environment Variables** :

| Nom       | Valeur                       |
| --------- | ---------------------------- |
| `FAL_KEY` | ta clé fal.ai (fal-xxxx…)    |

Redéploie. C'est tout — Vercel détecte `api/render.js` automatiquement comme fonction serverless.

## Clé fal.ai

Crée un compte sur https://fal.ai → https://fal.ai/dashboard/keys.
La clé reste **côté serveur uniquement** (dans la serverless), jamais exposée au navigateur.

## Structure

```
api/render.js        serverless : composite → FLUX Kontext → image réaliste
src/MockupStudio.jsx composant unique (positionneur + UI rendu IA)
src/main.jsx         point d'entrée React
vite.config.js       config + proxy /api pour le dev
```

## Passer en mode vendable (plus tard)

Le positionneur reste gratuit ; le rendu IA est le premium.

- **Auth + quota** : Supabase (comme ProofKit). Compte le nombre de rendus par user.
- **Paywall** : Stripe. Le bouton « Générer le rendu réaliste » vérifie le quota / l'abonnement avant d'appeler `/api/render`.
- **Marge** : rendu ≈ 0,04 $ de coût. À 0,50 € facturé côté client → ~90 % de marge.

## Personnaliser les prompts IA

Dans `api/render.js`, l'objet `PROMPTS` contient un preset par type de marquage
(broderie / print / patch). Tu peux les affiner selon tes résultats.
