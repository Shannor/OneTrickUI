import { Search, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';

export function LoadoutLibrarySearch({
  search,
  onSearch,
}: {
  search: string;
  onSearch: (value: string) => void;
}) {
  const [value, setValue] = useState(search);

  function clearSearch() {
    setValue('');
    if (search) onSearch('');
  }

  return (
    <form
      role="search"
      className="flex w-full min-w-0 gap-2 sm:max-w-xl"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(value.trim());
      }}
    >
      <div className="relative min-w-0 flex-1">
        <Input
          type="search"
          aria-label="Search loadouts"
          placeholder="Search loadouts"
          autoComplete="off"
          className="h-11 pr-11 text-base sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Clear search"
            className="absolute inset-y-0 right-0 h-11 w-11 text-muted-foreground"
            onClick={clearSearch}
          >
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
      <Button type="submit" variant="outline" className="h-11">
        <Search aria-hidden="true" />
        Search
      </Button>
    </form>
  );
}
