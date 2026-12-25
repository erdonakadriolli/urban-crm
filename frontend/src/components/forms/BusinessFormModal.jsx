import { useState } from 'react'
import Modal from '../Modal'
import FormInput from '../FormInput'
import { validateEmail } from '../../utils/formatters'

function getInitialBusinessForm(business) {
  if (business) {
    return {
      name: business.name || '',
      registration_number: business.registration_number || '',
      sector: business.sector || 'Consulting',
      size: business.size || 'Small',
      municipality: business.municipality || '',
      address: business.address || '',
      email: business.email || '',
      phone: business.phone || '',
      website: business.website || '',
      description: business.description || '',
      status: business.status || 'Active',
    }
  }
  return {
    name: '',
    registration_number: '',
    sector: 'Consulting',
    size: 'Small',
    municipality: '',
    address: '',
    email: '',
    phone: '',
    website: '',
    description: '',
    status: 'Active',
  }
}

function BusinessFormInner({ onClose, onSubmit, business, options, saving }) {
  const [form, setForm] = useState(() => getInitialBusinessForm(business))
  const [errors, setErrors] = useState({})

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }))
  }

  const validate = () => {
    const next = {}
    if (!form.name.trim()) next.name = 'Business name is required.'
    if (!form.sector.trim()) next.sector = 'Industry / sector is required.'
    if (form.email && !validateEmail(form.email)) next.email = 'Enter a valid email address.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!validate()) return
    onSubmit(form)
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={business ? 'Edit Business' : 'Add New Business'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="business-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : business ? 'Save Changes' : 'Create Business'}
          </button>
        </>
      }
    >
      <form id="business-form" onSubmit={handleSubmit} noValidate>
        <div className="form-grid">
          <FormInput label="Business Name" name="name" value={form.name} onChange={handleChange} required error={errors.name} placeholder="e.g. Nordic Grid Solutions" />
          <FormInput label="Registration Number" name="registration_number" value={form.registration_number} onChange={handleChange} placeholder="e.g. REG-2026-001" />
          <FormInput label="Industry / Sector" name="sector" type="select" value={form.sector} onChange={handleChange} required error={errors.sector} options={options?.sectors?.length ? options.sectors : ['Consulting', 'Technology']} />
          <FormInput label="Business Size" name="size" type="select" value={form.size} onChange={handleChange} options={options?.business_sizes?.length ? options.business_sizes : ['Micro', 'Small', 'Medium', 'Large', 'Enterprise']} />
          <FormInput label="Municipality" name="municipality" type="select" value={form.municipality} onChange={handleChange} options={options?.municipalities || []} emptyOptionLabel="Select municipality..." />
          <FormInput label="Status" name="status" type="select" value={form.status} onChange={handleChange} options={options?.business_statuses?.length ? options.business_statuses : ['Active', 'Prospect', 'Inactive', 'Archived']} />
          <FormInput label="Email" name="email" type="email" value={form.email} onChange={handleChange} error={errors.email} placeholder="contact@company.com" />
          <FormInput label="Phone Number" name="phone" value={form.phone} onChange={handleChange} placeholder="+1 555-0100" />
          <FormInput label="Website" name="website" value={form.website} onChange={handleChange} placeholder="https://company.com" />
          <FormInput label="Address" name="address" value={form.address} onChange={handleChange} placeholder="Street address, suite, floor" />
          <FormInput label="Business Description" name="description" type="textarea" value={form.description} onChange={handleChange} placeholder="Key business activities, advisory needs, or notes..." fullWidth />
        </div>
      </form>
    </Modal>
  )
}

export default function BusinessFormModal(props) {
  if (!props.isOpen) return null
  return <BusinessFormInner key={props.business?.id ?? 'new'} {...props} />
}
