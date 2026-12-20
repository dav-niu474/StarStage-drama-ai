import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// 圣经随描述一起生成：提取漏填自动补全 / 手动新建同步生成 / 失败透传 /
// 已有圣经（手改）不覆盖。LLM 与 DB 全 mock。

const fullCharacterBible = {
  identity: '二十八岁女刑警，冷静锐利',
  face: '瓜子脸，左眉尾有小痣',
  hair: '黑色低马尾，碎发垂鬓',
  body: '高挑挺拔，肩背笔直',
  wardrobe: '深灰风衣配白衬衫黑长裤',
  materials: '哑光棉质风衣，皮质腰带',
  palette: '深灰与藏青为主，红色点缀',
  performance: '说话前习惯轻敲桌面',
  anchorWords: ['左眉小痣', '低马尾', '深灰风衣'],
  taboos: '不得出现裙装与卷发',
  voice: '清冷女中音，语速偏快',
}
const fullSceneBible = {
  space: '老城区巷口，青砖墙夹道',
  setDressing: '锈铁门、晾衣绳、旧邮筒',
  materials: '青砖、水泥地、锈铁',
  timeLight: '黄昏斜阳从巷尾射入',
  colorTemp: '暖黄 3200K',
  mood: '怀旧而紧绷',
  lens: '广角纵深，前景框景',
  taboos: '不得出现现代广告牌',
}
const fullPropBible = {
  type: '民国黄铜怀表',
  materials: '黄铜表壳，玻璃表蒙，牛皮表链',
  scale: '掌心大小，直径约五厘米',
  palette: '做旧黄铜金配深棕',
  eraWear: '边缘氧化发暗，表链有使用痕迹',
  signatureDetails: '表盖刻有梅花纹，指针停在三点零七分',
  taboos: '不得出现现代电子屏幕',
}

const { state, mocks } = vi.hoisted(() => {
  const state = {
    characters: [] as any[],
    scenes: [] as any[],
    props: [] as any[],
    drama: {
      id: 'drama-1', userId: 'user-1', title: '雾巷', genre: '悬疑',
      style: 'cinematic', styleTemplate: null, artStyle: null,
      colorScript: '{}', assetStatus: 'idle',
    } as any,
    episode: {
      id: 'ep-1', dramaId: 'drama-1', episodeNumber: 1, title: '第一集',
      scriptContent: '林晚走进雾巷，握着黄铜怀表。', drama: { userId: 'user-1' },
    } as any,
    seq: 0,
  }
  const table = (rows: () => any[]) => ({
    findUnique: vi.fn(async ({ where }: any) => rows().find((r) => r.id === where.id) ?? null),
    findFirst: vi.fn(async ({ where }: any) =>
      rows().find((r) => Object.entries(where ?? {}).every(([k, v]: any) =>
        v && typeof v === 'object' ? r[k] === v.equals : r[k] === v)) ?? null),
    findMany: vi.fn(async ({ where }: any = {}) =>
      rows().filter((r) => !where?.dramaId || r.dramaId === where.dramaId)),
    create: vi.fn(async ({ data }: any) => {
      const row = { id: `id-${++state.seq}`, bible: '{}', bibleVersion: 0, ...data }
      rows().push(row)
      return row
    }),
    update: vi.fn(async ({ where, data }: any) => {
      const row = rows().find((r) => r.id === where.id)
      Object.assign(row, data)
      return row
    }),
    count: vi.fn(async ({ where }: any = {}) =>
      rows().filter((r) => !where?.dramaId || r.dramaId === where.dramaId).length),
  })
  const mocks = {
    requireAuth: vi.fn(),
    chatJson: vi.fn(),
    chat: vi.fn(),
    executeAgent: vi.fn(),
    character: table(() => state.characters),
    scene: table(() => state.scenes),
    prop: table(() => state.props),
    drama: {
      findUnique: vi.fn(async () => state.drama),
      update: vi.fn(async ({ data }: any) => Object.assign(state.drama, data)),
    },
    episode: {
      findUnique: vi.fn(async () => state.episode),
      findMany: vi.fn(async () => [state.episode]),
    },
  }
  return { state, mocks }
})

vi.mock('@/lib/auth-helpers', () => ({ requireAuth: mocks.requireAuth }))
vi.mock('@/lib/ai-config', () => ({
  aiClient: { chatJson: mocks.chatJson, chat: mocks.chat },
  userIdContext: { run: (_id: string, cb: () => unknown) => cb(), getStore: () => undefined },
  generationContext: { enterWith: vi.fn() },
}))
vi.mock('@/lib/db', () => ({
  db: {
    character: mocks.character, scene: mocks.scene, prop: mocks.prop,
    drama: mocks.drama, episode: mocks.episode,
  },
}))
vi.mock('@/lib/agents/factory', () => ({ executeAgent: mocks.executeAgent }))

import { ensureDramaBibles } from '@/lib/bible-generation'
import { extractAssetsFromScripts } from '@/lib/asset-extraction'
import { POST as completeBiblePOST } from '@/app/api/ai/complete-bible/route'
import { POST as extractAssetsPOST } from '@/app/api/ai/extract-assets/route'
import { POST as createCharacterPOST } from '@/app/api/dramas/[id]/characters/route'
import { POST as createScenePOST } from '@/app/api/dramas/[id]/scenes/route'
import { POST as createPropPOST } from '@/app/api/dramas/[id]/props/route'

function req(url: string, body: Record<string, unknown>) {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}
const params = (id = 'drama-1') => ({ params: Promise.resolve({ id }) })

function seedCharacter(over: Record<string, unknown> = {}) {
  const row = {
    id: `char-${state.characters.length + 1}`, dramaId: 'drama-1', name: '林晚',
    role: 'lead', gender: 'female', age: '28', appearance: '女刑警，低马尾',
    personality: '冷静', voiceStyle: '', bible: '{}', bibleVersion: 0, ...over,
  }
  state.characters.push(row)
  return row
}
function seedScene(over: Record<string, unknown> = {}) {
  const row = {
    id: `scene-${state.scenes.length + 1}`, dramaId: 'drama-1', location: '雾巷',
    timeOfDay: 'dusk', description: '老城区巷口', prompt: 'old alley',
    bible: '{}', bibleVersion: 0, ...over,
  }
  state.scenes.push(row)
  return row
}
function seedProp(over: Record<string, unknown> = {}) {
  const row = {
    id: `prop-${state.props.length + 1}`, dramaId: 'drama-1', name: '黄铜怀表',
    category: '信物', description: '黄铜怀表，表盖刻梅花纹', imagePrompt: null,
    bible: '{}', bibleVersion: 0, ...over,
  }
  state.props.push(row)
  return row
}

/** 按提示词里的资产类型返回对应完整圣经 */
function mockChatJsonByKind() {
  mocks.chatJson.mockImplementation(async (messages: any[]) => {
    const text = messages.map((m) => m.content).join('\n')
    if (text.includes('场景圣经') || text.includes('为场景')) return { ...fullSceneBible }
    if (text.includes('道具')) return { ...fullPropBible }
    return { ...fullCharacterBible }
  })
}

beforeEach(() => {
  state.characters = []
  state.scenes = []
  state.props = []
  state.seq = 0
  state.drama.assetStatus = 'idle'
  mocks.requireAuth.mockResolvedValue({ userId: 'user-1', role: 'user' })
  mockChatJsonByKind()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('ensureDramaBibles（提取后自动补全）', () => {
  it('圣经为空/未达质量门的补全，已达标的不动，手改字段不被 LLM 覆盖', async () => {
    const empty = seedCharacter()
    // 手改过的部分圣经：face 已定，LLM 返回不同 face 也不能覆盖
    const partial = seedScene({
      bible: JSON.stringify({ space: '手改的空间：天台水塔旁' }),
      bibleVersion: 3,
    })
    const ready = seedProp({ bible: JSON.stringify(fullPropBible), bibleVersion: 2 })

    const report = await ensureDramaBibles('drama-1')

    expect(report.attempted).toBe(2)
    expect(report.completed).toBe(2)
    expect(report.failed).toBe(0)
    expect(report.skippedReady).toBe(1)
    expect(mocks.chatJson).toHaveBeenCalledTimes(2)

    expect(JSON.parse(empty.bible).anchorWords).toEqual(fullCharacterBible.anchorWords)
    expect(empty.bibleVersion).toBe(1)
    const sceneBible = JSON.parse(partial.bible)
    expect(sceneBible.space).toBe('手改的空间：天台水塔旁')
    expect(sceneBible.setDressing).toBe(fullSceneBible.setDressing)
    expect(partial.bibleVersion).toBe(4)
    // 已达标道具零改动
    expect(ready.bibleVersion).toBe(2)
    expect(mocks.prop.update).not.toHaveBeenCalled()
  })

  it('单个失败不阻断其余，报告带失败数量与上游原文', async () => {
    seedCharacter()
    seedScene()
    mocks.chatJson
      .mockRejectedValueOnce(new Error('上游 403：额度不足，余额 ¥0.013'))
      .mockResolvedValueOnce({ ...fullSceneBible })

    const report = await ensureDramaBibles('drama-1', { concurrency: 1 })

    expect(report.completed).toBe(1)
    expect(report.failed).toBe(1)
    expect(report.failures).toHaveLength(1)
    expect(report.failures[0].error).toContain('上游 403：额度不足')
    expect(report.failures[0].kind).toBe('character')
  })

  it('有上限：超出部分计入 remaining 不发起调用', async () => {
    seedCharacter(); seedCharacter({ name: '沈舟' }); seedCharacter({ name: '阿婆' })
    const report = await ensureDramaBibles('drama-1', { maxAssets: 2 })
    expect(report.attempted).toBe(2)
    expect(report.remaining).toBe(1)
    expect(mocks.chatJson).toHaveBeenCalledTimes(2)
  })
})

describe('complete-bible 路由（行为不变）', () => {
  it('返回 bible/assessment/实体，版本 +1', async () => {
    const char = seedCharacter()
    const res = await completeBiblePOST(req('http://localhost/api/ai/complete-bible', { kind: 'character', id: char.id }))
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.bibleVersion).toBe(1)
    expect(body.assessment.ready).toBe(true)
    expect(body.character.id).toBe(char.id)
  })

  it('上游错误原文透传 500；不存在 404', async () => {
    const char = seedCharacter()
    mocks.chatJson.mockRejectedValueOnce(new Error('provider exploded: quota'))
    const res = await completeBiblePOST(req('http://localhost/api/ai/complete-bible', { kind: 'character', id: char.id }))
    expect(res.status).toBe(500)
    expect((await res.json()).error).toContain('provider exploded: quota')

    const res404 = await completeBiblePOST(req('http://localhost/api/ai/complete-bible', { kind: 'scene', id: 'nope' }))
    expect(res404.status).toBe(404)
    expect((await res404.json()).error).toBe('Scene not found')
  })
})

describe('提取路径自动补全', () => {
  it('/api/ai/extract-assets：LLM 漏填 bible 时同请求内补全并报告', async () => {
    mocks.chat.mockResolvedValue(JSON.stringify({
      newAssets: [
        { name: '林晚', desc: '女刑警，低马尾', prompt: 'female detective', type: 'role' },
        { name: '雾巷', desc: '老城区巷口', prompt: 'old alley', type: 'scene' },
      ],
    }))
    const res = await extractAssetsPOST(req('http://localhost/api/ai/extract-assets', { episodeId: 'ep-1' }))
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.created).toEqual({ characters: 1, scenes: 1, props: 0 })
    expect(body.bibleCompletion.completed).toBe(2)
    expect(body.bibleCompletion.failed).toBe(0)
    expect(JSON.parse(state.characters[0].bible).face).toBe(fullCharacterBible.face)
    expect(JSON.parse(state.scenes[0].bible).space).toBe(fullSceneBible.space)
  })

  it('/api/ai/extract-assets：补全失败不阻断提取，结果报告原文', async () => {
    mocks.chat.mockResolvedValue(JSON.stringify({
      newAssets: [{ name: '林晚', desc: '女刑警', prompt: 'detective', type: 'role' }],
    }))
    mocks.chatJson.mockRejectedValue(new Error('上游 503 队列满'))
    const res = await extractAssetsPOST(req('http://localhost/api/ai/extract-assets', { episodeId: 'ep-1' }))
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.success).toBe(true)
    expect(body.created.characters).toBe(1)
    expect(body.bibleCompletion.failed).toBe(1)
    expect(body.bibleCompletion.failures[0].error).toContain('上游 503 队列满')
  })

  it('asset-extraction：extractor 漏填时提取内补全，结果带 bibleCompletion', async () => {
    mocks.executeAgent.mockImplementation(async () => {
      seedCharacter()
      seedProp()
      return { text: 'done', steps: 3, toolCalls: [] }
    })
    const result = await extractAssetsFromScripts('drama-1', undefined, undefined, 'user-1')
    expect(result.characters).toBe(1)
    expect(result.props).toBe(1)
    expect(result.bibleCompletion.completed).toBe(2)
    expect(JSON.parse(state.props[0].bible).type).toBe(fullPropBible.type)
  })
})

describe('手动新建 POST 同步生成圣经', () => {
  it('角色带描述：同步生成，201 带完整圣经', async () => {
    const res = await createCharacterPOST(
      req('http://localhost/api/dramas/drama-1/characters', { name: '林晚', appearance: '女刑警，低马尾', personality: '冷静' }),
      params(),
    )
    const body = await res.json()
    expect(res.status).toBe(201)
    expect(mocks.chatJson).toHaveBeenCalledTimes(1)
    expect(JSON.parse(body.bible).anchorWords).toEqual(fullCharacterBible.anchorWords)
    expect(body.bibleVersion).toBe(1)
    expect(body.bibleError).toBeUndefined()
  })

  it('角色传 bible：用传入的，不调 LLM', async () => {
    const res = await createCharacterPOST(
      req('http://localhost/api/dramas/drama-1/characters', { name: '林晚', appearance: '女刑警', bible: fullCharacterBible }),
      params(),
    )
    const body = await res.json()
    expect(res.status).toBe(201)
    expect(mocks.chatJson).not.toHaveBeenCalled()
    expect(JSON.parse(body.bible).face).toBe(fullCharacterBible.face)
    expect(body.bibleVersion).toBe(1)
  })

  it('角色无描述：不强行生成', async () => {
    const res = await createCharacterPOST(
      req('http://localhost/api/dramas/drama-1/characters', { name: '路人甲' }),
      params(),
    )
    const body = await res.json()
    expect(res.status).toBe(201)
    expect(mocks.chatJson).not.toHaveBeenCalled()
    expect(body.bible).toBe('{}')
  })

  it('角色生成失败：创建不丢，响应带 bibleError 原文', async () => {
    mocks.chatJson.mockRejectedValueOnce(new Error('上游 401：Key 无效'))
    const res = await createCharacterPOST(
      req('http://localhost/api/dramas/drama-1/characters', { name: '林晚', appearance: '女刑警' }),
      params(),
    )
    const body = await res.json()
    expect(res.status).toBe(201)
    expect(body.name).toBe('林晚')
    expect(body.bibleError).toContain('上游 401：Key 无效')
    expect(state.characters).toHaveLength(1)
  })

  it('场景带描述生成；道具带描述生成、失败透传不丢创建', async () => {
    const sceneRes = await createScenePOST(
      req('http://localhost/api/dramas/drama-1/scenes', { location: '雾巷', description: '老城区巷口' }),
      params(),
    )
    const sceneBody = await sceneRes.json()
    expect(sceneRes.status).toBe(201)
    expect(JSON.parse(sceneBody.bible).space).toBe(fullSceneBible.space)

    const propRes = await createPropPOST(
      req('http://localhost/api/dramas/drama-1/props', { name: '黄铜怀表', description: '表盖刻梅花纹' }),
      params(),
    )
    const propBody = await propRes.json()
    expect(propRes.status).toBe(201)
    expect(JSON.parse(propBody.prop.bible).type).toBe(fullPropBible.type)

    mocks.chatJson.mockRejectedValueOnce(new Error('上游超时 120s'))
    const failRes = await createPropPOST(
      req('http://localhost/api/dramas/drama-1/props', { name: '旧钥匙', description: '锈迹斑斑的铜钥匙' }),
      params(),
    )
    const failBody = await failRes.json()
    expect(failRes.status).toBe(201)
    expect(failBody.prop.name).toBe('旧钥匙')
    expect(failBody.bibleError).toContain('上游超时 120s')
  })

  it('场景无描述不生成；道具传 bible 不调 LLM', async () => {
    const sceneRes = await createScenePOST(
      req('http://localhost/api/dramas/drama-1/scenes', { location: '空地' }),
      params(),
    )
    expect(sceneRes.status).toBe(201)
    expect(mocks.chatJson).not.toHaveBeenCalled()

    const propRes = await createPropPOST(
      req('http://localhost/api/dramas/drama-1/props', { name: '黄铜怀表', bible: fullPropBible }),
      params(),
    )
    const propBody = await propRes.json()
    expect(propRes.status).toBe(201)
    expect(mocks.chatJson).not.toHaveBeenCalled()
    expect(JSON.parse(propBody.prop.bible).type).toBe(fullPropBible.type)
  })
})
