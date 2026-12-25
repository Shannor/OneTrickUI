import { useFireteam } from './fireteam-context';
import {
  FireteamMemberCard,
  MemberCardHeader,
  MemberCharacterSelector,
} from './fireteam-member-card';
import { FireteamMemberProvider } from './fireteam-member-context';
import { MemberSessionStatus } from './member-session-status';
import { UnregisteredMemberCard } from './unregistered-member-card';

export function FireteamMemberGrid() {
  const { memberViews } = useFireteam();

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4">
      {memberViews.map((view) => {
        const key = view.member.membershipId || view.member.id;
        if (!view.isRegistered) {
          return <UnregisteredMemberCard key={key} member={view.member} />;
        }

        return (
          <FireteamMemberProvider key={key} view={view}>
            <FireteamMemberCard>
              <div className="flex flex-col gap-4">
                <MemberCardHeader />
                <MemberCharacterSelector />
              </div>
              <MemberSessionStatus />
            </FireteamMemberCard>
          </FireteamMemberProvider>
        );
      })}
    </div>
  );
}
