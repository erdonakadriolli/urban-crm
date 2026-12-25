export default function FormInput({
  label,
  name,
  type = 'text',
  value,
  onChange,
  required = false,
  error,
  placeholder,
  options = [],
  fullWidth = false,
  min,
  step,
  rows = 3,
  disabled = false,
  emptyOptionLabel,
}) {
  const inputId = `field-${name}`
  const controlClass = `form-control ${error ? 'error' : ''}`

  return (
    <div className={`form-group ${fullWidth ? 'full' : ''}`}>
      {label && (
        <label htmlFor={inputId} className="form-label">
          {label}
          {required && <span className="required">*</span>}
        </label>
      )}

      {type === 'select' ? (
        <select
          id={inputId}
          name={name}
          className={controlClass}
          value={value ?? ''}
          onChange={onChange}
          required={required}
          disabled={disabled}
        >
          {emptyOptionLabel !== undefined && <option value="">{emptyOptionLabel}</option>}
          {options.map((opt) => {
            const optVal = typeof opt === 'object' ? opt.value : opt
            const optLabel = typeof opt === 'object' ? opt.label : opt
            return (
              <option key={optVal} value={optVal}>
                {optLabel}
              </option>
            )
          })}
        </select>
      ) : type === 'textarea' ? (
        <textarea
          id={inputId}
          name={name}
          className={controlClass}
          value={value ?? ''}
          onChange={onChange}
          required={required}
          placeholder={placeholder}
          rows={rows}
          disabled={disabled}
        />
      ) : (
        <input
          id={inputId}
          name={name}
          type={type}
          className={controlClass}
          value={value ?? ''}
          onChange={onChange}
          required={required}
          placeholder={placeholder}
          min={min}
          step={step}
          disabled={disabled}
        />
      )}

      {error && <span className="form-error">{error}</span>}
    </div>
  )
}
