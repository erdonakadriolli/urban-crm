import { Search, X } from 'lucide-react'

export default function SearchBar({ value, onChange, placeholder = 'Search records...' }) {
  return (
    <div className="search-bar">
      <Search size={15} className="search-bar-icon" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      {value && (
        <button
          type="button"
          className="search-clear-btn"
          onClick={() => onChange('')}
          aria-label="Clear search"
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}
