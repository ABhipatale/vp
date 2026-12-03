import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Check, ChevronDown, Copy, ExternalLink, History, Send, Settings as SettingsIcon } from 'lucide-react'
import { toast } from 'sonner'
import { api, errorMessage } from '@/lib/api'
import { cn, fmtDate, fmtDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Avatar, Skeleton } from '@/components/ui/misc'
import { Segmented } from '@/components/ui/tabs'
import { WaBubble, WhatsAppIcon } from './WaBubble'
import { WA_LANGS } from './whatsappContent'

const STATUS_TONE = { sent: 'success', opened: 'info', failed: 'danger', skipped: 'neutral', queued: 'warning' }

function StatusChip({ status, error }) {
  const { t } = useTranslation('finance')
  if (!status) return null
  return (
    <span className="flex min-w-0 flex-col items-end gap-0.5">
      <Badge tone={STATUS_TONE[status] || 'neutral'} dot>{t(`wa.status.${status}`, { defaultValue: status })}</Badge>
      {error && <span className="max-w-[16rem] text-right text-[11px] leading-tight text-destructive">{error}</span>}
    </span>
  )
}

function WorkerRow({ row, mode, state, onOpen, onCopy }) {
  const { t } = useTranslation('finance')
  const [expanded, setExpanded] = useState(false)
  const result = state?.result
  const opened = state?.opened || result?.status === 'opened'
  return (
    <li className="rounded-xl border bg-card p-3 sm:p-3.5">
      <div className="flex items-start gap-2.5">
        <Avatar name={row.employee.name} className="h-8 w-8" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-medium">{row.employee.name}</p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-muted-foreground">
            <span className="tabular">{row.phone || '—'}</span>
            {!row.to && <Badge tone="danger">{t('wa.invalidPhone')}</Badge>}
            <span className="rounded bg-muted px-1.5 py-px text-[10.5px] font-medium uppercase">{row.language}</span>
          </p>
        </div>
        {result && result.status !== 'opened' ? <StatusChip status={result.status} error={result.error} />
          : opened ? <Badge tone="success"><Check className="h-3 w-3" />{t('wa.status.opened')}</Badge> : null}
      </div>

      <WaBubble text={row.body} clamp={!expanded} className="mt-2.5" />
      <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-1.5 flex items-center gap-1 text-[12px] font-medium text-primary sm:hidden">
        <ChevronDown className={cn('h-3.5 w-3.5 transition', expanded && 'rotate-180')} />{expanded ? t('wa.collapse') : t('wa.expand')}
      </button>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {mode === 'link' && (
          <Button size="sm" disabled={!row.to} onClick={() => onOpen(row)}
            className="bg-[#25D366] bg-none text-white shadow-none ring-0 hover:bg-[#1fb857] hover:brightness-100 max-sm:flex-1 dark:bg-[#1fa855]">
            <WhatsAppIcon />{t('wa.open')}<ExternalLink className="!h-3.5 !w-3.5 opacity-70" />
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => onCopy(row)} className={cn(mode === 'link' && 'max-sm:flex-1')}><Copy />{t('wa.copy')}</Button>
      </div>
    </li>
  )
}

/** Last 50 WhatsApp wage messages. */
function MessageHistory() {
  const { t } = useTranslation('finance')
  const [state, setState] = useState({ loading: true, rows: [], error: null })
  useEffect(() => {
    api.get('/company/whatsapp/log', { params: { per_page: 50 } })
      .then((r) => setState({ loading: false, rows: r.data.data, error: null }))
      .catch((e) => setState({ loading: false, rows: [], error: errorMessage(e) }))
  }, [])
  if (state.loading) return <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
  if (state.error) return <p className="text-[13px] text-destructive">{state.error}</p>
  if (!state.rows.length) return <p className="rounded-xl border border-dashed p-8 text-center text-[13px] text-muted-foreground">{t('wa.historyEmpty')}</p>
  return (
    <ul className="divide-y rounded-xl border">
      {state.rows.map((r) => (
        <li key={r.id} className="flex items-center gap-3 px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-medium">{r.employee?.name}</p>
            <p className="truncate text-[11.5px] text-muted-foreground">
              {fmtDateTime(r.created_at)} · {fmtDate(r.period_start, 'd MMM')} – {fmtDate(r.period_end, 'd MMM')} · <span className="uppercase">{r.language}</span>
            </p>
          </div>
          <StatusChip status={r.status} error={r.status === 'failed' ? r.error : null} />
        </li>
      ))}
    </ul>
  )
}

/**
 * Wage-message dialog: drafts a WhatsApp message per worker for the selected period,
 * then either opens WhatsApp (tap Send) or sends automatically via the WhatsApp Business API.
 */
export default function WhatsAppDialog({ open, onOpenChange, employeeIds = [], from, to }) {
  const { t } = useTranslation('finance')
  const [lang, setLang] = useState('auto') // 'auto' = each worker's own language, else an override for everyone
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [view, setView] = useState('drafts') // drafts | history
  const [states, setStates] = useState({}) // per employee: { opened, result }
  const [confirm, setConfirm] = useState(false)
  const [sending, setSending] = useState(false)
  const [sentSummary, setSentSummary] = useState(null)
  const idsKey = employeeIds.join(',')

  useEffect(() => {
    if (open) { setView('drafts'); setStates({}); setSentSummary(null); setLang('auto'); setData(null) }
  }, [open, idsKey, from, to])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.post('/company/whatsapp/preview', { from, to, employee_ids: employeeIds, language: lang === 'auto' ? undefined : lang })
      setData(res.data)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, idsKey, lang])

  useEffect(() => { if (open && view === 'drafts') load() }, [open, view, load])

  const rows = data?.data || []
  const ok = rows.filter((r) => r.ok)
  const skipped = rows.filter((r) => !r.ok)
  const sendable = ok.filter((r) => r.to)
  const mode = data?.mode === 'api' && data?.api_ready ? 'api' : 'link'
  const notReady = data?.mode === 'api' && !data?.api_ready
  const langParam = lang === 'auto' ? undefined : lang

  const copy = async (row) => {
    try { await navigator.clipboard.writeText(row.body); toast.success(t('wa.copied')) } catch { toast.error(t('wa.copyFailed')) }
  }

  const openRow = (row) => {
    window.open(row.link, '_blank', 'noopener,noreferrer')
    setStates((s) => ({ ...s, [row.employee.id]: { ...s[row.employee.id], opened: true } }))
    // log that this message was opened (best-effort)
    api.post('/company/whatsapp/send', { from, to, employee_ids: [row.employee.id], language: langParam, mode: 'link' }).catch(() => {})
  }

  const sendAll = async () => {
    setConfirm(false)
    setSending(true)
    try {
      const res = await api.post('/company/whatsapp/send', { from, to, employee_ids: sendable.map((r) => r.employee.id), language: langParam, mode: 'api' })
      const byId = Object.fromEntries(res.data.results.map((r) => [r.employee_id, { result: r }]))
      setStates((s) => ({ ...s, ...byId }))
      setSentSummary(res.data.summary)
      const { failed } = res.data.summary
      ;(failed ? toast.warning : toast.success)(t('wa.summary', res.data.summary), { description: failed ? t('wa.failedHint') : undefined })
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSending(false)
    }
  }

  const period = useMemo(() => `${fmtDate(from, 'd MMM')} – ${fmtDate(to, 'd MMM yyyy')}`, [from, to])

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><WhatsAppIcon className="h-[18px] w-[18px] text-[#25D366]" />{view === 'history' ? t('wa.historyTitle') : t('wa.title')}</DialogTitle>
            <DialogDescription>{period}{view === 'drafts' && data ? ` · ${t('wa.workers', { count: ok.length })}` : ''}</DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            {view === 'history' ? <MessageHistory /> : (
              <>
                <div className="space-y-2.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[12.5px] font-medium text-muted-foreground">{t('wa.language')}</p>
                    <Segmented value={lang} onChange={setLang} className="max-w-full self-start overflow-x-auto"
                      options={[{ value: 'auto', label: t('wa.auto') }, ...WA_LANGS.map((l) => ({ value: l.code, label: l.label }))]} />
                  </div>
                  <p className="text-[12px] leading-relaxed text-muted-foreground">{t('wa.autoHint')}</p>
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-lg border bg-muted/30 px-3 py-2.5 text-[12.5px]">
                  <Badge tone={data?.mode === 'api' ? 'success' : 'info'} dot>{data?.mode === 'api' ? t('wa.mode.api') : t('wa.mode.link')}</Badge>
                  <span className="min-w-0 flex-1 basis-40 text-muted-foreground">{mode === 'api' ? t('wa.apiHint') : t('wa.linkHint')}</span>
                  <Link to="/settings?tab=whatsapp" onClick={() => onOpenChange(false)} className="flex items-center gap-1 font-medium text-primary hover:underline">
                    <SettingsIcon className="h-3.5 w-3.5" />{t('wa.changeInSettings')}
                  </Link>
                </div>

                {notReady && (
                  <div className="flex gap-2.5 rounded-lg border border-warning/30 bg-warning/[0.07] p-3 text-[12.5px]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                    <span>{t('wa.notReady')}</span>
                  </div>
                )}

                {error && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-[13px] text-destructive">{error} <button className="font-semibold underline" onClick={load}>{t('common:actions.retry')}</button></p>}

                {loading && !data ? (
                  <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-44 rounded-xl" />)}</div>
                ) : (
                  <>
                    <ul className={cn('space-y-3', loading && 'opacity-60')}>
                      {ok.map((r) => (
                        <WorkerRow key={r.employee.id} row={r} mode={mode} state={states[r.employee.id]} onOpen={openRow} onCopy={copy} />
                      ))}
                    </ul>
                    {data && ok.length === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-[13px] text-muted-foreground">{t('wa.empty')}</p>}
                    {skipped.length > 0 && (
                      <div className="rounded-xl border border-dashed p-3">
                        <p className="mb-1.5 text-[12px] font-semibold text-muted-foreground">{t('wa.skippedTitle')}</p>
                        <ul className="space-y-1 text-[12.5px]">
                          {skipped.map((r) => <li key={r.employee.id} className="flex flex-wrap justify-between gap-x-3"><span className="font-medium">{r.employee.name}</span><span className="text-muted-foreground">{r.error}</span></li>)}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </DialogBody>

          <DialogFooter className="sm:items-center">
            {view === 'history' ? (
              <Button variant="outline" onClick={() => setView('drafts')}>{t('wa.back')}</Button>
            ) : (
              <>
                <Button variant="ghost" className="sm:mr-auto" onClick={() => setView('history')}><History />{t('wa.history')}</Button>
                {sentSummary && <p className="text-[12.5px] text-muted-foreground sm:mr-2">{t('wa.summary', sentSummary)}</p>}
                <Button variant="outline" onClick={() => onOpenChange(false)}>{sentSummary ? t('wa.done') : t('common:actions.close')}</Button>
                {mode === 'api' && !sentSummary && (
                  <Button disabled={!sendable.length || loading} loading={sending} onClick={() => setConfirm(true)}>
                    <Send />{t('wa.sendAll', { count: sendable.length })}
                  </Button>
                )}
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={t('wa.confirmTitle')} description={t('wa.confirmText', { count: sendable.length })}
        confirmLabel={t('wa.confirmBtn')} loading={sending} onConfirm={sendAll} />
    </>
  )
}
