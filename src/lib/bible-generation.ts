// ============================================================
// Bible Generation — 圣经随描述一起生成（共享补全逻辑）
//
// 原 complete-bible 路由的 LLM 补全逻辑抽到这里，三处复用：
// 1. POST /api/ai/complete-bible（一键补全，用户点击，行为不变）
// 2. 提取完成后自动补全 ensureDramaBibles（同一次用户发起的提取内，
//    圣经为空/未达质量门的资产补齐；有上限、失败不阻断、报告原文；
//    进页面绝不自动跑——本模块没有任何页面加载触发点）
// 3. 手动新建 characters/scenes/props 带描述时同步生成
//    （tryCompleteBible，失败不丢创建、bibleError 原文透传）
//
// 合并规则：默认与旧 complete-bible 一致（LLM 非空字段覆盖）；
// 自动/新建路径传 preserveExisting，已有非空字段（含手改）永不覆盖，
// LLM 只填空缺。上游错误一律原文抛出，不吞成 generic。
// ============================================================

import { db } from '@/lib/db'
import { aiClient, userIdContext, generationContext } from '@/lib/ai-config'
import {
  parseCharacterBible,
  parseSceneBible,
  parsePropBible,
  parseColorScript,
  assessCharacterBible,
  assessSceneBible,
  assessPropBible,
  bibleSummary,
  type BibleAssessment,
  type CharacterBible,
  type SceneBible,
  type PropBible,
} from '@/lib/asset-bible'

export type BibleKind = 'character' | 'scene' | 'prop'
export type AnyBible = CharacterBible | SceneBible | PropBible

export interface CompleteBibleResult {
  kind: BibleKind
  id: string
  bible: AnyBible
  bibleVersion: number
  assessment: BibleAssessment
  /** 更新后的实体行（character/scene/prop） */
  entity: any
}

export class BibleAssetNotFoundError extends Error {
  readonly kind: BibleKind
  constructor(kind: BibleKind) {
    super(kind === 'character' ? 'Character not found' : kind === 'scene' ? 'Scene not found' : 'Prop not found')
    this.name = 'BibleAssetNotFoundError'
    this.kind = kind
  }
}

const CHARACTER_FIELDS =
  'identity（身份/年龄感/气质一句话）, face（脸型五官标记）, hair（发型发色）, body（体型身高感）, wardrobe（标志性服装，含颜色款式）, materials（服装/配饰材质）, palette（角色专属配色）, performance（表情姿态习惯）, anchorWords（3-5 个锚点词的字符串数组，下游提示词逐字引用）, taboos（禁忌：绝不能出现的特征）, voice（音色描述）'
const SCENE_FIELDS =
  'space（空间布局/尺度）, setDressing（标志性陈设道具）, materials（主要材质）, timeLight（时间与光线方向质感）, colorTemp（色温）, mood（氛围）, lens（镜头语言：景别/焦段感）, taboos（禁忌：绝不能出现的元素）'

/** LLM 返回里空字段不覆盖已有圣经内容。 */
function nonEmptyEntries(obj: unknown): Record<string, unknown> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {}
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim()) out[key] = value
    else if (Array.isArray(value) && value.length > 0) out[key] = value
  }
  return out
}

function mergeBible(
  existing: AnyBible,
  filled: unknown,
  preserveExisting: boolean,
): Record<string, unknown> {
  // preserveExisting：已有非空（含手改）压过 LLM，只填空缺；
  // 否则旧行为：LLM 非空字段覆盖已有。
  return preserveExisting
    ? { ...nonEmptyEntries(filled), ...nonEmptyEntries(existing) }
    : { ...existing, ...nonEmptyEntries(filled) }
}

async function loadDrama(dramaId: string) {
  return (db.drama.findUnique as any)({
    where: { id: dramaId },
    select: {
      title: true, genre: true, style: true, styleTemplate: true,
      artStyle: true, colorScript: true, userId: true,
    },
  })
}

/**
 * LLM 调用要在剧目所有者的供应商配置下跑：调用方已在 userIdContext
 * （提取/一键补全路由）时沿用；手动新建路由无 auth 上下文时，
 * 用 drama.userId 补上，避免落到无主配置。
 */
async function chatJsonAsDramaOwner<T>(
  drama: any,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
): Promise<T> {
  const run = () => aiClient.chatJson<T>(messages, { temperature: 0.4 })
  if (!userIdContext.getStore() && drama?.userId) {
    return userIdContext.run(drama.userId, run)
  }
  return run()
}

export interface CompleteBibleOptions {
  /** true 时已有非空字段永不被 LLM 覆盖（自动补全/新建用） */
  preserveExisting?: boolean
}

/**
 * 为单个资产补全圣经并落库（bibleVersion+1，摘要同步回
 * appearance/description，角色 voice 同步 voiceStyle）。
 * 资产不存在抛 BibleAssetNotFoundError；上游错误原文抛出。
 */
export async function completeBibleForAsset(
  kind: BibleKind,
  id: string,
  options: CompleteBibleOptions = {},
): Promise<CompleteBibleResult> {
  const preserveExisting = options.preserveExisting ?? false

  if (kind === 'character') {
    const character = await db.character.findUnique({ where: { id } })
    if (!character) throw new BibleAssetNotFoundError(kind)
    const drama = await loadDrama(character.dramaId)
    generationContext.enterWith({ dramaId: character.dramaId })
    const existing = parseCharacterBible((character as any).bible ?? '{}')
    const colorScript = parseColorScript(drama?.colorScript ?? '{}')
    const filled = await chatJsonAsDramaOwner<Record<string, unknown>>(drama, [
      {
        role: 'system',
        content:
          '你是短剧角色圣经（Character Bible）设计师。只输出 JSON 对象，不要解释。' +
          '字段必须具体、可视化、可逐字复用，避免空泛形容词；与已有描述矛盾时以已有描述为准，' +
          '已有圣经字段非空时保留其含义只做补全。anchorWords 给 3-5 个最具辨识度的锚点词。',
      },
      {
        role: 'user',
        content: [
          `为角色「${character.name}」补全角色圣经，JSON 字段：${CHARACTER_FIELDS}。`,
          `剧目：${drama?.title ?? ''}（${drama?.genre ?? ''}），视觉风格：${drama?.styleTemplate || drama?.artStyle || drama?.style || ''}`,
          `全剧色彩脚本：${JSON.stringify(colorScript)}`,
          `角色现有信息：role=${character.role}，gender=${character.gender}，age=${character.age}，appearance=${character.appearance}，personality=${character.personality}，voiceStyle=${character.voiceStyle}`,
          `已有圣经（保留非空项）：${JSON.stringify(existing)}`,
        ].join('\n'),
      },
    ])
    const bible = parseCharacterBible(mergeBible(existing, filled, preserveExisting))
    const bibleVersion = (((character as any).bibleVersion as number) || 0) + 1
    const summary = bibleSummary(bible)
    const entity = await (db.character.update as any)({
      where: { id },
      data: {
        bible: JSON.stringify(bible),
        bibleVersion,
        ...(summary ? { appearance: summary } : {}),
        ...(bible.voice ? { voiceStyle: bible.voice } : {}),
      },
    })
    return { kind, id, bible, bibleVersion, assessment: assessCharacterBible(bible), entity }
  }

  if (kind === 'prop') {
    const prop = await db.prop.findUnique({ where: { id } })
    if (!prop) throw new BibleAssetNotFoundError(kind)
    const drama = await loadDrama(prop.dramaId)
    generationContext.enterWith({ dramaId: prop.dramaId })
    const existing = parsePropBible((prop as any).bible ?? '{}')
    const filled = await chatJsonAsDramaOwner<Record<string, unknown>>(drama, [
      {
        role: 'system',
        content:
          '你是道具视觉设定师。只输出具体、可视化的 JSON 对象，已有非空字段保留。字段 type, materials, scale, palette, eraWear, signatureDetails, taboos。',
      },
      {
        role: 'user',
        content: `为道具「${prop.name}」补全圣经。类别=${prop.category}，描述=${prop.description}。已有圣经=${JSON.stringify(existing)}。剧目风格=${drama?.styleTemplate || drama?.artStyle || drama?.style || ''}`,
      },
    ])
    const bible = parsePropBible(mergeBible(existing, filled, preserveExisting))
    const bibleVersion = (((prop as any).bibleVersion as number) || 0) + 1
    const summary = bibleSummary(bible)
    const entity = await (db.prop.update as any)({
      where: { id },
      data: {
        bible: JSON.stringify(bible),
        bibleVersion,
        ...(summary ? { description: summary } : {}),
      },
    })
    return { kind, id, bible, bibleVersion, assessment: assessPropBible(bible), entity }
  }

  const scene = await db.scene.findUnique({ where: { id } })
  if (!scene) throw new BibleAssetNotFoundError(kind)
  const drama = await loadDrama(scene.dramaId)
  generationContext.enterWith({ dramaId: scene.dramaId })
  const existing = parseSceneBible((scene as any).bible ?? '{}')
  const colorScript = parseColorScript(drama?.colorScript ?? '{}')
  const filled = await chatJsonAsDramaOwner<Record<string, unknown>>(drama, [
    {
      role: 'system',
      content:
        '你是短剧场景圣经（Scene Bible）设计师。只输出 JSON 对象，不要解释。' +
        '字段必须具体、可视化、可逐字复用；与已有描述矛盾时以已有描述为准，已有圣经字段非空时保留其含义只做补全。',
    },
    {
      role: 'user',
      content: [
        `为场景「${scene.location}」补全场景圣经，JSON 字段：${SCENE_FIELDS}。`,
        `剧目：${drama?.title ?? ''}（${drama?.genre ?? ''}），视觉风格：${drama?.styleTemplate || drama?.artStyle || drama?.style || ''}`,
        `全剧色彩脚本：${JSON.stringify(colorScript)}`,
        `场景现有信息：location=${scene.location}，timeOfDay=${scene.timeOfDay}，description=${scene.description}，prompt=${scene.prompt}`,
        `已有圣经（保留非空项）：${JSON.stringify(existing)}`,
      ].join('\n'),
    },
  ])
  const bible = parseSceneBible(mergeBible(existing, filled, preserveExisting))
  const bibleVersion = (((scene as any).bibleVersion as number) || 0) + 1
  const summary = bibleSummary(bible)
  const entity = await (db.scene.update as any)({
    where: { id },
    data: {
      bible: JSON.stringify(bible),
      bibleVersion,
      ...(summary ? { description: summary } : {}),
    },
  })
  return { kind, id, bible, bibleVersion, assessment: assessSceneBible(bible), entity }
}

/**
 * 手动新建后同步生成圣经：成功返回更新后实体，失败返回 bibleError
 * 原文（创建本身不回滚）。已有非空字段不覆盖。
 */
export async function tryCompleteBible(
  kind: BibleKind,
  id: string,
): Promise<{ entity?: any; bibleError?: string }> {
  try {
    const result = await completeBibleForAsset(kind, id, { preserveExisting: true })
    return { entity: result.entity }
  } catch (error) {
    const bibleError = error instanceof Error ? error.message : String(error)
    console.error(`[bible-generation] Failed to generate ${kind} bible for ${id}:`, bibleError)
    return { bibleError }
  }
}

// ============================================================
// 提取后自动补全
// ============================================================

export interface BibleCompletionFailure {
  kind: BibleKind | 'drama'
  id: string
  name: string
  /** 上游/DB 错误原文 */
  error: string
}

export interface BibleCompletionReport {
  /** 本次实际发起补全的资产数（受 maxAssets 上限） */
  attempted: number
  /** 补全调用成功数 */
  completed: number
  /** 补全失败数（= failures.length） */
  failed: number
  /** 圣经已达质量门、未动的资产数 */
  skippedReady: number
  /** 未达标但因上限未处理的资产数 */
  remaining: number
  failures: BibleCompletionFailure[]
  /** 补全后仍未达质量门的资产（LLM 返回过稀） */
  incomplete: Array<{ kind: BibleKind; id: string; name: string; score: number }>
}

export const MAX_AUTO_BIBLE_COMPLETIONS = 30

export function emptyBibleCompletionReport(): BibleCompletionReport {
  return {
    attempted: 0, completed: 0, failed: 0, skippedReady: 0,
    remaining: 0, failures: [], incomplete: [],
  }
}

function assessRawBible(kind: BibleKind, raw: unknown): BibleAssessment {
  if (kind === 'character') return assessCharacterBible(parseCharacterBible(raw ?? '{}'))
  if (kind === 'scene') return assessSceneBible(parseSceneBible(raw ?? '{}'))
  return assessPropBible(parsePropBible(raw ?? '{}'))
}

/**
 * 对本剧圣经为空/未达质量门的角色/场景/道具自动补全。
 * 只应在用户发起的提取（或同类生成动作）内调用，进页面不跑。
 * 已达标的不动、已有非空字段不覆盖；单个失败不阻断其余，
 * 失败原文与数量进报告；本函数本身不抛错。
 */
export async function ensureDramaBibles(
  dramaId: string,
  options: { maxAssets?: number; concurrency?: number; userId?: string } = {},
): Promise<BibleCompletionReport> {
  const report = emptyBibleCompletionReport()
  const run = async (): Promise<BibleCompletionReport> => {
    let candidates: Array<{ kind: BibleKind; id: string; name: string }>
    try {
      const [characters, scenes, props] = await Promise.all([
        db.character.findMany({ where: { dramaId }, orderBy: { createdAt: 'asc' } }),
        db.scene.findMany({ where: { dramaId }, orderBy: { createdAt: 'asc' } }),
        db.prop.findMany({ where: { dramaId }, orderBy: { createdAt: 'asc' } }),
      ])
      const all: Array<{ kind: BibleKind; id: string; name: string; bible: unknown }> = [
        ...characters.map((c: any) => ({ kind: 'character' as const, id: c.id, name: c.name, bible: c.bible })),
        ...scenes.map((s: any) => ({ kind: 'scene' as const, id: s.id, name: s.location, bible: s.bible })),
        ...props.map((p: any) => ({ kind: 'prop' as const, id: p.id, name: p.name, bible: p.bible })),
      ]
      candidates = []
      for (const asset of all) {
        if (assessRawBible(asset.kind, asset.bible).ready) report.skippedReady++
        else candidates.push(asset)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`[bible-generation] Failed to scan drama ${dramaId} bibles:`, message)
      report.failed = 1
      report.failures.push({ kind: 'drama', id: dramaId, name: '', error: message })
      return report
    }

    const maxAssets = options.maxAssets ?? MAX_AUTO_BIBLE_COMPLETIONS
    const queue = candidates.slice(0, maxAssets)
    report.attempted = queue.length
    report.remaining = candidates.length - queue.length

    const concurrency = Math.max(1, Math.min(options.concurrency ?? 3, queue.length || 1))
    let cursor = 0
    const workers = Array.from({ length: concurrency }, async () => {
      while (cursor < queue.length) {
        const asset = queue[cursor++]
        try {
          const result = await completeBibleForAsset(asset.kind, asset.id, { preserveExisting: true })
          report.completed++
          if (!result.assessment.ready) {
            report.incomplete.push({
              kind: asset.kind, id: asset.id, name: asset.name, score: result.assessment.score,
            })
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          console.error(
            `[bible-generation] Auto-complete ${asset.kind} ${asset.id} failed:`, message,
          )
          report.failed++
          report.failures.push({ kind: asset.kind, id: asset.id, name: asset.name, error: message })
        }
      }
    })
    await Promise.all(workers)
    return report
  }

  if (options.userId && !userIdContext.getStore()) {
    return userIdContext.run(options.userId, run)
  }
  return run()
}

/** 报告的一行人话摘要（Agent 提取结果文本/日志用），无异常返回空串。 */
export function bibleCompletionNotice(report: BibleCompletionReport): string {
  const parts: string[] = []
  if (report.completed > 0) parts.push(`已自动补全 ${report.completed} 项资产圣经`)
  if (report.failed > 0) {
    parts.push(
      `${report.failed} 项圣经补全失败：${report.failures.map((f) => `${f.name || f.id}（${f.error}）`).join('；')}`,
    )
  }
  if (report.remaining > 0) parts.push(`另有 ${report.remaining} 项未达标圣经因单次上限未处理，可再次提取或逐个生成圣经`)
  if (report.incomplete.length > 0) {
    parts.push(`${report.incomplete.length} 项补全后仍未达质量门：${report.incomplete.map((i) => i.name).join('、')}`)
  }
  return parts.join('。')
}
