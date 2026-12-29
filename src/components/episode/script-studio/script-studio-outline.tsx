import { useState } from 'react'
import { ChevronDown, FileText, MapPin, Moon, Sun, Sunrise, Sunset } from 'lucide-react'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import type { ParsedScene } from './types'

function TimeIcon({ time }: { time: string }) {
  if (/夜/.test(time)) return <Moon className="size-3" />
  if (/清晨|日出/.test(time)) return <Sunrise className="size-3" />
  if (/黄昏|傍晚|日落/.test(time)) return <Sunset className="size-3" />
  return <Sun className="size-3" />
}

function sceneExcerpt(scene: ParsedScene): string {
  return scene.raw
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => l && !/^(场景|人物)[：:]/.test(l) && !/^-{3,}$/.test(l))
    .join(' ')
    .slice(0, 90)
}

/** ReelFlow 剧本工坊式左栏：源文本对照卡 + 场景卡（场次/地点/时段徽标+摘录）。 */
export function ScriptStudioOutline({
  scenes,
  activeIdx,
  scriptContent,
  rawContent,
  handleSceneClick,
}: {
  scenes: ParsedScene[]
  activeIdx: number
  scriptContent: string
  rawContent: string
  handleSceneClick: (idx: number) => void
}) {
  const [sourceOpen, setSourceOpen] = useState(false)
  const source = rawContent.trim()
  return (
    <aside className="hidden w-[22rem] shrink-0 flex-col border-r border-neutral-800/70 lg:flex">
      <ScrollArea className="min-h-0 flex-1 [&_[data-slot=scroll-area-scrollbar]]:w-2 [&_[data-slot=scroll-area-thumb]]:bg-neutral-700/60">
        <div className="space-y-3 px-3 pb-3 pt-3">
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/50">
            <button type="button" onClick={() => setSourceOpen((v) => !v)} aria-expanded={sourceOpen} className="flex w-full cursor-pointer items-center gap-2 px-3 py-2.5 text-left">
              <FileText className="size-4 shrink-0 text-amber-400" />
              <span className="text-sm font-semibold text-neutral-100">源文本（小说）</span>
              <span className="ml-auto text-[11px] text-neutral-500">{source ? `${source.length} 字` : '未导入'}</span>
              <ChevronDown className={cn('size-3.5 text-neutral-500 transition-transform', sourceOpen && 'rotate-180')} />
            </button>
            {sourceOpen ? (
              <div className="max-h-64 overflow-y-auto whitespace-pre-wrap border-t border-neutral-800/70 px-3 py-2.5 text-xs leading-5 text-neutral-400 [scrollbar-width:thin]">
                {source || '本集尚未导入小说原文，AI 编剧将依据已有设定生成。'}
              </div>
            ) : source ? (
              <p className="line-clamp-2 px-3 pb-2.5 text-xs leading-5 text-neutral-500">{source}</p>
            ) : null}
          </div>
          <div className="flex items-center justify-between pt-1">
            <h2 className="text-sm font-semibold text-neutral-100">分场大纲</h2>
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">{scenes.length} 场</span>
          </div>
          {scenes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-800 px-3 py-8 text-center text-xs leading-5 text-neutral-600">生成剧本后，这里会展示分场场景卡</div>
          ) : (
            scenes.map((s, i) => {
              const active = i === activeIdx
              const excerpt = sceneExcerpt(s)
              return (
                <button key={`${s.label}-${i}`} type="button" onClick={() => handleSceneClick(i)} aria-current={active || undefined}
                  className={cn('w-full cursor-pointer rounded-xl border px-3 py-2.5 text-left transition-colors',
                    active ? 'border-amber-400/70 bg-amber-400/[0.07] shadow-[0_0_18px_rgba(251,191,36,0.12)]' : 'border-neutral-800 bg-neutral-900/40 hover:border-neutral-600')}>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md border border-amber-500/50 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">场次 {s.label}</span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 px-1.5 py-0.5 text-[11px] text-emerald-300"><MapPin className="size-3" /> {s.name || '未标注地点'}</span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 px-1.5 py-0.5 text-[11px] text-sky-300"><TimeIcon time={s.time} /> {s.time || '—'}</span>
                  </span>
                  {excerpt && <span className="mt-2 line-clamp-2 block text-xs leading-5 text-neutral-500">{excerpt}</span>}
                </button>
              )
            })
          )}
        </div>
      </ScrollArea>
      <div className="shrink-0 border-t border-neutral-800/70 px-3 py-2 text-xs text-neutral-500">
        {scenes.length} 个场次 · 剧本 {scriptContent.length} 字{source ? ` · 源文本 ${source.length} 字` : ''}
      </div>
    </aside>
  )
}
