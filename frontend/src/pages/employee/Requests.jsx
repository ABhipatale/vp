import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarPlus, ChevronRight, FilePenLine, Plane } from 'lucide-react'
import { toast } from 'sonner'
import { api, errorMessage } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { fmtDate, fmtTime, today } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import CorrectionDialog from './CorrectionDialog'

const LEAVE_TYPES = ['casual', 'sick', 'paid', 'unpaid']

function LeaveDialog({ open, onOpenChange, onDone }) {
  const { t } = useTranslation('employee')
  const [form, setForm] = useState({ leave_type: 'casual', from_date: today(1), to_date: today(1), reason: '' })
  const m = useMutation()
  const submit = async () => {
    await m.run('post', '/me/leaves', form, { success: t('leave.submitted') })
    onOpenChange(false)
    onDone()
  }
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={t('leave.title')} onSubmit={submit} loading={m.loading} submitLabel={t('leave.submit')} size="sm">
      <div className="space-y-4">
        <Field label={t('leave.type')} error={m.errors.leave_type}>
          <Select className="h-10" value={form.leave_type} onChange={(e) => setForm({ ...form, leave_type: e.target.value })}>
            {LEAVE_TYPES.map((k) => <option key={k} value={k}>{t(`leave.types.${k}`)}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('leave.from')} error={m.errors.from_date}><Input type="date" className="h-10" value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value, to_date: e.target.value > form.to_date ? e.target.value : form.to_date })} required /></Field>
          <Field label={t('leave.to')} error={m.errors.to_date}><Input type="date" className="h-10" min={form.from_date} value={form.to_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} required /></Field>
        </div>
        <Field label={t('leave.reason')} required error={m.errors.reason}><Textarea rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required /></Field>
      </div>
    </FormDialog>
  )
}

function ActionCard({ icon: Icon, title, sub, onClick }) {
  return (
    <button onClick={onClick} className="text-left">
      <Card className="flex h-full items-center gap-3 p-4 transition-colors hover:bg-accent/40 active:bg-accent/60">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-muted-foreground"><Icon className="h-[18px] w-[18px]" /></div>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold leading-snug">{title}</p>
          <p className="text-[12px] leading-snug text-muted-foreground">{sub}</p>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </Card>
    </button>
  )
}

export default function Requests() {
  const { t } = useTranslation('employee')
  const leaves = useApi('/me/leaves')
  const corrections = useApi('/me/corrections')
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [corrOpen, setCorrOpen] = useState(false)

  const cancel = async (id) => {
    try { await api.post(`/me/leaves/${id}/cancel`); toast.success(t('requests.cancelled')); leaves.refetch() } catch (e) { toast.error(errorMessage(e)) }
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{t('requests.title')}</h1>
      <div className="grid gap-3 min-[420px]:grid-cols-2">
        <ActionCard icon={CalendarPlus} title={t('requests.applyLeave')} sub={t('requests.applyLeaveSub')} onClick={() => setLeaveOpen(true)} />
        <ActionCard icon={FilePenLine} title={t('requests.fixAttendance')} sub={t('requests.fixAttendanceSub')} onClick={() => setCorrOpen(true)} />
      </div>

      <Tabs defaultValue="leaves">
        <TabsList className="grid h-10 w-full grid-cols-2">
          <TabsTrigger value="leaves" className="justify-center py-1.5">{t('requests.leaves')}</TabsTrigger>
          <TabsTrigger value="corrections" className="justify-center py-1.5">{t('requests.corrections')}</TabsTrigger>
        </TabsList>
        <TabsContent value="leaves">
          {leaves.loading && !leaves.data ? <Skeleton className="h-20 rounded-xl" /> : leaves.data?.length ? (
            <Card className="divide-y">
              {leaves.data.map((l) => (
                <div key={l.id} className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold">{t('requests.leaveTitle', { type: t(`leave.types.${l.leave_type}`), count: Number(l.days) })}</p>
                      <p className="text-[12px] text-muted-foreground">{fmtDate(l.from_date)} → {fmtDate(l.to_date)}</p>
                      <p className="mt-1 text-[12.5px] text-muted-foreground">{l.reason}</p>
                      {l.review_note && <p className="mt-1 text-[12.5px]">{t('requests.admin', { note: l.review_note })}</p>}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusBadge status={l.status} />
                      {l.status === 'pending' && <button onClick={() => cancel(l.id)} className="-mr-2 rounded-md px-2 py-2 text-[12.5px] font-medium text-destructive">{t('common:actions.cancel')}</button>}
                    </div>
                  </div>
                </div>
              ))}
            </Card>
          ) : <Card><EmptyState icon={Plane} title={t('requests.noLeaves')} /></Card>}
        </TabsContent>
        <TabsContent value="corrections">
          {corrections.loading && !corrections.data ? <Skeleton className="h-20 rounded-xl" /> : corrections.data?.length ? (
            <Card className="divide-y">
              {corrections.data.map((c) => (
                <div key={c.id} className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold">{fmtDate(c.date, 'EEE, d MMM yyyy')}</p>
                      <p className="text-[12px] text-muted-foreground tabular">
                        {[c.requested_punch_in_at && t('requests.in', { time: fmtTime(c.requested_punch_in_at) }), c.requested_punch_out_at && t('requests.out', { time: fmtTime(c.requested_punch_out_at) })].filter(Boolean).join(' · ')}
                      </p>
                      <p className="mt-1 text-[12.5px] text-muted-foreground">{c.reason}</p>
                      {c.review_note && <p className="mt-1 text-[12.5px]">{t('requests.admin', { note: c.review_note })}</p>}
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                </div>
              ))}
            </Card>
          ) : <Card><EmptyState icon={FilePenLine} title={t('requests.noCorrections')} /></Card>}
        </TabsContent>
      </Tabs>

      <LeaveDialog open={leaveOpen} onOpenChange={setLeaveOpen} onDone={leaves.refetch} />
      <CorrectionDialog open={corrOpen} onOpenChange={setCorrOpen} onDone={corrections.refetch} />
    </div>
  )
}
