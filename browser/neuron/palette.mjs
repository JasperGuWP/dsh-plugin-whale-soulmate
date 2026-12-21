// Memory star-sea palette — one cool night ink, one warm vault accent.
// Mystery comes from darkness and negative space, never from neon.
const SKY_TOP = '#080821'
const SKY_BOTTOM = '#15245d'
const BAND_CORE = 'rgba(121,142,255,0.13)'
const BAND_EDGE = 'rgba(140,170,255,0.028)'
const NEBULA_A = 'rgba(128,70,235,0.24)'
const NEBULA_B = 'rgba(59,149,255,0.19)'
const VIGNETTE = 'rgba(6,3,25,0.48)'

/** Star tint per memory kind: cool blues, gold vault, dim violet for shielded. */
const NODE_TINT = {
  fact_neuron: [108, 168, 255],
  wiki_star: [255, 213, 148],
  episode_crystal: [92, 239, 252],
  session_star: [255, 179, 71], // warm orange #ffb347 — chat-session episodes
  transcript_star: [195, 153, 255],
  milestone_spark: [255, 140, 188],
  memento_relic: [96, 243, 187],
  remote_cloud: [199, 227, 255],
  remote_capability: [242, 164, 100],
  private_shielded: [146, 128, 214],
}
const NODE_FALLBACK = [172, 202, 255]
function nodeTint(kind) {
  return NODE_TINT[kind] || NODE_FALLBACK
}

module.exports = {
  SKY_TOP, SKY_BOTTOM, BAND_CORE, BAND_EDGE, NEBULA_A, NEBULA_B, VIGNETTE,
  NODE_TINT, NODE_FALLBACK, nodeTint,
}
