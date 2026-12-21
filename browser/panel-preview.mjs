// Small presentational pieces of the persona workshop page, split out of
// panel.mjs to keep every browser module under the 600-line ceiling.
const React = require('react')
const h = React.createElement
const { api } = require('./util.mjs')

// DeepSeek brand whale (same geometry as harness `FISH_LOGO_PATH` / cover mark),
// remapped into a square 24×24 so the sidebar rail stays optically even with
// neighbouring outline icons. Filled `currentColor` follows light/dark theme.
const {DEEPSEEK_WHALE_PATH}=require('./neuron/mark.mjs')

/** The sidebar glyph: DeepSeek whale mark in `currentColor`. */
function SoulmatePanelIcon(props) {
  const size = Number(props && props.size) || 18
  return h('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'currentColor',
    'aria-hidden': 'true',
  }, [
    h('path', { key: 'whale', d: DEEPSEEK_WHALE_PATH }),
  ])
}

/** Live preview of the bundled skin (settings → identity tab). Prefer idle video when shipped. */
function PetPreview(props) {
  const [url, setUrl] = React.useState(props.fallback || '')
  const [kind, setKind] = React.useState('img')
  const [frames, setFrames] = React.useState([])
  const [failed, setFailed] = React.useState(false)
  // The preview must show the pack the widget will actually play, so it follows the
  // draft's skin instead of always fetching the server default.
  const skin = props.skin || 'winterboy-chibi'
  React.useEffect(() => {
    let alive = true
    let timer = 0
    setUrl(props.fallback || '')
    setKind('img')
    setFrames([])
    setFailed(false)
    api('pet/manifest?skin=' + encodeURIComponent(skin)).then((m) => {
      if (!alive || !m || m.ok === false) return
      const videos = m.videoUrls || {}
      const videoSrc = videos.idle || Object.values(videos).find(Boolean) || null
      const frameUrls = Object.keys(m.frameUrls || {}).sort().map((id) => m.frameUrls[id])
      setFrames(frameUrls)
      if (videoSrc) {
        setKind('video')
        setUrl(videoSrc)
        return
      }
      if (!frameUrls.length) return
      let idx = 0
      setKind('img')
      setUrl(frameUrls[0])
      timer = setInterval(() => { idx = (idx + 1) % frameUrls.length; setUrl(frameUrls[idx]) }, 850)
    }).catch(() => {
      if (alive) setFailed(true)
    })
    return () => { alive = false; clearInterval(timer) }
  }, [skin, props.fallback])
  if (kind === 'video' && url) {
    return h('video', {
      className: 'sm-sprite-preview',
      src: url,
      muted: true,
      autoPlay: true,
      loop: true,
      playsInline: true,
      'aria-label': '桌面宠物预览',
      onError: () => {
        setKind('img')
        setUrl(frames[0] || props.fallback || '')
        if (!frames[0] && !props.fallback) setFailed(true)
      },
    })
  }
  if (!url) {
    return h('div', {
      className: 'sm-sprite-preview empty',
      role: 'img',
      'aria-label': failed ? '皮肤预览加载失败' : '正在加载皮肤预览',
    }, failed ? '预览加载失败' : '加载中…')
  }
  return h('img', {
    className: 'sm-sprite-preview',
    src: url,
    alt: '桌面宠物预览',
    onError: () => {
      if (url !== props.fallback && props.fallback) setUrl(props.fallback)
      else setFailed(true)
    },
  })
}

module.exports = { SoulmatePanelIcon, PetPreview }
