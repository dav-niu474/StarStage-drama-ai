'use client'

import { BookOpenText, Loader2, Sparkles } from 'lucide-react'
import { ScriptStudioContent } from '@/components/episode/script-studio/script-studio-content'
import { ScriptStudioFooter } from '@/components/episode/script-studio/script-studio-footer'
import { ScriptStudioOutline } from '@/components/episode/script-studio/script-studio-outline'
import { useScriptStudio } from '@/components/episode/script-studio/use-script-studio'
import type { ScriptStudioProps } from '@/components/episode/script-studio/types'

export type { ParsedScene, ScriptStudioProps } from '@/components/episode/script-studio/types'
export { parseScenes } from '@/components/episode/script-studio/script-parser'

// ============================================================
// ScriptStudio — 剧本 tab of the episode workspace
// Self-contained dark studio theme (explicit Tailwind classes)
// ============================================================

export function ScriptStudio({
  episode,
  episodeLoading,
  scriptContent,
  onScriptContentChange,
  onSaveDraft,
  onGenerate,
  generating,
  saving,
  rawContent,
  onGoSettings,
  dramaId,
  onNovelSplitDone,
}: ScriptStudioProps) {
  const studio = useScriptStudio({ episode, scriptContent })

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-neutral-950 text-neutral-200">
      {/* ReelFlow ViewHeader：剧本工坊标题 + 元信息 + 生成进度 */}
      <div className="shrink-0 border-b border-neutral-800/70 px-4 pb-3 pt-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300"><BookOpenText className="size-5" /></span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-neutral-50">剧本工坊{episode ? ` · 第${episode.episodeNumber}集 ${episode.title}` : ''}</h2>
            <p className="text-xs text-neutral-500">源文本对照 · 分场场景卡 · AI 编剧生成后进入设定与分镜</p>
          </div>
          <div className="ml-auto flex items-center gap-1.5 text-[11px] text-neutral-400">
            <span className="rounded-full border border-neutral-800 bg-neutral-900/60 px-2 py-0.5">{studio.scenes.length} 场</span>
            <span className="rounded-full border border-neutral-800 bg-neutral-900/60 px-2 py-0.5">剧本 {scriptContent.length} 字</span>
            <span className="hidden rounded-full border border-neutral-800 bg-neutral-900/60 px-2 py-0.5 sm:inline">源文本 {rawContent.trim().length} 字</span>
            <span className={generating ? 'inline-flex items-center gap-1 rounded-full border border-amber-500/50 bg-amber-500/10 px-2 py-0.5 text-amber-300' : 'inline-flex items-center gap-1 rounded-full border border-emerald-500/40 px-2 py-0.5 text-emerald-300'}>
              {generating ? <Loader2 className="size-3 animate-spin" /> : <Sparkles className="size-3" />}
              {generating ? 'AI 编剧生成中' : studio.hasScript ? '剧本已就绪' : '待生成'}
            </span>
          </div>
        </div>
        {generating && (
          <div className="mt-3" role="progressbar" aria-label="AI 编剧生成进度">
            <div className="h-2 overflow-hidden rounded-full bg-neutral-800">
              <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-amber-300 to-orange-400" />
            </div>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-neutral-500"><Loader2 className="size-3.5 animate-spin text-amber-400" /> 正在拆解剧情结构、提取角色关系、生成分场剧本…</p>
          </div>
        )}
      </div>
      {/* ── Main area ─────────────────────────────────────── */}
      <div className="flex min-h-0 min-w-0 flex-1">
        {/* Left: scene outline (desktop only) */}
        <ScriptStudioOutline
          scenes={studio.scenes}
          activeIdx={studio.activeIdx}
          scriptContent={scriptContent}
          rawContent={rawContent}
          handleSceneClick={studio.handleSceneClick}
        />

        {/* Right: script panel */}
        <ScriptStudioContent
          episodeLoading={episodeLoading}
          generating={generating}
          rawContent={rawContent}
          dramaId={dramaId}
          onNovelSplitDone={onNovelSplitDone}
          onGoSettings={onGoSettings}
          onGenerate={onGenerate}
          scriptContent={scriptContent}
          onScriptContentChange={onScriptContentChange}
          hasScript={studio.hasScript}
          mode={studio.mode}
          setMode={studio.setMode}
          duration={studio.duration}
          setDuration={studio.setDuration}
          instruction={studio.instruction}
          setInstruction={studio.setInstruction}
          bodyRef={studio.bodyRef}
          handleBodyScroll={studio.handleBodyScroll}
          readLines={studio.readLines}
          sceneElRefs={studio.sceneElRefs}
        />
      </div>

      {/* ── Footer bar ────────────────────────────────────── */}
      <ScriptStudioFooter
        episode={episode}
        onSaveDraft={onSaveDraft}
        saving={saving}
        answer={studio.answer}
        copied={studio.copied}
        handleCopyAnswer={studio.handleCopyAnswer}
        setAnswer={studio.setAnswer}
        question={studio.question}
        setQuestion={studio.setQuestion}
        chatting={studio.chatting}
        handleAsk={studio.handleAsk}
      />
    </div>
  )
}
