import React from 'react';
import type { Team } from '~/api';

interface Props {
  teams: Team[];
}
export const TeamScore = ({ teams }: Props) => {
  const alphaId = getAlphaId(teams);
  return (
    <div className="flex flex-row gap-6">
      {teams.map((team) => {
        return (
          <div key={team.id} className="flex flex-row items-baseline gap-3">
            <span
              className="text-lg font-bold tracking-tight data-[result=0]:text-blue-400 data-[result=1]:text-red-400 sm:text-xl"
              data-result={alphaId === team.id ? 0 : 1}
            >
              {alphaId === team.id ? 'Alpha' : 'Bravo'}
            </span>
            <div className="text-2xl font-bold tabular-nums tracking-tight sm:text-3xl">
              {team.score}
            </div>
          </div>
        );
      })}
    </div>
  );
};

function getAlphaId(teams: Team[]): string {
  if (teams.length !== 2) {
    return '';
  }
  const [first, second] = teams;
  const f = Number(first.id);
  const s = Number(second.id);
  return f < s ? first.id : second.id;
}
