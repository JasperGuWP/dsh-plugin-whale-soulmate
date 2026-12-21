const React = require('react')
const { api } = require('./util.mjs')
const { mountSky } = require('./neuron/index.mjs')

function NeuronOverlay({ open, onClose, until }) {
  const host = React.useRef(null)
  const closing = React.useRef(onClose)
  closing.current = onClose
  React.useEffect(() => {
    if (!open || !host.current) return
    return mountSky(host.current,{
      api, until, close:()=>closing.current(),
      openWindow:cutoff=>api('neuron-window/open',{until:cutoff})
    })
  },[open,until])
  return open ? React.createElement('div',{ref:host,className:'sm-sky-overlay',role:'dialog','aria-label':'记忆星海'}) : null
}
module.exports = { NeuronOverlay }
