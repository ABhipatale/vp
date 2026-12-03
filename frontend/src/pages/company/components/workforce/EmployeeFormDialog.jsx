import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/input'
import { Switch } from '@/components/ui/misc'
import { useMutation } from '@/hooks/useMutation'
import { useLookups } from './useLookups'

const blank = {
  employee_code: '', name: '', email: '', phone: '', preferred_language: '', designation: '', department: '', address: '', date_of_birth: '',
  joining_date: '', emergency_contact: '', bank_account: '', bank_ifsc: '', shift_id: '', status: 'active',
  wage_type: 'daily', daily_rate: '', monthly_salary: '', overtime_rate_per_hour: '', paid_leaves_per_month: '0', site_id: '',
  create_login: false, login_email: '', login_password: '',
}

function Section({ title, children }) {
  return (
    <div className="space-y-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </div>
  )
}

/** Create (employee = null) or edit personal details of an employee. */
export default function EmployeeFormDialog({ open, onOpenChange, employee, onSaved }) {
  const { t } = useTranslation('workforce')
  const isEdit = !!employee
  const { sites, shifts, departments } = useLookups()
  const [f, setF] = useState(blank)
  const m = useMutation()
  const e = m.errors

  useEffect(() => {
    if (!open) return
    m.setErrors({})
    if (employee) {
      const pick = Object.fromEntries(Object.keys(blank).map((k) => [k, employee[k] ?? '']))
      setF({ ...blank, ...pick, shift_id: employee.shift_id ?? '', status: employee.status || 'active' })
    } else setF(blank)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, employee])

  const set = (k) => (ev) => setF((p) => ({ ...p, [k]: ev?.target ? ev.target.value : ev }))

  const submit = async () => {
    const personal = ['employee_code', 'name', 'email', 'phone', 'preferred_language', 'designation', 'department', 'address', 'date_of_birth', 'joining_date', 'emergency_contact', 'bank_account', 'bank_ifsc', 'shift_id', 'status']
    const body = Object.fromEntries(personal.map((k) => [k, f[k] === '' ? null : f[k]]))
    let res
    if (isEdit) {
      res = await m.run('put', `/company/employees/${employee.id}`, body, { success: t('form.updated') })
    } else {
      Object.assign(body, {
        wage_type: f.wage_type,
        daily_rate: f.wage_type === 'daily' ? f.daily_rate : null,
        monthly_salary: f.wage_type === 'monthly' ? f.monthly_salary : null,
        overtime_rate_per_hour: f.overtime_rate_per_hour || null,
        paid_leaves_per_month: f.paid_leaves_per_month || 0,
        site_id: f.site_id || null,
        create_login: f.create_login,
        login_email: f.create_login ? f.login_email : null,
        login_password: f.create_login ? f.login_password : null,
      })
      res = await m.run('post', '/company/employees', body, { success: t('form.added') })
    }
    onOpenChange(false)
    onSaved?.(res)
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} size="lg" loading={m.loading} onSubmit={submit}
      title={isEdit ? t('form.editTitle') : t('employees.add')} description={isEdit ? t('form.editText') : t('form.addText')}
      submitLabel={isEdit ? t('common:actions.saveChanges') : t('employees.add')}>
      <div className="space-y-6">
        {e.plan && <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[13px] font-medium text-warning">{e.plan}</div>}
        <Section title={t('detail.personal')}>
          <Field label={t('form.fullName')} required error={e.name}><Input value={f.name} onChange={set('name')} required /></Field>
          <Field label={t('form.code')} required error={e.employee_code}><Input value={f.employee_code} onChange={set('employee_code')} placeholder="EMP001" required /></Field>
          <Field label={t('common:common.phone')} error={e.phone}><Input value={f.phone} onChange={set('phone')} type="tel" /></Field>
          <Field label={t('form.msgLanguage')} error={e.preferred_language} hint={t('form.msgLanguageHint')}>
            <Select value={f.preferred_language || ''} onChange={set('preferred_language')}>
              <option value="">{t('form.msgLanguageDefault')}</option>
              <option value="en">English</option><option value="hi">हिंदी</option><option value="mr">मराठी</option>
            </Select>
          </Field>
          <Field label={t('common:common.email')} error={e.email}><Input value={f.email} onChange={set('email')} type="email" /></Field>
          <Field label={t('form.dob')} error={e.date_of_birth}><Input type="date" value={f.date_of_birth} onChange={set('date_of_birth')} /></Field>
          <Field label={t('form.emergency')} error={e.emergency_contact}><Input value={f.emergency_contact} onChange={set('emergency_contact')} /></Field>
          <Field label={t('common:common.address')} error={e.address} className="sm:col-span-2"><Input value={f.address} onChange={set('address')} /></Field>
        </Section>
        <Section title={t('detail.employment')}>
          <Field label={t('form.designation')} error={e.designation}><Input value={f.designation} onChange={set('designation')} placeholder={t('form.designationPh')} /></Field>
          <Field label={t('form.department')} error={e.department}>
            <Input value={f.department} onChange={set('department')} list="dept-list" placeholder={t('form.departmentPh')} />
            <datalist id="dept-list">{departments.map((d) => <option key={d} value={d} />)}</datalist>
          </Field>
          <Field label={t('form.joiningDate')} error={e.joining_date}><Input type="date" value={f.joining_date} onChange={set('joining_date')} /></Field>
          <Field label={t('form.shift')} error={e.shift_id}>
            <Select value={f.shift_id} onChange={set('shift_id')} placeholder={t('form.companyDefault')}>
              {shifts.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.start_time?.slice(0, 5)}–{s.end_time?.slice(0, 5)})</option>)}
            </Select>
          </Field>
          {isEdit && (
            <Field label={t('common:common.status')} error={e.status}>
              <Select value={f.status} onChange={set('status')}>{['active', 'inactive', 'terminated'].map((s) => <option key={s} value={s}>{t(`common:status.${s}`)}</option>)}</Select>
            </Field>
          )}
          {!isEdit && (
            <Field label={t('form.assignSite')} error={e.site_id}>
              <Select value={f.site_id} onChange={set('site_id')} placeholder={t('common:common.unassigned')}>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
            </Field>
          )}
        </Section>
        {!isEdit && (
          <Section title={t('detail.tabs.salary')}>
            <Field label={t('form.wageType')} required>
              <Select value={f.wage_type} onChange={set('wage_type')}><option value="daily">{t('form.dailyWage')}</option><option value="monthly">{t('form.monthlySalary')}</option></Select>
            </Field>
            {f.wage_type === 'daily'
              ? <Field label={t('form.dailyRate')} required error={e.daily_rate}><Input type="number" min="0" step="0.01" value={f.daily_rate} onChange={set('daily_rate')} required /></Field>
              : <Field label={t('form.monthlySalary')} required error={e.monthly_salary}><Input type="number" min="0" step="0.01" value={f.monthly_salary} onChange={set('monthly_salary')} required /></Field>}
            <Field label={t('form.otRate')} hint={t('form.otRateBlank')} error={e.overtime_rate_per_hour}><Input type="number" min="0" step="0.01" value={f.overtime_rate_per_hour} onChange={set('overtime_rate_per_hour')} /></Field>
            <Field label={t('form.paidLeaves')} error={e.paid_leaves_per_month}><Input type="number" min="0" max="31" value={f.paid_leaves_per_month} onChange={set('paid_leaves_per_month')} /></Field>
          </Section>
        )}
        <Section title={t('form.bank')}>
          <Field label={t('form.bankAccount')} error={e.bank_account}><Input value={f.bank_account} onChange={set('bank_account')} /></Field>
          <Field label="IFSC" error={e.bank_ifsc}><Input value={f.bank_ifsc} onChange={set('bank_ifsc')} /></Field>
        </Section>
        {!isEdit && (
          <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
            <label className="flex items-center justify-between gap-3">
              <span><span className="block text-sm font-medium">{t('form.createLogin')}</span><span className="text-xs text-muted-foreground">{t('form.createLoginText')}</span></span>
              <Switch checked={f.create_login} onCheckedChange={(v) => setF((p) => ({ ...p, create_login: v }))} />
            </label>
            {f.create_login && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('login.email')} required error={e.login_email}><Input type="email" value={f.login_email} onChange={set('login_email')} required /></Field>
                <Field label={t('login.password')} required error={e.login_password} hint={t('login.passwordHint')}><Input type="text" value={f.login_password} onChange={set('login_password')} required /></Field>
              </div>
            )}
          </div>
        )}
      </div>
    </FormDialog>
  )
}
