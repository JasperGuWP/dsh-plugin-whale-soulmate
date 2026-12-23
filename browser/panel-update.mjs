// 设置页头部的自更新徽章:常驻显示当前版本+「检查更新」按钮(POST update-check 立即探测三渠道),
// 定时拉 update-status(本地 tgz / npm / GitHub Releases)兜底;有新包显示「更新到 x · 来源」,
// 点击走 self-update(远程包下载校验后 pnpm add),装完显示「重启生效」。
const React = require('react')
const h = React.createElement
const { api } = require('./util.mjs')

const CHANNEL_LABELS = { local: '本地包', npmmirror:'npmmirror', tencent:'腾讯云', npm: 'npm', github: 'GitHub Release' }

const MODES = {auto:'自动 · 官方优先', official:'仅官方 · npm + GitHub', npm:'npm 官方', npmmirror:'国内 · npmmirror', tencent:'国内 · 腾讯云', github:'GitHub Release'}
const RELEASE = 'https://github.com/JasperGuWP/dsh-plugin-whale-soulmate/releases/latest'
function UpdateOptions({st,busy,locked,refresh,replace,clear,restart,restarting,restartError}) {
  const dialog = React.useRef(null)
  const [working,setWorking] = React.useState('')
  const [report,setReport] = React.useState(null)
  const [file,setFile] = React.useState(null)
  const [method,setMethod] = React.useState('pnpm')
  const [message,setMessage] = React.useState('')
  const installing = st?.phase === 'installing' || busy
  const pending = st?.phase === 'installed'
  const disabled = locked || !!working || installing
  const readOnly = disabled || pending
  const registry = {npm:'https://registry.npmjs.org',npmmirror:'https://registry.npmmirror.com',tencent:'https://mirrors.cloud.tencent.com/npm'}[st?.mode]
  const command = 'dsh plugin --profile desktop add dsh-plugin-whale-soulmate@latest'+(registry?' --registry '+registry:'')
  const btn = (label,click,primary=false,blocked=readOnly) => h('button',{type:'button',className:'sm-panel-btn'+(primary?' primary':''),disabled:blocked,onClick:click},label)
  const row = (...children) => h('div',{className:'sm-up-row'},...children)
  async function run(path,body={},label='处理中…') {
    if(disabled || (pending && path!=='update-diagnose'))return
    setWorking(label);setMessage('')
    try {
      const result=await api(path,body)
      if(!result?.ok){setMessage(result?.error||'操作失败');return}
      if(path==='update-source'){replace(result);clear();setMessage('已保存并重新检查')}
      if(path==='update-diagnose')setReport(result)
      if(path==='update-import')setFile(result.cancelled?null:result)
      if(result.needRestart){setFile(null);await refresh();dialog.current?.close()}
    } finally {setWorking('')}
  }
  function cancel(){
    if(file){setFile(null);void api('update-cancel',{})}
  }
  const copy=async()=>{
    try{await navigator.clipboard.writeText(command);setMessage('命令已复制，请在终端执行后重启 DSH')}
    catch{setMessage('请手动复制上方命令')}
  }
  return h(React.Fragment,null,
    btn('更新选项',()=>dialog.current?.showModal(),false,false),
    h('dialog',{ref:dialog,className:'sm-up-dialog','aria-label':'更新选项',onCancel:e=>{if(working)e.preventDefault()},onClose:cancel},
      row(h('strong',null,'更新选项'),btn('关闭',()=>dialog.current.close(),false,!!working)),
      h('label',null,'更新来源',h('select',{value:st?.mode||'auto',disabled:readOnly||!!file,onChange:e=>run('update-source',{mode:e.target.value},'正在切换来源…')},
        Object.entries(MODES).map(([id,name])=>h('option',{key:id,value:id},name)))),
      h('small',null,st?.enabled===false?'更新检测已关闭，可使用本地包或命令安装。':st?.mode&&st.mode!=='auto'?'已固定更新来源。镜像可能延迟同步，切换来源后自动检查。':'优先检查 npm 和 GitHub，npm 不可用时尝试国内镜像。仅影响本插件。'),
      row(btn('网络诊断',()=>run('update-diagnose',{},'正在检测四个来源…'),false,disabled),h('small',null,'测试版本查询，不下载文件')),
      report&&h('div',{className:'sm-up-report'},
        Object.keys(report.timings).sort().map(k=>h('div',{key:k},h('span',null,CHANNEL_LABELS[k]),h('span',null,report.errors[k]||'v'+report.versions[k]),h('span',null,report.timings[k]+' ms'))),
        h('small',null,(report.inProfile?'已安装到配置目录':'源码副本')+' · '+(report.runtime?'Node 和 pnpm 可用':'缺少安装环境')+' · '+(report.enabled?'检测开启':'检测关闭'))),
      h('hr'),
      row(h('strong',null,'安装方式'),h('select',{'aria-label':'安装方式',disabled:readOnly,value:method,onChange:e=>setMethod(e.target.value)},
        h('option',{value:'pnpm'},'插件内安装'),st?.canUseDsh&&h('option',{value:'dsh'},'DSH CLI 安装'))),
      pending ? h('small',null,'已安装 v'+st.current+'，请重启 DSH 后再更新。') : installing ? h('small',null,'正在安装，请稍候。') : !st?.available&&!file&&h('small',null,st?.latest?'当前 v'+st.current+' · 来源最新 v'+st.latest+'，无需升级':'未检测到可安装的新版本'),
      !pending&&!installing&&st?.available&&!file&&btn('安装 '+st.latest+' · '+(CHANNEL_LABELS[st.channel]||st.channel),()=>run('self-update',{method},'正在下载并安装…'),true),
      row(h('a',{href:RELEASE,target:'_blank',rel:'noopener noreferrer'},'下载 Release 包 ↗'),btn('导入 .tgz',()=>run('update-import',{},'请在系统窗口选择文件…'))),
      !pending&&!installing&&file&&h('div',{className:'sm-up-report'},h('strong',null,'Soulmate v'+file.version),h('code',null,'SHA-256 '+file.digest),
        h('small',null,'仅安装可信来源的包。请核对摘要，5 分钟内确认。'),
        row(btn('取消',cancel),btn('确认安装',()=>run('update-confirm',{token:file.token,method},'正在安装…'),true))),
      h('details',null,h('summary',null,'手动使用 DSH 命令'),h('code',null,command),btn('复制命令',copy,false,false)),
      st?.canUseDsh&&btn(restarting?'正在重启…':'重启 DSH',()=>{if(window.confirm('重启 DSH 将中断当前会话，确认重启？'))restart()},false,disabled),
      h('small',{role:'status'},restartError||working||message||'安装后需重启 DSH 生效。')
    ))
}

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
  const [restarting,setRestarting] = React.useState(false)
  React.useEffect(()=>{
    if(!restarting)return
    const t=setTimeout(()=>{
      setRestarting(false)
      setRerr('未确认重启，请手动退出并重新打开 DSH')
    },25000)
    return ()=>clearTimeout(t)
  },[restarting])
  async function doRestart() {
    if(restarting)return
    setRerr('')
    setRestarting(true)
    try{
      const r=await api('self-restart', {})
      if(!r?.ok)throw Error(r?.error||'未收到确认')
    }catch(err){
      setRestarting(false)
      setRerr(err.message||'重启请求失败')
    }
  }
  const versionText = st && st.current ? `v${st.current}` : 'soulmate'
  const checkBtn = h('button', {
    key: 'chk', type: 'button', className: 'sm-panel-btn', onClick: doCheck, disabled: checking || busy || restarting || st?.phase === 'installing',
    title: '立即检查选定的更新来源',
  }, checking ? '检查中…' : '检查更新')
  const options = h(UpdateOptions,{key:'opts',st,busy,locked:checking||restarting,restart:doRestart,restarting,restartError:rerr,refresh:load,replace:setSt,clear:()=>setNote('')})
  const versionSpan = h('span', { key: 'v', className: 'sm-panel-muted', style: { fontSize: 12 } }, versionText)
  const noteSpan = note ? h('span', { key: 'n', className: 'sm-panel-muted', style: { fontSize: 12 } }, note) : null
  const badge = (...items) => h('div', { key: 'upd', className: 'sm-panel-update' }, [versionSpan, ...items, options])
  if (st && st.phase === 'installed') {
    return badge(
      h('span', { key: 't', className: 'sm-panel-muted' }, note || '重启生效'),
      h('button', { key: 'b', type: 'button', className: 'sm-panel-btn primary', onClick: doRestart, disabled:restarting || busy || checking }, restarting?'正在重启…':'重启'),
      rerr ? h('span', { key: 'e', className: 'sm-panel-muted' }, '重启失败:' + rerr) : null,
      checkBtn,
    )
  }
  if (st?.phase === 'installing') return badge('安装中…')
  if (st && st.phase === 'error') {
    return badge(
      h('span', { key: 't', className: 'sm-panel-muted' }, '更新失败：' + (st.error || '未知')),
      h('button', { key: 'b', type: 'button', className: 'sm-panel-btn', onClick: doUpdate, disabled: busy || checking || restarting }, busy ? '安装中…' : '重试'),
      checkBtn, noteSpan,
    )
  }
  if (st && st.available) {
    const via = CHANNEL_LABELS[st.channel] || st.channel || ''
    return badge(
      h('button', {
        key: 'b', type: 'button', className: 'sm-panel-btn primary', onClick: doUpdate, disabled: busy || checking || restarting,
        title: via ? `更新来源：${via}${st.channel !== 'local' ? '（下载后先校验再安装）' : ''}` : '',
      }, busy ? (st.channel === 'local' ? '安装中…' : '下载安装中…') : `更新到 ${st.latest}`),
      noteSpan,
      via ? h('span', { key: 'via', className: 'sm-panel-muted', style: { fontSize: 12 } }, `来源 ${via}`) : null,
      checkBtn,
    )
  }
  return badge(checkBtn, noteSpan)
}

module.exports = { UpdateBadge }