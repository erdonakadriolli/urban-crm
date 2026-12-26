import { useMemo, useState } from 'react'
import Modal from '../Modal'
import FormInput from '../FormInput'
import { useAuth } from '../../context/AuthContext'

function getInitialLeadForm(lead, defaultBusinessId, defaultContactId) {
  if (lead) {
    return {
      title: lead.title || '',
      business_id: String(lead.business_id || ''),
      contact_id: lead.contact_id ? String(lead.contact_id) : '',
      source: lead.source || 'Website',
      status: lead.status || 'New',
      priority: lead.priority || 'Medium',
      estimated_value: lead.estimated_value !== null && lead.estimated_value !== undefined ? String(lead.estimated_value) : '0',
      assigned_user_id: lead.assigned_user_id ? String(lead.assigned_user_id) : '',
      next_follow_up_date: lead.next_follow_up_date || '',
      description: lead.description || '',
    }
  }
  return {
    title: '',
    business_id: defaultBusinessId ? String(defaultBusinessId) : '',
    contact_id: defaultContactId ? String(defaultContactId) : '',
    source: 'Website',
    status: 'New',
    priority: 'Medium',
    estimated_value: '0',
    assigned_user_id: '',
    next_follow_up_date: '',
    description: '',
  }
}

function LeadFormInner({
  onClose,
  onSubmit,
  lead,
  businesses = [],
  contacts = [],
  users = [],
  defaultBusinessId = '',
  defaultContactId = '',
  options,
  saving,
}) {
  const { isAdmin } = useAuth()
  const [form, setForm] = useState(() => getInitialLeadForm(lead, defaultBusinessId, defaultContactId))
  const [errors, setErrors] = useState({})

  const filteredContacts = useMemo(() => {
    if (!form.business_id) return []
    return contacts.filter((c) => String(c.business_id) === String(form.business_id))
  }, [contacts, form.business_id])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => {
      const next = { ...prev, [name]: value }
      if (name === 'business_id' && prev.contact_id) {
        const stillValid = contacts.some(
          (c) => String(c.id) === String(prev.contact_id) && String(c.business_id) === String(value)
        )
        if (!stillValid) next.contact_id = ''
      }
      return next
    })
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }))
  }

  const validate = () => {
    const next = {}
    if (!form.title.trim()) next.title = 'Lead title is required.'
    if (!form.business_id) next.business_id = 'Associated business is required.'
    const val = Number(form.estimated_value)
    if (form.estimated_value !== '' && (!Number.isFinite(val) || val < 0)) {
      next.estimated_value = 'Estimated value must be a valid non-negative number.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!validate()) return
    const payload = {
      ...form,
      business_id: Number(form.business_id),
      contact_id: form.contact_id ? Number(form.contact_id) : null,
      estimated_value: form.estimated_value === '' ? 0 : Number(form.estimated_value),
      next_follow_up_date: form.next_follow_up_date || null,
    }
    if (isAdmin) {
      payload.assigned_user_id = form.assigned_user_id ? Number(form.assigned_user_id) : null
    }
    onSubmit(payload)
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={lead ? 'Edit Lead' : 'Create New Lead'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="lead-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : lead ? 'Save Changes' : 'Create Lead'}
          </button>
        </>
      }
    >
      <form id="lead-form" onSubmit={handleSubmit} noValidate>
        <div className="form-grid">
          <FormInput label="Lead Title" name="title" value={form.title} onChange={handleChange} required error={errors.title} placeholder="e.g. Digital Transformation Advisory" fullWidth />
          <FormInput label="Associated Business" name="business_id" type="select" value={form.business_id} onChange={handleChange} required error={errors.business_id} options={businesses.map((b) => ({ value: String(b.id), label: b.name }))} emptyOptionLabel="Select a business..." />
          <FormInput label="Associated Contact" name="contact_id" type="select" value={form.contact_id} onChange={handleChange} disabled={!form.business_id} options={filteredContacts.map((c) => ({ value: String(c.id), label: `${c.first_name} ${c.last_name}${c.position ? ` — ${c.position}` : ''}` }))} emptyOptionLabel={form.business_id ? 'No contact selected' : 'Select a business first'} />
          <FormInput label="Lead Source" name="source" type="select" value={form.source} onChange={handleChange} options={options?.lead_sources?.length ? options.lead_sources : ['Website', 'Referral', 'Cold Outreach', 'Event', 'Partner', 'Social Media', 'Other']} />
          <FormInput label="Lead Status" name="status" type="select" value={form.status} onChange={handleChange} options={options?.lead_statuses?.length ? options.lead_statuses : ['New', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost']} />
          <FormInput label="Priority" name="priority" type="select" value={form.priority} onChange={handleChange} options={options?.lead_priorities?.length ? options.lead_priorities : ['Low', 'Medium', 'High', 'Urgent']} />
          <FormInput label="Estimated Value (USD)" name="estimated_value" type="number" min="0" step="100" value={form.estimated_value} onChange={handleChange} error={errors.estimated_value} />
          {isAdmin && (
            <FormInput label="Assigned Employee" name="assigned_user_id" type="select" value={form.assigned_user_id} onChange={handleChange} options={users.map((u) => ({ value: String(u.id), label: u.full_name }))} emptyOptionLabel="Unassigned" />
          )}
          <FormInput label="Next Follow-up Date" name="next_follow_up_date" type="date" value={form.next_follow_up_date} onChange={handleChange} />
          <FormInput label="Description" name="description" type="textarea" value={form.description} onChange={handleChange} placeholder="Scope, client goals, and opportunity context..." fullWidth />
        </div>
      </form>
    </Modal>
  )
}

export default function LeadFormModal(props) {
  if (!props.isOpen) return null
  return <LeadFormInner key={`${props.lead?.id ?? 'new'}-${props.defaultBusinessId ?? ''}`} {...props} />
}
