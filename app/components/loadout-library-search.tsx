import { Search, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { cn } from '~/lib/utils';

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
    onSearch('');
  }

  return (
    <form
      role="search"
      className="relative col-span-8 row-start-2 min-w-0 lg:col-span-1 lg:row-start-1"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(value.trim());
      }}
    >
      <Input
        type="search"
        aria-label="Search loadouts"
        placeholder="Search…"
        autoComplete="off"
        enterKeyHint="search"
        className={cn(
          'h-11 pl-11 text-base lg:h-10 lg:text-sm [&::-webkit-search-cancel-button]:hidden',
          value && 'pr-11',
        )}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <Button
        type="submit"
        variant="ghost"
        size="icon"
        aria-label="Search"
        className="absolute inset-y-0 left-0 h-11 w-11 text-muted-foreground lg:h-10"
      >
        <Search aria-hidden="true" />
      </Button>
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Clear search"
          className="absolute inset-y-0 right-0 h-11 w-11 text-muted-foreground lg:h-10"
          onClick={clearSearch}
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </form>
  );
}
