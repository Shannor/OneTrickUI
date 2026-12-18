import type { FC } from 'react';
import type { Character } from '~/api';
import { CharacterPlate } from '~/components/character-plate';

interface Props {
  character: Character;
  isChecked: boolean;
  compactWhenUnchecked?: boolean;
  name?: string;
  onClick?(character: Character): void;
}

export const CharacterItem: FC<Props> = ({
  character,
  isChecked,
  compactWhenUnchecked = false,
  name = 'characterId',
  onClick,
}) => {
  const isCompactUnchecked = compactWhenUnchecked && !isChecked;

  return (
    <label className="block w-full min-w-0">
      <input
        className="pointer-events-none absolute h-0 w-0 opacity-0"
        hidden
        type="radio"
        value={character.id}
        id={character.id}
        checked={isChecked}
        onChange={() => onClick?.(character)}
        name={name}
      />
      <CharacterPlate
        character={character}
        options={{
          isChecked,
          isCompact: isCompactUnchecked,
          interactive: true,
        }}
      />
    </label>
  );
};

