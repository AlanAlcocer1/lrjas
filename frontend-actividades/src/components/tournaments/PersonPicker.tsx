import { useEffect, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { tournamentsApi } from '@/services/tournaments';
import type { PersonRef } from '@/types/tournaments';

/** Buscador de personas LRJAS por nombre o número de asistencia. */
export function PersonSearch({
  onPick,
  placeholder = 'Buscar por nombre o número de asistencia',
  exclude = [],
  id,
}: {
  onPick: (p: PersonRef) => void;
  placeholder?: string;
  exclude?: string[];
  id?: string;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PersonRef[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    const handle = setTimeout(() => {
      tournamentsApi
        .searchPeople(term)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(handle);
  }, [q]);

  const visible = results.filter((r) => !exclude.includes(r.id));

  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
      <Input
        id={id}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        className="pl-9"
        autoComplete="off"
        role="combobox"
        aria-expanded={visible.length > 0}
        aria-autocomplete="list"
      />
      {loading ? (
        <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
      ) : null}
      {visible.length ? (
        <ul
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-border bg-card shadow-lg"
        >
          {visible.map((p) => (
            <li key={p.id} role="option" aria-selected={false}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted focus:bg-muted focus:outline-none"
                onClick={() => {
                  onPick(p);
                  setQ('');
                  setResults([]);
                }}
              >
                <span className="truncate">{p.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">#{p.code}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function PersonChip({ person, onRemove }: { person: PersonRef; onRemove?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs">
      {person.name} <span className="text-muted-foreground">#{person.code}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          className="ml-0.5 rounded-full p-0.5 hover:bg-background"
          aria-label={`Quitar a ${person.name}`}
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}
    </span>
  );
}
