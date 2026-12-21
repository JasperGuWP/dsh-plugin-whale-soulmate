// 形象与桌宠合并卡(含皮肤目录/预览回落):从 panel-forms 拆出,守住模块行数门禁。
const React = require('react')
const h = React.createElement
const { DEFAULT_SPRITE_URL } = require('./panel-draft.mjs')
const { api } = require('./util.mjs')

function field(key, label, control) {
  return h('label', { key, className: 'sm-panel-field' }, [
    h('span', { key: 'label' }, label),
    control,
  ])
}

/** Bundled static looks — same ids as desktop-pet skins. */
const BUNDLED_LOOKS = [
  {
    id: 'hanfu',
    label: '汉风 · 襦裙',
    preview: '/dsh-soulmate/api/pet/frame?id=pet-idle-01&skin=hanfu',
  },
  {
    id: 'winterboy-chibi',
    label: 'Q版 · 冬装男孩',
    preview: '/dsh-soulmate/api/pet/frame?id=pet-idle-01&skin=winterboy-chibi',
  },
]

/** 皮肤静帧:目录带 preview 就用,否则按 idle 首帧拼 URL(新皮肤无需改前端)。 */
function skinFrameUrl(skin, looks) {
  const id = String(skin || '').trim()
  if (!id) return ''
  const hit = (looks || []).find((item) => item.id === id)
  if (hit && hit.preview) return hit.preview
  return '/dsh-soulmate/api/pet/frame?id=pet-idle-01&skin=' + encodeURIComponent(id)
}

/** 窗口桌宠缺 Electron 时的提示:安装是下载行为,必须用户点按钮同意后才发进首页对话。 */
function WindowPetHint() {
  const [busy, setBusy] = React.useState(false)
  const [note, setNote] = React.useState('')
  const ask = React.useCallback(async () => {
    if (busy) return
    setBusy(true)
    setNote('')
    try {
      const res = await api('pet-electron-install', {})
      if (!res || res.ok === false) setNote((res && res.error) || '请求发送失败')
      else setNote('已请 DSH 在对话里下载安装 Electron（约 100MB）；装到 ~/.dsh/electron 后窗口会自动起来，无需填路径。')
    } catch (err) {
      setNote(err && err.message ? err.message : '请求发送失败')
    } finally {
      setBusy(false)
    }
  }, [busy])
  return h('p', { className: 'sm-panel-muted', style: { margin: '2px 0 0' } }, [
    h('span', { key: 't' }, '桌面独立窗口需要 Electron 运行时（约 100MB 下载），这台电脑上还没有。'),
    h('button', {
      key: 'b', type: 'button', className: 'sm-link', disabled: busy,
      onClick: ask,
    }, busy ? '正在请求…' : '同意并安装 Electron'),
    note ? h('span', { key: 'n', style: { marginLeft: 6, opacity: 0.85 } }, note) : null,
  ])
}

/** 形象 + 桌面小伙伴合并为一张卡:一个预览、一个形象下拉,开关/尺寸/上传都在同一列。 */
function lookPetCard({
  draft, petDraft, patchPet, spriteNote, restoreDefaultSprite,
  selectBundledLook, looks, skinBusy, PetPreview, defaultSpriteUrl, windowStatus,
}) {
  // Dynamic catalog from /api/pet/skins when available; bundled list is the fallback.
  const lookList = (looks && looks.length) ? looks : BUNDLED_LOOKS
  const currentSkin = petDraft.skin || (lookList[0] && lookList[0].id) || 'winterboy-chibi'
  const currentLook = lookList.find((item) => item.id === currentSkin)
  const customSrc = draft.appearance.customSpriteUrl
  const isUpload = !!(draft.appearance.spriteIsUpload && customSrc)
  // 预览/头像跟随当前皮肤:自定义上传图优先;否则皮肤静帧;开启动画时播 idle 视频。
  const skinSrc = skinFrameUrl(currentSkin, lookList)
  const staticSrc = skinSrc || customSrc || defaultSpriteUrl || DEFAULT_SPRITE_URL
  const previewEl = isUpload
    ? h('img', { key: 'preview', className: 'sm-sprite-preview', src: customSrc, alt: '形象' })
    : (petDraft.enabled && PetPreview)
      ? h(PetPreview, { key: 'preview', skin: currentSkin, fallback: staticSrc })
      : h('img', { key: 'preview', className: 'sm-sprite-preview', src: staticSrc, alt: '形象' })
  const skinOptions = lookList.map((s) => h('option', { key: s.id, value: s.id },
    (s.label || s.id) + (s.installed === false ? '（首次下载）' : '')))
  // A saved skin missing from the catalog still renders as a selectable option.
  if (!currentLook) {
    skinOptions.unshift(h('option', { key: currentSkin, value: currentSkin }, currentSkin))
  }
  return h('div', { key: 'lookpet', className: 'sm-panel-card' }, [
    h('h3', { key: 'h', className: 'sm-panel-h3' }, '形象与桌面小伙伴'),
    h('div', { key: 'row', className: 'sm-sprite-row' }, [
      previewEl,
      h('div', { key: 'ops', className: 'sm-sprite-ops sm-pet-ops' }, [
        field('petskin', '已有形象 / 皮肤', h('select', {
          key: 'control', className: 'sm-panel-input',
          value: currentSkin,
          disabled: !!skinBusy,
          onChange: (event) => {
            const id = event.target.value
            const look = lookList.find((item) => item.id === id)
            if (look && selectBundledLook) selectBundledLook(look)
            else patchPet({ skin: id, skinAuto: false, seasonal:false })
          },
        }, skinOptions)),
        currentLook && currentLook.downloadable ? h('button', {
          key: 'redownload', type: 'button', className: 'sm-panel-btn primary',
          disabled: !!skinBusy,
          title: '重新下载「' + (currentLook.label || currentSkin) + '」，通过校验后替换本地缓存',
          onClick: () => selectBundledLook(currentLook, true),
        }, skinBusy === 'refresh' ? '正在下载…' : '重新下载皮肤') : null,
        spriteNote ? h('p', { key: 'status', role: 'status', className: 'sm-panel-muted' }, spriteNote) : null,
        h('label', { key: 'on' }, [
          h('input', {
            key: 'i', type: 'checkbox', checked: !!petDraft.enabled,
            onChange: (event) => patchPet({ enabled: event.target.checked }),
          }),
          h('span', { key: 't' }, '开启动画形象'),
        ]),
        ...Object.entries({seasonal:'自动换装（季节、节日与已设置城市的天气，仅使用本机皮肤）',avoidFullscreen:'全屏应用时隐藏桌宠（Windows）',lowPower:'空闲省电模式',reactToModel:'思考、回复与报错动作'}).map(([key,label])=>
          h('label',{key},h('input',{type:'checkbox',checked:!!petDraft[key],onChange:e=>patchPet({[key]:e.target.checked})}),label)),
        h('label', { key: 'win' }, [
          h('input', {
            key: 'i', type: 'checkbox', checked: !!petDraft.windowEnabled,
            onChange: (event) => patchPet({ windowEnabled: event.target.checked }),
          }),
          h('span', { key: 't' }, '桌面独立窗口（透明置顶，可与页内同时开）'),
        ]),
        petDraft.windowEnabled && windowStatus && windowStatus.available && windowStatus.electronExists === false
          ? h(WindowPetHint, { key: 'win-miss' })
          : null,
        petDraft.windowEnabled ? field('winexe', 'Electron 路径（留空自动找 ~/.dsh/electron）', h('input', {
          key: 'control', className: 'sm-panel-input', type: 'text',
          placeholder: 'C:\\Users\\你\\.dsh\\electron\\electron.exe',
          value: petDraft.windowElectronPath || '',
          onChange: (event) => patchPet({ windowElectronPath: event.target.value }),
        })) : null,
        field('petsize', '尺寸 ' + petDraft.sizePx + ' 像素（高；滚轮也可缩放）', h('input', {
          key: 'control', type: 'range', min: 96, max: 320, step: 4,
          value: Math.min(320, Math.max(96, Number(petDraft.sizePx) || 180)),
          onChange: (event) => patchPet({ sizePx: Number(event.target.value) }),
        })),
        h('button', {
          key: 'restore', type: 'button', className: 'sm-panel-btn',
          disabled: !!skinBusy,
          onClick: () => restoreDefaultSprite(),
        }, '恢复默认'),
        !spriteNote ? h('p', { key: 'tip', className: 'sm-panel-muted' },
          '选已有形象会同步页内头像与桌面小伙伴皮肤。「恢复默认」按性别回到默认静图与皮肤。') : null,
      ]),
    ]),
  ])
}

module.exports = { field, BUNDLED_LOOKS, skinFrameUrl, lookPetCard }
