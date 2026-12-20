import { describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/components/image-cost-confirm', () => ({ requestImageGenerationOptions: vi.fn() }))

import { CharImagesPanel } from '@/components/episode/char-images-panel'
import { SceneImagesPanel } from '@/components/episode/scene-images-panel'
import { PropImagesPanel } from '@/components/episode/prop-images-panel'
import { BibleEstablishedNote, BibleLegacyNotice, BibleSyncHint } from '@/components/episode/bible-card-ui'

const charBase = {
  id: 'c1', name: '阿珍', role: 'protagonist', appearance: '长黑发，米色长裙', personality: '', voiceStyle: '温柔',
  sheetImageUrl: null, imageUrl: null, frontImageUrl: null, sideImageUrl: null, backImageUrl: null,
  lockedReferenceImage: null, bible: '{}', bibleVersion: 0,
}
const renderChar = (char: Record<string, unknown>) => renderToStaticMarkup(React.createElement(CharImagesPanel, {
  dramaId: 'd1', episodeId: 'e1', aiLoading: false, generatingCharImg: null, batchProgress: null,
  uploadingField: null, copiedField: null, handleGenerateCharSheet: async () => {},
  handleGenerateCharImage: async () => {}, handleUpload: async () => {}, handleCopy: async () => {},
  characters: [char] as never[],
}))

const sceneBase = {
  id: 's1', dramaId: 'd1', location: '老茶馆', timeOfDay: '黄昏', description: '临街老茶馆',
  prompt: '', imageUrl: null, lockedReferenceImage: null, styleLock: false, bible: '{}', bibleVersion: 0,
}
const renderScene = (scene: Record<string, unknown>) => renderToStaticMarkup(React.createElement(SceneImagesPanel, {
  dramaId: 'd1', scenes: [scene] as never[], aiLoading: false, generatingSceneImg: null, batchProgress: null,
  uploadingField: null, copiedField: null, handleGenerateSceneImage: async () => {},
  handleUpload: async () => {}, handleCopy: async () => {}, onRefresh: async () => {},
}))

const propBase = {
  id: 'p1', dramaId: 'd1', name: '古董怀表', category: '信物', description: '黄铜怀表',
  imagePrompt: null, imageUrl: null, sheetImageUrl: null, lockedReferenceImage: null,
  styleLock: false, bible: '{}', bibleVersion: 0, assetId: null, createdAt: '', updatedAt: '',
}
const renderProp = (prop: Record<string, unknown>) => renderToStaticMarkup(React.createElement(PropImagesPanel, {
  props: [prop] as never[], aiLoading: false, uploadingField: null,
  handleUpload: async () => {}, onRefresh: async () => {}, dramaId: 'd1', episodeId: 'e1',
}))

describe('bible card presentation（三类卡一致）', () => {
  it('legacy character: 存量提示 + 生成圣经按钮，不自动跑、不显示空字段', () => {
    const html = renderChar(charBase)
    expect(html).toContain('存量角色暂无圣经')
    expect(html).toContain('>生成圣经<')
    expect(html).toContain('不会自动生成')
    expect(html).not.toContain('尚未建立')
    expect(html).not.toContain('一键补全圣经')
    expect(html).not.toContain('>身份定位</label>')
    expect(html).toContain('新增角色')
  })

  it('character with bible: structured fields shown directly, editable, version visible', () => {
    const html = renderChar({
      ...charBase, bibleVersion: 2,
      bible: JSON.stringify({
        identity: '28岁女侦探', face: '鹅蛋脸左眉小痣', hair: '黑色齐肩直发', body: '高挑挺拔',
        wardrobe: '墨绿风衣', materials: '哑光皮革', palette: '墨绿配米白', performance: '冷静克制',
        anchorWords: ['银框眼镜', '墨绿风衣', '左眉小痣'], taboos: '不戴帽子', voice: '清冷女声',
      }),
    })
    expect(html).toContain('身份定位')
    expect(html).toContain('28岁女侦探')
    expect(html).toContain('锚点词')
    expect(html).toContain('银框眼镜')
    expect(html).toContain('保存圣经')
    expect(html).toContain('逐字段微调')
    expect(html).toContain('v2')
    expect(html).not.toContain('存量角色暂无圣经')
    expect(html).not.toContain('一键补全圣经')
  })

  it('legacy scene: 存量提示 + 生成圣经按钮 + 新增场景入口', () => {
    const html = renderScene(sceneBase)
    expect(html).toContain('存量场景暂无圣经')
    expect(html).toContain('>生成圣经<')
    expect(html).not.toContain('尚未建立')
    expect(html).not.toContain('一键补全圣经')
    expect(html).not.toContain('>空间布局</label>')
    expect(html).toContain('新增场景')
  })

  it('scene with bible: structured fields shown directly, editable, version visible', () => {
    const html = renderScene({
      ...sceneBase, bibleVersion: 3,
      bible: JSON.stringify({
        space: '狭长临街铺面', setDressing: '八仙桌长条凳', materials: '青石板斑驳砖墙',
        timeLight: '黄昏斜光', colorTemp: '暖黄3200K', mood: '怀旧压抑', lens: '广角纵深', taboos: '无现代招牌',
      }),
    })
    expect(html).toContain('空间布局')
    expect(html).toContain('狭长临街铺面')
    expect(html).toContain('保存圣经')
    expect(html).toContain('逐字段微调')
    expect(html).toContain('v3')
    expect(html).not.toContain('存量场景暂无圣经')
    expect(html).not.toContain('一键补全圣经')
  })

  it('legacy prop: 存量提示 + 生成圣经按钮 + 新增道具入口', () => {
    const html = renderProp(propBase)
    expect(html).toContain('存量道具暂无圣经')
    expect(html).toContain('>生成圣经<')
    expect(html).not.toContain('尚未建立')
    expect(html).not.toContain('一键补全圣经')
    expect(html).toContain('新增道具')
  })

  it('prop with bible: structured fields shown directly, editable, version visible', () => {
    const html = renderProp({
      ...propBase, bibleVersion: 2,
      bible: JSON.stringify({
        type: '民国黄铜怀表', materials: '黄铜表壳玻璃表蒙', scale: '掌心大小五厘米',
        palette: '做旧黄铜金配深棕', eraWear: '边缘氧化发暗', signatureDetails: '表盖刻梅花纹', taboos: '不得出现电子屏幕',
      }),
    })
    expect(html).toContain('民国黄铜怀表')
    expect(html).toContain('标志细节')
    expect(html).toContain('保存圣经')
    expect(html).toContain('逐字段微调')
    expect(html).toContain('v2')
    expect(html).not.toContain('存量道具暂无圣经')
    expect(html).not.toContain('一键补全圣经')
  })
})

describe('bible legacy notice confirm step', () => {
  const noop = () => {}
  it('before click: only 生成圣经 entry, no confirm yet', () => {
    const html = renderToStaticMarkup(React.createElement(BibleLegacyNotice, {
      kindLabel: '角色', fieldsHint: '面部、发型、服装与锚点词',
      confirming: false, completing: false, disabled: false,
      onRequest: noop, onConfirm: noop, onCancel: noop,
    }))
    expect(html).toContain('存量角色暂无圣经')
    expect(html).toContain('>生成圣经<')
    expect(html).not.toContain('确认生成')
  })

  it('after click: explicit confirm/cancel before any AI run', () => {
    const html = renderToStaticMarkup(React.createElement(BibleLegacyNotice, {
      kindLabel: '场景', fieldsHint: '空间布局、陈设与光线',
      confirming: true, completing: false, disabled: false,
      onRequest: noop, onConfirm: noop, onCancel: noop,
    }))
    expect(html).toContain('确认生成')
    expect(html).toContain('取消')
    expect(html).toContain('基于现有描述')
  })
})

describe('new asset form bible sync hint', () => {
  it('with description: hints bible is generated together with description', () => {
    for (const kindLabel of ['角色', '场景', '道具']) {
      const html = renderToStaticMarkup(React.createElement(BibleSyncHint, {
        kindLabel, hasDescription: true,
      }))
      expect(html).toContain(`将同步生成${kindLabel}圣经`)
      expect(html).toContain('创建后直接展示')
      expect(html).toContain('逐字段微调')
    }
  })

  it('without description: prompts to fill description first', () => {
    const html = renderToStaticMarkup(React.createElement(BibleSyncHint, {
      kindLabel: '角色', hasDescription: false,
    }))
    expect(html).toContain('填写描述后')
    expect(html).toContain('同步生成角色圣经')
  })
})

describe('bible version / stale note', () => {
  it('shows current version, dirty warning and stale warning', () => {
    const html = renderToStaticMarkup(React.createElement(BibleEstablishedNote, {
      version: 4, dirty: true, stale: true,
    }))
    expect(html).toContain('当前 v4')
    expect(html).toContain('有未保存微调')
    expect(html).toContain('圣经已更新至 v4')
    expect(html).toContain('已有设定图建议重新生成')
  })
})
