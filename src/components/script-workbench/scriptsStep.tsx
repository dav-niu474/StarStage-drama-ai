'use client'

/**
 * 剧本工坊 · ReelFlow 式呈现（2026-12-29 移植）
 * 左：源文本预览；右：分集 Accordion → 场景卡片。
 * 数据与生成通道沿用星幕现有 workbench，不自动跑 Agent。
 */
import { useScriptWorkbench } from '@/components/script-workbench/use-script-workbench'
import { EmptyState, StatusDot } from '@/components/script-workbench/shared'
import { parseScenes } from '@/components/episode/script-studio/script-parser'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { FileText, Loader2, CheckCircle2, ChevronRight, Clapperboard, Sparkles, RotateCcw, RefreshCw, MapPin, Moon, Sun } from 'lucide-react'

type Workbench = ReturnType<typeof useScriptWorkbench>

export function ScriptsStep({ workbench }: { workbench: Workbench }) {
  const w = workbench
  if (w.activeTab !== 'scripts') return null

  const sourceText = w.chapters.map((c) => `${c.title}\n${c.content}`).join('\n\n')
  const totalScenes = w.episodes.reduce(
    (acc, ep) => acc + (w.episodeScripts[ep.id] ? parseScenes(w.episodeScripts[ep.id]).length : 0),
    0,
  )

  return (
    <div className="space-y-5">
      {/* ReelFlow ViewHeader: 标题 + 元信息 + AI 编剧主按钮 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-semibold">{w.currentDrama?.title || '剧本工坊'}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {[w.currentDrama?.genre, w.currentDrama?.artStyle].filter(Boolean).join(' · ')}
            {w.currentDrama?.genre || w.currentDrama?.artStyle ? ' · ' : ''}
            共 {w.episodes.length} 集{totalScenes ? ` / ${totalScenes} 场` : ''} · 已完成 {w.completedEpisodes} 集（{w.progressPercent}%）
          </p>
        </div>
        <Button
          onClick={w.handleGenerateAll}
          disabled={w.isGenerating || !w.novel}
          className="min-h-[44px] bg-amber-400 font-medium text-stone-950 shadow-[0_0_24px_rgba(251,191,36,0.35)] hover:bg-amber-300"
        >
          {w.isGenerating ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          AI 编剧{w.episodes.length ? '（重新生成）' : ''}
        </Button>
      </div>

      {w.isGenerating && w.generationProgress > 0 && (
        <div className="space-y-1.5">
          <Progress value={w.generationProgress} className="h-2 [&>div]:bg-gradient-to-r [&>div]:from-amber-300 [&>div]:to-orange-400" />
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin text-amber-500" /> 正在拆解剧情结构、提取角色关系、生成分场剧本… {w.generationProgress}%
          </p>
        </div>
      )}

      {!w.dataReady ? (
        <div className="grid gap-4 lg:grid-cols-5">
          <div className="h-[420px] animate-pulse rounded-xl bg-muted/60 lg:col-span-2" />
          <div className="h-[420px] animate-pulse rounded-xl bg-muted/60 lg:col-span-3" />
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
          {/* 左：源文本 */}
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <FileText className="size-4 text-amber-500" /> 源文本（小说）
                </span>
                <span className="text-xs font-normal text-muted-foreground">{sourceText.length} 字 · {w.chapters.length} 章</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[430px] pr-3">
                {sourceText ? (
                  <p className="whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{sourceText}</p>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                    <FileText className="size-10 text-muted-foreground/40" />
                    <p className="text-sm text-muted-foreground">尚未导入源文本</p>
                    <Button variant="link" size="sm" className="text-amber-500" onClick={() => w.setActiveTab('source')}>
                      回到源文本补充原文
                    </Button>
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>

          {/* 右：分集场景 */}
          <div className="space-y-3 lg:col-span-3">
            {/* 生成参数（沿用星幕） */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-muted-foreground">集范围</span>
                <Input type="number" min={1} value={w.episodeRangeStart} onChange={(e) => w.setEpisodeRangeStart(parseInt(e.target.value) || 1)} className="h-7 w-16 text-xs" />
                <span className="text-[10px] text-muted-foreground">至</span>
                <Input type="number" min={1} value={w.episodeRangeEnd} onChange={(e) => w.setEpisodeRangeEnd(parseInt(e.target.value) || 10)} className="h-7 w-16 text-xs" />
              </div>
              <Select value={w.targetDuration} onValueChange={w.setTargetDuration}>
                <SelectTrigger className="h-7 w-28 text-xs"><SelectValue placeholder="单集时长" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="90s">90 秒（竖屏）</SelectItem>
                  <SelectItem value="120s">2 分钟（标准）</SelectItem>
                  <SelectItem value="180s">3 分钟（剧情）</SelectItem>
                  <SelectItem value="300s">5 分钟（长集）</SelectItem>
                </SelectContent>
              </Select>
              <Select value={w.genreStyle} onValueChange={w.setGenreStyle}>
                <SelectTrigger className="h-7 w-24 text-xs"><SelectValue placeholder="题材风格" /></SelectTrigger>
                <SelectContent>
                  {['都市', '古装', '悬疑', '科幻', '甜宠', '复仇', '励志', '校园'].map((g) => (
                    <SelectItem key={g} value={g}>{g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={w.targetPlatform} onValueChange={w.setTargetPlatform}>
                <SelectTrigger className="h-7 w-28 text-xs"><SelectValue placeholder="目标平台" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="douyin">抖音</SelectItem>
                  <SelectItem value="kuaishou">快手</SelectItem>
                  <SelectItem value="wechat">微信视频号</SelectItem>
                  <SelectItem value="long">长视频平台</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={w.loadScriptStatus}>
                <RefreshCw className="size-3" />刷新状态
              </Button>
            </div>

            {w.episodes.length > 0 && w.episodes.every((ep) => ep.scriptStatus === 'completed') && (
              <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <CheckCircle2 className="size-4 text-emerald-500" /> 全部 {w.episodes.length} 集剧本已生成完毕，可以进入管线制作
                </span>
                <Button size="sm" className="gap-1" onClick={() => w.selectedDramaId && w.navigateToEpisode(w.selectedDramaId, w.episodes[0].id)}>
                  进入第一集制作 <ChevronRight className="size-3.5" />
                </Button>
              </div>
            )}

            {w.episodes.length === 0 ? (
              <EmptyState
                icon={<Sparkles className="size-10 text-amber-500" />}
                title="还没有剧本结构"
                description={sourceText ? '点击右上角「AI 编剧」，把源文本拆解为分集剧本与场景。' : '导入源文本后即可进行 AI 编剧拆解。'}
                actionLabel={sourceText ? '立即 AI 编剧' : '去导入源文本'}
                onAction={() => (sourceText ? w.handleGenerateAll() : w.setActiveTab('source'))}
                disabled={w.isGenerating}
              />
            ) : (
              <Accordion type="multiple" defaultValue={w.episodes.slice(0, 1).map((ep) => `ep-${ep.id}`)} className="space-y-3">
                {w.episodes.map((ep) => {
                  const script = w.episodeScripts[ep.id]
                  const scenes = script ? parseScenes(script) : []
                  return (
                    <AccordionItem key={ep.id} value={`ep-${ep.id}`} className="rounded-xl border px-4">
                      <AccordionTrigger className="py-4 text-left hover:no-underline" onClick={() => { if (!script) w.handleViewEpisodeScript(ep.id) }}>
                        <span className="flex flex-wrap items-center gap-2">
                          <Badge className="border-none bg-amber-400/15 font-semibold text-amber-600 dark:text-amber-300">第 {ep.episodeNumber} 集</Badge>
                          <span className="font-medium">{w.getEpisodeDisplayTitle(ep)}</span>
                          <StatusDot status={ep.scriptStatus} />
                          <span className="text-xs text-muted-foreground">{scenes.length ? `${scenes.length} 场` : ''}</span>
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="space-y-3 pb-4">
                        <div className="flex justify-end gap-2">
                          <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" disabled={w.regeneratingEp === ep.id || w.isGenerating} onClick={() => w.handleRegenerateEpisode(ep.id)}>
                            {w.regeneratingEp === ep.id ? <Loader2 className="size-3 animate-spin" /> : <RotateCcw className="size-3" />} 重新生成
                          </Button>
                          <Button size="sm" className="h-7 gap-1 text-xs" disabled={ep.scriptStatus !== 'completed'} onClick={() => w.selectedDramaId && w.navigateToEpisode(w.selectedDramaId, ep.id)}>
                            <Clapperboard className="size-3" /> 进入制作
                          </Button>
                        </div>
                        {!script ? (
                          <div className="flex items-center justify-center py-6"><Loader2 className="size-4 animate-spin text-muted-foreground" /></div>
                        ) : scenes.length === 0 ? (
                          <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted/30 p-3 font-sans text-xs leading-relaxed">{script}</pre>
                        ) : (
                          scenes.map((sc, i) => {
                            const TimeIcon = /夜|晚|昏/.test(sc.time) ? Moon : Sun
                            return (
                              <div key={i} className="rounded-lg border bg-muted/20 p-3.5 transition-colors hover:border-amber-500/40">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge variant="outline">场次 {sc.label || i + 1}</Badge>
                                  <Badge variant="outline" className="border-emerald-500/40 text-emerald-600 dark:text-emerald-300">
                                    <MapPin className="size-3" /> {sc.name || '未标注地点'}
                                  </Badge>
                                  <Badge variant="outline" className="border-sky-500/40 text-sky-600 dark:text-sky-300">
                                    <TimeIcon className="size-3" /> {sc.time || '—'}
                                  </Badge>
                                </div>
                                <p className="mt-2 line-clamp-3 whitespace-pre-wrap rounded-md bg-background/60 p-2.5 text-xs leading-relaxed text-muted-foreground">{sc.raw}</p>
                                <div className="mt-3 flex justify-end">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="min-h-[36px] border-amber-500/50 text-amber-600 hover:bg-amber-500/10 dark:text-amber-300"
                                    disabled={ep.scriptStatus !== 'completed'}
                                    onClick={() => w.selectedDramaId && w.navigateToEpisode(w.selectedDramaId, ep.id)}
                                  >
                                    <Clapperboard className="size-4" /> 进入本集生成分镜
                                  </Button>
                                </div>
                              </div>
                            )
                          })
                        )}
                      </AccordionContent>
                    </AccordionItem>
                  )
                })}
              </Accordion>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
