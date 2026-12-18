import { Radio, RefreshCw, RotateCcw, User, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { CharacterItem } from '~/components/character-item';
import { Button } from '~/components/ui/button';
import { cn } from '~/lib/utils';

import { useFireteam } from './fireteam-context';
import { useFireteamMember } from './fireteam-member-context';

function getMemberCardBorderClass(
  isActive: boolean,
  isSelectedForBulk: boolean,
): string {
  if (isActive) {
    return 'border-primary/50';
  }
  if (isSelectedForBulk) {
    return 'border-primary/40';
  }
  return 'border-border';
}

export function MemberBulkToggle() {
  const { isSubmitting, trackComp, toggleMemberBulkSelect } = useFireteam();
  const {
    member,
    memberKey,
    isSelectedCharActive,
    hasAnyActive,
    isReadyToStart,
    isSelectedForBulk,
    willEnableComp,
  } = useFireteamMember();

  if (
    (isSelectedCharActive || (trackComp && hasAnyActive)) &&
    !willEnableComp
  ) {
    return null;
  }

  const isDisabled = isSubmitting || (!isReadyToStart && !willEnableComp);

  return (
    <label
      className={cn(
        'inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors',
        isSelectedForBulk
          ? 'border-primary/40 bg-primary/10 text-primary'
          : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground',
        isDisabled && 'cursor-not-allowed opacity-50',
      )}
    >
      <input
        type="checkbox"
        checked={isSelectedForBulk}
        disabled={isDisabled}
        onChange={(e) => toggleMemberBulkSelect(memberKey, e.target.checked)}
        aria-label={`Include ${member.displayName} ${willEnableComp ? 'for Competitive tracking' : 'in Fireteam start'}`}
        className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary"
      />
      <span>{willEnableComp ? 'Include for Comp' : 'Include'}</span>
    </label>
  );
}

export function MemberCardHeader() {
  const { member, memberKey, effectiveCharId } = useFireteamMember();

  const profilePath = effectiveCharId
    ? `/profile/${memberKey}/c/${effectiveCharId}`
    : `/profile/${memberKey}`;

  return (
    <div className="flex items-center justify-between gap-2 border-b pb-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <User className="h-5 w-5" />
        </div>
        <Link
          to={profilePath}
          className="truncate text-lg font-bold tracking-tight transition-colors hover:text-primary"
        >
          {member.displayName}
        </Link>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <MemberBulkToggle />
      </div>
    </div>
  );
}

function AutoMemberCharacterSelector() {
  const { selectMemberCharacter } = useFireteam();
  const { member, memberKey, effectiveCharId, isAutoTarget, isPinned } =
    useFireteamMember();
  const characters = member.characters ?? [];
  const pinnedCharacter = effectiveCharId
    ? characters.find((character) => character.id === effectiveCharId)
    : undefined;
  const radioGroupName = `fireteam-character-${memberKey}`;

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        aria-pressed={isAutoTarget}
        onClick={() => selectMemberCharacter(memberKey, null)}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors',
          isAutoTarget
            ? 'border-primary bg-primary/10 text-foreground'
            : 'border-border bg-muted/30 text-muted-foreground hover:border-border/80 hover:text-foreground',
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Radio
            className={cn(
              'h-4 w-4 shrink-0',
              isAutoTarget ? 'text-primary' : 'text-muted-foreground',
            )}
          />
          <div className="flex min-w-0 flex-col">
            <span className="text-sm font-semibold leading-tight text-foreground">
              Auto (Online Guardian)
            </span>
            <span className="text-xs text-muted-foreground">
              {isAutoTarget
                ? 'Detects active Guardian when started'
                : `Pinned to ${pinnedCharacter?.class || 'Guardian'} · Click to reset to Auto`}
            </span>
          </div>
        </div>
        {isAutoTarget ? (
          <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
            Selected
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </span>
        )}
      </button>

      {characters.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {isPinned ? 'Pinned Guardian' : 'Or pin a Guardian'}
          </span>
          <div className="flex flex-col gap-2.5">
            {characters.map((character) => (
              <CharacterItem
                key={character.id}
                character={character}
                name={radioGroupName}
                isChecked={effectiveCharId === character.id}
                onClick={(selected) =>
                  selectMemberCharacter(memberKey, selected.id)
                }
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ResolvedMemberCharacterSelector() {
  const { selectMemberCharacter } = useFireteam();
  const {
    member,
    memberKey,
    defaultCharId,
    effectiveCharId,
    isPinned,
    hasAnyActive,
  } = useFireteamMember();
  const characters = member.characters ?? [];
  const [prevDefaultCharId, setPrevDefaultCharId] = useState(defaultCharId);
  const [isExpanded, setIsExpanded] = useState(false);

  if (defaultCharId !== prevDefaultCharId) {
    setPrevDefaultCharId(defaultCharId);
    setIsExpanded(false);
  }

  const selectedCharacter = characters.find((c) => c.id === effectiveCharId);
  const visibleCharacters =
    isExpanded || !selectedCharacter
      ? characters
      : characters.filter((c) => c.id === effectiveCharId);
  const radioGroupName = `fireteam-character-${memberKey}`;
  const isLiveCurrentCharacter =
    !hasAnyActive &&
    !isPinned &&
    Boolean(member.currentCharacterId) &&
    effectiveCharId === member.currentCharacterId;

  return (
    <div className="flex w-full flex-col gap-3">
      {isLiveCurrentCharacter && !isExpanded && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-primary">
            <Radio className="h-3.5 w-3.5 shrink-0" />
            <span>Online Guardian</span>
          </span>
          <button
            type="button"
            onClick={() => selectMemberCharacter(memberKey, null)}
            className="font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline"
          >
            Use Auto
          </button>
        </div>
      )}

      {isPinned && !isExpanded && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">
            Pinned for this start
          </span>
          <button
            type="button"
            onClick={() =>
              selectMemberCharacter(memberKey, hasAnyActive ? defaultCharId : null)
            }
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            <span>
              {hasAnyActive
                ? 'Back to Active Guardian'
                : 'Reset to Auto (Online Guardian)'}
            </span>
          </button>
        </div>
      )}

      {!hasAnyActive && isExpanded && (
        <button
          type="button"
          onClick={() => {
            selectMemberCharacter(memberKey, null);
            setIsExpanded(false);
          }}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-left text-xs transition-colors hover:border-border/80 hover:text-foreground"
        >
          <span className="flex items-center gap-2 font-semibold text-foreground">
            <Radio className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span>Auto (Online Guardian)</span>
          </span>
          <span className="text-muted-foreground">Detect at start</span>
        </button>
      )}

      <div className="flex flex-col justify-center gap-3">
        {visibleCharacters.map((character) => (
          <CharacterItem
            key={character.id}
            character={character}
            name={radioGroupName}
            isChecked={effectiveCharId === character.id}
            onClick={(selected) => {
              selectMemberCharacter(memberKey, selected.id);
              setIsExpanded(false);
            }}
          />
        ))}
      </div>

      {characters.length > 1 && selectedCharacter && (
        <>
          {isExpanded ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                selectMemberCharacter(memberKey, defaultCharId);
                setIsExpanded(false);
              }}
              className="w-full gap-1 font-medium text-muted-foreground"
            >
              <X className="h-4 w-4" />
              Cancel
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsExpanded(true)}
              className="w-full gap-2 font-medium"
            >
              <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
              Swap Guardian
            </Button>
          )}
        </>
      )}
    </div>
  );
}

export function MemberCharacterSelector() {
  const { defaultCharId, isAutoTarget } = useFireteamMember();

  if (!defaultCharId || isAutoTarget) {
    return <AutoMemberCharacterSelector />;
  }

  return <ResolvedMemberCharacterSelector />;
}

export interface FireteamMemberCardProps {
  children?: ReactNode;
}

export function FireteamMemberCard({ children }: FireteamMemberCardProps) {
  const { isSelectedCharActive, isSelectedForBulk } = useFireteamMember();

  return (
    <div
      className={cn(
        'flex flex-col justify-between gap-5 rounded-xl border bg-card p-5 shadow-sm transition-all hover:border-border/80',
        getMemberCardBorderClass(isSelectedCharActive, isSelectedForBulk),
      )}
    >
      {children}
    </div>
  );
}
