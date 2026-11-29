import type { Character } from '~/api';
import { cn } from '~/lib/utils';

interface Options {
  isChecked: boolean;
  shouldGrayOut: boolean;
  isCompact: boolean;
}
interface Props {
  character: Character;
  options?: Partial<Options>;
}
export function CharacterPlate({ character, options }: Props) {
  const isChecked = Boolean(options?.isChecked);
  const shouldGrayOut = !isChecked && options?.shouldGrayOut !== false;

  return (
    <div
      style={{
        height: options?.isCompact ? 45 : 75,
      }}
      className={cn(
        'group relative flex w-full min-w-0 flex-row items-center justify-between overflow-hidden rounded-md border-2 bg-zinc-900 p-2 pl-16 pr-3 transition-all sm:pl-24 sm:pr-4',
        isChecked
          ? 'border-primary shadow-md'
          : 'border-transparent hover:border-muted-foreground/40',
      )}
    >
      {character.emblemBackgroundURL && (
        <img
          src={character.emblemBackgroundURL}
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          decoding="async"
          className={cn(
            'pointer-events-none absolute inset-0 h-full w-full object-cover object-left transition-all',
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
        <h2 className="col-span-2 shrink-0 font-sans text-base font-bold leading-tight tracking-wider text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:col-span-1 sm:col-start-1 sm:row-start-1 sm:text-lg">
          {character.class}
        </h2>
        {character.currentTitle && (
          <span className="col-start-2 row-start-2 max-w-full justify-self-start truncate rounded bg-black/60 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-yellow-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:col-start-2 sm:row-start-1">
            {character.currentTitle}
          </span>
        )}
        <span className="col-start-1 row-start-2 shrink-0 text-xs font-medium leading-tight text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:col-span-2 sm:col-start-1 sm:row-start-2">
          {character.race}
        </span>
      </div>

      <div className="relative z-10 my-auto shrink-0 text-lg font-extrabold text-yellow-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:text-xl">
        {character.light?.toString()}
      </div>
    </div>
  );
}

export default CharacterPlate;
