import { NextRequest, NextResponse } from 'next/server'
import { userIdContext } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import {
  completeBibleForAsset,
  BibleAssetNotFoundError,
  type BibleKind,
} from '@/lib/bible-generation'

// POST /api/ai/complete-bible { kind: 'character' | 'scene' | 'prop', id }
// 一键补全圣经：仅用户点击触发（进页面绝不自动跑）。补全逻辑在
// @/lib/bible-generation，与提取后自动补全/手动新建同步生成共用；
// 本路由行为不变：返回 bible + assessment + 实体，上游错误原文透传。

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {
      const { kind, id } = (await request.json()) as { kind?: string; id?: string }
      if (kind !== 'character' && kind !== 'scene' && kind !== 'prop') {
        return NextResponse.json({ error: "kind must be 'character', 'scene' or 'prop'" }, { status: 400 })
      }
      if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

      try {
        const result = await completeBibleForAsset(kind as BibleKind, id)
        return NextResponse.json({
          kind: result.kind,
          id: result.id,
          bible: result.bible,
          bibleVersion: result.bibleVersion,
          assessment: result.assessment,
          [kind]: result.entity,
        })
      } catch (error) {
        if (error instanceof BibleAssetNotFoundError) {
          return NextResponse.json({ error: error.message }, { status: 404 })
        }
        throw error
      }
    })
  } catch (error) {
    console.error('Failed to complete bible:', error)
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
