// 设置页头部的自更新徽章:常驻显示当前版本+「检查更新」按钮(POST update-check 立即探测三渠道),
// 定时拉 update-status(本地 tgz / npm / GitHub Releases)兜底;有新包显示「更新到 x · 来源」,
// 点击走 self-update(远程包下载校验后 pnpm add),装完显示「重启生效」。
const React = require('react')
const h = React.createElement
const { api } = require('./util.mjs')

const CHANNEL_LABELS = { local: '本地包', npm: 'npm', github: 'GitHub Release' }

function UpdateBadge() {
  const [st, setSt] = React.useState(null)
  const [busy, setBusy] = React.useState(false)
  const [checking, setChecking] = React.useState(false)
  const [rerr, setRerr] = React.useState('')
  const [note, setNote] = React.useState('')
  function load() {
    return api('update-status').then((s) => {
      if (s && s.ok !== false) setSt(s)
      else setNote('无法读取更新状态，请重新检查')
    }).catch(() => setNote('无法读取更新状态，请重新检查'))
  }
  React.useEffect(() => {
    load()
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [])
  function doCheck() {
    if (checking || busy) return
    setChecking(true)
    setNote('')
    return api('update-check', {}).then((s) => {
      setChecking(false)
      if (s && s.ok !== false) {
        setSt(s)
        const failed = Object.keys(s.channelErrors || {}).map(k => CHANNEL_LABELS[k] || k)
        if (failed.length) setNote(failed.join('、') + ' 暂不可用')
        else if (s.phase === 'installed') setNote('已安装，请先重启')
        else if (!s.available && s.phase === 'idle') setNote(s.latest ? '已是最新' : '无可用更新来源')
      } else {
        setNote('检查失败:' + ((s && s.error) || '未知'))
      }
    }).catch(() => { setChecking(false); setNote('检查失败') })
  }
  function doUpdate() {
    if (busy || checking) return
    setBusy(true)
    setNote('')
    return api('self-update', {}).then((result) => {
      if (result?.ok && result.needRestart) setSt({ ...st, current: result.version, phase: 'installed', available: false })
      if (result?.ok || result?.error === 'busy') return load()
      else setSt({ ...st, phase: 'error', error: result?.error || '安装未返回结果' })
    }).catch(() => setSt({ ...st, phase: 'error', error: '请求中断，请重新检查版本' })).finally(() => setBusy(false))
  }
  function doRestart() {
    api('self-restart', {}).then((r) => {
      if (r && r.ok === false) setRerr(r.error || 'restart failed')
    }).catch(() => setRerr('restart request failed'))
  }
  const versionText = st && st.current ? `v${st.current}` : 'soulmate'
  const checkBtn = h('button', {
    key: 'chk', type: 'button', className: 'sm-panel-btn', onClick: doCheck, disabled: checking || busy || st?.phase === 'installing',
    title: '立即检查 本地包 / npm / GitHub Release 三渠道',
  }, checking ? '检查中…' : '检查更新')
  const versionSpan = h('span', { key: 'v', className: 'sm-panel-muted', style: { fontSize: 12 } }, versionText)
  const noteSpan = note ? h('span', { key: 'n', className: 'sm-panel-muted', style: { fontSize: 12 } }, note) : null
  if (st && st.phase === 'installed') {
    return h('div', { key: 'upd', className: 'sm-panel-update' }, [
      versionSpan,
      h('span', { key: 't', className: 'sm-panel-muted' }, note || '重启生效'),
      h('button', { key: 'b', type: 'button', className: 'sm-panel-btn primary', onClick: doRestart }, '重启'),
      rerr ? h('span', { key: 'e', className: 'sm-panel-muted' }, '重启失败:' + rerr) : null,
      checkBtn,
    ])
  }
  if (st?.phase === 'installing') return h('div', { className: 'sm-panel-update' }, [versionSpan, '安装中…'])
  if (st && st.phase === 'error') {
    return h('div', { key: 'upd', className: 'sm-panel-update' }, [
      versionSpan,
      h('span', { key: 't', className: 'sm-panel-muted' }, '更新失败：' + (st.error || '未知')),
      h('button', { key: 'b', type: 'button', className: 'sm-panel-btn', onClick: doUpdate, disabled: busy || checking }, busy ? '安装中…' : '重试'),
      checkBtn, noteSpan,
    ])
  }
  if (st && st.available) {
    const via = CHANNEL_LABELS[st.channel] || st.channel || ''
    return h('div', { key: 'upd', className: 'sm-panel-update' }, [
      versionSpan,
      h('button', {
        key: 'b', type: 'button', className: 'sm-panel-btn primary', onClick: doUpdate, disabled: busy || checking,
        title: via ? `更新来源：${via}${st.channel !== 'local' ? '（下载后先校验再安装）' : ''}` : '',
      }, busy ? (st.channel === 'local' ? '安装中…' : '下载安装中…') : `更新到 ${st.latest}`),
      noteSpan,
      via ? h('span', { key: 'via', className: 'sm-panel-muted', style: { fontSize: 12 } }, `来源 ${via}`) : null,
      checkBtn,
    ])
  }
  return h('div', { key: 'upd', className: 'sm-panel-update' }, [versionSpan, checkBtn, noteSpan])
}

module.exports = { UpdateBadge }