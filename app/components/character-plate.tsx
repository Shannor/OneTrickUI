import type { Character } from '~/api';
import { cn } from '~/lib/utils';

export interface CharacterPlateOptions {
  isChecked: boolean;
  shouldGrayOut: boolean;
  isCompact: boolean;
  interactive: boolean;
}

export interface CharacterPlateProps {
  character: Character;
  options?: Partial<CharacterPlateOptions>;
}

export function CharacterPlate({ character, options }: CharacterPlateProps) {
  const isChecked = Boolean(options?.isChecked);
  const isCompact = Boolean(options?.isCompact);
  const shouldGrayOut = !isChecked && options?.shouldGrayOut !== false;
  const interactive = Boolean(options?.interactive);

  return (
    <div
      className={cn(
        'group relative flex w-full min-w-0 flex-row items-center justify-between overflow-hidden rounded-md border-2 bg-zinc-900 p-2 transition-all',
        isCompact
          ? 'h-12 pl-12 pr-2.5 sm:h-14 sm:pl-20 sm:pr-4 xl:h-[75px] xl:pl-24'
          : 'h-[75px] pl-16 pr-3 sm:pl-24 sm:pr-4',
        isChecked
          ? 'border-primary shadow-md'
          : cn(
              'border-transparent hover:border-muted-foreground/40',
              interactive && 'cursor-pointer',
            ),
      )}
    >
      {character.emblemBackgroundURL && (
        <div
          aria-hidden="true"
          style={{
            backgroundImage: `url(${character.emblemBackgroundURL})`,
            backgroundSize: 'cover',
            backgroundPosition: 'left center',
          }}
          className={cn(
            'pointer-events-none absolute inset-0 transition-all',
            shouldGrayOut
              ? 'opacity-70 grayscale group-hover:opacity-95 group-hover:grayscale-0'
              : 'opacity-100 grayscale-0',
          )}
        />
      )}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 transition-colors',
          isChecked
            ? 'bg-gradient-to-r from-black/20 via-black/30 to-black/55'
            : 'bg-black/55 group-hover:bg-black/35',
        )}
      />

      <div className="relative z-10 my-auto grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-1.5 gap-y-0.5 pr-2 sm:gap-x-2">
        <h2
          className={cn(
            'col-span-2 shrink-0 font-sans font-bold leading-tight tracking-wider text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:col-span-1 sm:col-start-1 sm:row-start-1',
            isCompact
              ? 'text-sm sm:text-base xl:text-lg'
              : 'text-base sm:text-lg',
          )}
        >
          {character.class}
        </h2>
        {character.currentTitle && (
          <span
            className={cn(
              'col-start-2 row-start-2 max-w-full justify-self-start truncate rounded bg-black/60 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-yellow-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:col-start-2 sm:row-start-1',
              isCompact && 'hidden sm:inline-block',
            )}
          >
            {character.currentTitle}
          </span>
        )}
        <span
          className={cn(
            'col-start-1 row-start-2 shrink-0 text-xs font-medium leading-tight text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:col-span-2 sm:col-start-1 sm:row-start-2',
            isCompact && 'hidden sm:block',
          )}
        >
          {character.race}
        </span>
      </div>

      <div
        className={cn(
          'relative z-10 my-auto shrink-0 font-extrabold text-yellow-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]',
          isCompact ? 'text-sm sm:text-lg xl:text-xl' : 'text-lg sm:text-xl',
        )}
      >
        {character.light?.toString()}
      </div>
    </div>
  );
}
