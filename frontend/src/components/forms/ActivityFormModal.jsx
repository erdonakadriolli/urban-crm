import { useMemo, useState } from 'react'
import Modal from '../Modal'
import FormInput from '../FormInput'
import { useAuth } from '../../context/AuthContext'
import { toDateTimeLocalValue } from '../../utils/formatters'

function getInitialActivityForm(activity, defaultBusinessId, defaultContactId, defaultLeadId) {
  if (activity) {
    return {
      activity_type: activity.activity_type || 'Follow-up',
      title: activity.title || '',
      description: activity.description || '',
      business_id: activity.business_id ? String(activity.business_id) : '',
      contact_id: activity.contact_id ? String(activity.contact_id) : '',
      lead_id: activity.lead_id ? String(activity.lead_id) : '',
      assigned_user_id: activity.assigned_user_id ? String(activity.assigned_user_id) : '',
      activity_date: toDateTimeLocalValue(activity.activity_date),
      due_date: toDateTimeLocalValue(activity.due_date),
      status: activity.status || 'Pending',
    }
  }
  return {
    activity_type: 'Follow-up',
    title: '',
    description: '',
    business_id: defaultBusinessId ? String(defaultBusinessId) : '',
    contact_id: defaultContactId ? String(defaultContactId) : '',
    lead_id: defaultLeadId ? String(defaultLeadId) : '',
    assigned_user_id: '',
    activity_date: toDateTimeLocalValue(new Date().toISOString()),
    due_date: '',
    status: 'Pending',
  }
}

function ActivityFormInner({
  onClose,
  onSubmit,
  activity,
  businesses = [],
  contacts = [],
  leads = [],
  users = [],
  defaultBusinessId = '',
  defaultContactId = '',
  defaultLeadId = '',
  options,
  saving,
}) {
  const { isAdmin } = useAuth()
  const [form, setForm] = useState(() =>
    getInitialActivityForm(activity, defaultBusinessId, defaultContactId, defaultLeadId)
  )
  const [errors, setErrors] = useState({})

  const filteredContacts = useMemo(() => {
    if (!form.business_id) return contacts
    return contacts.filter((c) => String(c.business_id) === String(form.business_id))
  }, [contacts, form.business_id])

  const filteredLeads = useMemo(() => {
    if (!form.business_id) return leads
    return leads.filter((l) => String(l.business_id) === String(form.business_id))
  }, [leads, form.business_id])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => {
      const next = { ...prev, [name]: value }
      if (name === 'business_id' && value) {
        if (
          prev.contact_id &&
          !contacts.some((c) => String(c.id) === String(prev.contact_id) && String(c.business_id) === String(value))
        ) {
          next.contact_id = ''
        }
        if (
          prev.lead_id &&
          !leads.some((l) => String(l.id) === String(prev.lead_id) && String(l.business_id) === String(value))
        ) {
          next.lead_id = ''
        }
      }
      return next
    })
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }))
  }

  const validate = () => {
    const next = {}
    if (!form.title.trim()) next.title = 'Activity title is required.'
    if (!form.activity_type) next.activity_type = 'Activity type is required.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!validate()) return
    const payload = {
      activity_type: form.activity_type,
      title: form.title.trim(),
      description: form.description || null,
      business_id: form.business_id ? Number(form.business_id) : null,
      contact_id: form.contact_id ? Number(form.contact_id) : null,
      lead_id: form.lead_id ? Number(form.lead_id) : null,
      activity_date: form.activity_date ? new Date(form.activity_date).toISOString() : null,
      due_date: form.due_date ? new Date(form.due_date).toISOString() : null,
      status: form.status,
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
      title={activity ? 'Edit Activity' : 'Log New Activity'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="activity-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : activity ? 'Save Changes' : 'Save Activity'}
          </button>
        </>
      }
    >
      <form id="activity-form" onSubmit={handleSubmit} noValidate>
        <div className="form-grid">
          <FormInput label="Activity Title" name="title" value={form.title} onChange={handleChange} required error={errors.title} placeholder="e.g. Proposal follow-up call" fullWidth />
          <FormInput label="Activity Type" name="activity_type" type="select" value={form.activity_type} onChange={handleChange} required error={errors.activity_type} options={options?.activity_types?.length ? options.activity_types : ['Phone Call', 'Email', 'Meeting', 'Follow-up', 'General Note']} />
          <FormInput label="Status" name="status" type="select" value={form.status} onChange={handleChange} options={options?.activity_statuses?.length ? options.activity_statuses : ['Pending', 'Completed']} />
          <FormInput label="Related Business" name="business_id" type="select" value={form.business_id} onChange={handleChange} options={businesses.map((b) => ({ value: String(b.id), label: b.name }))} emptyOptionLabel="None" />
          <FormInput label="Related Contact" name="contact_id" type="select" value={form.contact_id} onChange={handleChange} options={filteredContacts.map((c) => ({ value: String(c.id), label: `${c.first_name} ${c.last_name}` }))} emptyOptionLabel="None" />
          <FormInput label="Related Lead" name="lead_id" type="select" value={form.lead_id} onChange={handleChange} options={filteredLeads.map((l) => ({ value: String(l.id), label: l.title }))} emptyOptionLabel="None" />
          {isAdmin && (
            <FormInput label="Assigned Employee" name="assigned_user_id" type="select" value={form.assigned_user_id} onChange={handleChange} options={users.map((u) => ({ value: String(u.id), label: u.full_name }))} emptyOptionLabel="Unassigned" />
          )}
          <FormInput label="Activity Date" name="activity_date" type="datetime-local" value={form.activity_date} onChange={handleChange} />
          <FormInput label="Due Date" name="due_date" type="datetime-local" value={form.due_date} onChange={handleChange} />
          <FormInput label="Description" name="description" type="textarea" value={form.description} onChange={handleChange} placeholder="Summary of call, meeting notes, or next steps..." fullWidth />
        </div>
      </form>
    </Modal>
  )
}

export default function ActivityFormModal(props) {
  if (!props.isOpen) return null
  return <ActivityFormInner key={`${props.activity?.id ?? 'new'}-${props.defaultBusinessId ?? ''}-${props.defaultLeadId ?? ''}`} {...props} />
}
