import type { Ref } from 'react';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import './catalogue-search.css';

export function CatalogueSearchForm({ label, value, onChange, onSearch, inputRef }: {
  label: string; value: string; onChange: (value: string) => void;
  onSearch: (term: string) => void; inputRef?: Ref<HTMLInputElement>;
}) {
  return <form className="fx-catalogue-form" role="search" aria-label={label}
    onSubmit={event => { event.preventDefault(); onSearch(value.trim()); }}>
    <input ref={inputRef} type="search" name="q" aria-label={label} placeholder={label}
      value={value} onChange={event => onChange(event.target.value)} />
    <button type="submit" className="fx-button fx-primary" aria-label="Search" disabled={!value.trim()}>
      <Search size={19} aria-hidden="true" /><span>Search</span>
    </button>
  </form>;
}

export function SearchPagination({ page, totalPages, onChange }: {
  page: number; totalPages: number; onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return <nav className="fx-search-pagination" aria-label="Search result pages">
    <button type="button" className="fx-button" disabled={page <= 1} onClick={() => onChange(page - 1)}><ArrowLeft size={17} aria-hidden="true" />Previous</button>
    <span>Page {page} of {totalPages}</span>
    <button type="button" className="fx-button" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next<ArrowRight size={17} aria-hidden="true" /></button>
  </nav>;
}
