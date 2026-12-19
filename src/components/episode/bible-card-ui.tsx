'use client'
import { Loader2, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * 角色/场景/道具三类卡共用的圣经呈现文案与状态组件。
 * 定版口径：圣经随描述一起生成，正常资产直接展示结构化字段可逐字段微调；
 * 只有存量无圣经资产才提示生成，且必须用户点击并确认后才调用 AI（进页面绝不自动跑）。
 */

export function BibleGenerateConfirm(props: {
  kindLabel: string
  fieldsHint: string
  completing: boolean
  disabled?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const { kindLabel, fieldsHint, completing, disabled, onConfirm, onCancel } = props
  return (
    <div className="space-y-2 rounded-md border border-amber-300/60 bg-amber-50 p-2 dark:border-amber-500/30 dark:bg-amber-500/10">
      <p className="text-[11px] text-amber-900 dark:text-amber-200">
        确认后将基于现有描述生成{kindLabel}圣经（{fieldsHint}），生成后可逐字段微调保存。
      </p>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" className="h-7 text-xs" onClick={onConfirm} disabled={completing || disabled}>
          {completing ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}
          {completing ? '生成中…' : '确认生成'}
        </Button>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onCancel} disabled={completing}>
          取消
        </Button>
      </div>
    </div>
  )
}

/** 存量无圣经：只提示 + 「生成圣经」按钮，点击后还要确认才真正调用 AI。 */
export function BibleLegacyNotice(props: {
  kindLabel: string
  fieldsHint: string
  confirming: boolean
  completing: boolean
  disabled?: boolean
  onRequest: () => void
  onConfirm: () => void
  onCancel: () => void
}) {
  const { kindLabel, fieldsHint, confirming, completing, disabled, onRequest, onConfirm, onCancel } = props
  return (
    <div className="space-y-2 px-2.5 pb-2.5">
      <p className="text-[11px] text-muted-foreground">
        存量{kindLabel}暂无圣经，下游一致性只能靠旧描述。圣经不会自动生成，点击下方按钮并确认后，才会基于现有描述生成{fieldsHint}。
      </p>
      {confirming ? (
        <BibleGenerateConfirm
          kindLabel={kindLabel}
          fieldsHint={fieldsHint}
          completing={completing}
          disabled={disabled}
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      ) : (
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onRequest} disabled={completing || disabled}>
          {completing ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}
          {completing ? '生成中…' : '生成圣经'}
        </Button>
      )}
    </div>
  )
}

/** 已有圣经：结构化字段直接展示，说明微调保存与版本/stale 机制。 */
export function BibleEstablishedNote(props: {
  version?: number | null
  dirty?: boolean
  stale?: boolean
}) {
  const { version, dirty, stale } = props
  return (
    <div className="space-y-1">
      <p className="text-[11px] text-muted-foreground">
        圣经随描述同步生成{version && version > 0 ? `（当前 v${version}）` : ''}，可逐字段微调保存；保存后圣经版本更新，下游生成引用新版，已有设定图将标记为需重新生成。
      </p>
      {dirty && (
        <p className="text-[11px] text-amber-600">有未保存微调，保存后圣经版本将更新，已有设定图会标记为需重新生成。</p>
      )}
      {stale && (
        <p className="text-[11px] text-amber-600">
          圣经已更新{version && version > 0 ? `至 v${version}` : ''}，已有设定图建议重新生成，下游将引用新版圣经。
        </p>
      )}
    </div>
  )
}

/** 新建表单：填描述即提示圣经将同步生成，创建后直接展示字段。 */
export function BibleSyncHint(props: { kindLabel: string; hasDescription: boolean }) {
  const { kindLabel, hasDescription } = props
  return (
    <p className="text-xs text-muted-foreground">
      {hasDescription
        ? `创建时将同步生成${kindLabel}圣经，创建后直接展示结构化字段，可逐字段微调保存。`
        : `填写描述后，创建时将同步生成${kindLabel}圣经；不填描述则创建后暂无圣经。`}
    </p>
  )
}
