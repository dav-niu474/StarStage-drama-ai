import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// 回归：剧目详情是角色/场景/道具卡的唯一数据源，select 漏 bible
// 会让已落库圣经在卡片上永远显示 0%/暂无圣经（2026-12-19 用户截图）。
describe('drama detail bible select', () => {
  const src = readFileSync('src/app/api/dramas/[id]/route.ts', 'utf8')
  it('characters/scenes/props 都 select bible 与 bibleVersion', () => {
    expect(src.match(/bible: true, bibleVersion: true/g)).toHaveLength(3)
  })
})
