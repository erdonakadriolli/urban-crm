import { useState } from 'react'
import Modal from '../Modal'
import FormInput from '../FormInput'
import { validateEmail } from '../../utils/formatters'

function getInitialContactForm(contact, defaultBusinessId) {
  if (contact) {
    return {
      first_name: contact.first_name || '',
      last_name: contact.last_name || '',
      email: contact.email || '',
      phone: contact.phone || '',
      position: contact.position || '',
      business_id: String(contact.business_id || ''),
      contact_type: contact.contact_type || 'Primary',
      notes: contact.notes || '',
    }
  }
  return {
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    position: '',
    business_id: defaultBusinessId ? String(defaultBusinessId) : '',
    contact_type: 'Primary',
    notes: '',
  }
}

function ContactFormInner({ onClose, onSubmit, contact, businesses = [], defaultBusinessId = '', options, saving }) {
  const [form, setForm] = useState(() => getInitialContactForm(contact, defaultBusinessId))
  const [errors, setErrors] = useState({})

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }))
  }

  const validate = () => {
    const next = {}
    if (!form.first_name.trim()) next.first_name = 'First name is required.'
    if (!form.last_name.trim()) next.last_name = 'Last name is required.'
    if (!form.business_id) next.business_id = 'Associated business is required.'
    if (form.email && !validateEmail(form.email)) next.email = 'Enter a valid email address.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!validate()) return
    onSubmit({ ...form, business_id: Number(form.business_id) })
  }

  const businessOptions = businesses.map((b) => ({ value: String(b.id), label: b.name }))

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={contact ? 'Edit Contact' : 'Add New Contact'}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="contact-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : contact ? 'Save Changes' : 'Create Contact'}
          </button>
        </>
      }
    >
      <form id="contact-form" onSubmit={handleSubmit} noValidate>
        <div className="form-grid">
          <FormInput label="First Name" name="first_name" value={form.first_name} onChange={handleChange} required error={errors.first_name} placeholder="e.g. Martin" />
          <FormInput label="Last Name" name="last_name" value={form.last_name} onChange={handleChange} required error={errors.last_name} placeholder="e.g. Keller" />
          <FormInput label="Email" name="email" type="email" value={form.email} onChange={handleChange} error={errors.email} placeholder="name@company.com" />
          <FormInput label="Phone Number" name="phone" value={form.phone} onChange={handleChange} placeholder="+1 555-0199" />
          <FormInput label="Position / Job Title" name="position" value={form.position} onChange={handleChange} placeholder="e.g. Operations Manager" />
          <FormInput label="Contact Type" name="contact_type" type="select" value={form.contact_type} onChange={handleChange} options={options?.contact_types?.length ? options.contact_types : ['Primary', 'Decision Maker', 'Billing', 'Technical', 'General']} />
          <FormInput label="Associated Business" name="business_id" type="select" value={form.business_id} onChange={handleChange} required error={errors.business_id} options={businessOptions} emptyOptionLabel="Select a business..." fullWidth />
          <FormInput label="Notes" name="notes" type="textarea" value={form.notes} onChange={handleChange} placeholder="Communication preferences or relationship notes..." fullWidth />
        </div>
      </form>
    </Modal>
  )
}

export default function ContactFormModal(props) {
  if (!props.isOpen) return null
  return <ContactFormInner key={`${props.contact?.id ?? 'new'}-${props.defaultBusinessId ?? ''}`} {...props} />
}
