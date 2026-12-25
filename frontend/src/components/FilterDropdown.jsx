export default function FilterDropdown({
  label,
  value,
  onChange,
  options = [],
  allLabel,
  ariaLabel,
}) {
  return (
    <select
      className="filter-select"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel || label}
    >
      <option value="">{allLabel || `All ${label}`}</option>
      {options.map((opt) => {
        const val = typeof opt === 'object' ? opt.value : opt
        const text = typeof opt === 'object' ? opt.label : opt
        return (
          <option key={val} value={val}>
            {text}
          </option>
        )
      })}
    </select>
  )
}
