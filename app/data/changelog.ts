export type ChangeType = 'feature' | 'improvement' | 'fix';

export interface ChangelogItem {
  type: ChangeType;
  text: string;
}

export interface ReleaseNote {
  id: string;
  date: string;
  title: string;
  summary?: string;
  changes: ChangelogItem[];
}

export const CHANGELOG: ReleaseNote[] = [
  {
    id: '2027-01-02',
    date: 'January 2, 2027',
    title: 'Lighter, Cookie-Free Analytics',
    changes: [
      {
        type: 'improvement',
        text: 'Switched site traffic insights to cookie-free analytics by removing third-party Google tracking scripts across the app.',
      },
      {
        type: 'fix',
        text: 'Signing out now starts a fresh anonymous session so later browsing is no longer linked to your previous account.',
      },
    ],
  },
  {
    id: '2027-01-01-compare-dock',
    date: 'January 1, 2027',
    title: 'Compare Your Loadouts as You Browse',
    changes: [
      {
        type: 'feature',
        text: 'Use + Compare on your builds in Overview, My Loadouts, Loadout Details, Similar Loadouts, Session Loadouts, or a Match Scoreboard. The Compare Dock keeps up to three builds queued as you browse, so you can compare gear and performance side by side and return to where you left off.',
      },
    ],
  },
  {
    id: '2027-01-01-loadout-filters',
    date: 'January 1, 2027',
    title: 'More room for your loadouts (Preview)',
    changes: [
      {
        type: 'improvement',
        text: 'Switch game modes, search, sort, and filter your Loadouts from a compact toolbar that brings your builds into view sooner on desktop and mobile.',
      },
      {
        type: 'improvement',
        text: 'Switch game modes in Metrics using the same tabs as My Loadouts. The underline shows which mode you’re viewing, and the tabs scroll horizontally when space is tight.',
      },
    ],
  },
  {
    id: '2027-01-01',
    date: 'January 1, 2027',
    title: 'Clearer Loadout Comparisons and Merges',
    changes: [
      {
        type: 'improvement',
        text: 'Similar Loadouts groups your closest matches under High Similarity and broader matches under Base Similarity, so you can decide which builds to combine.',
      },
      {
        type: 'improvement',
        text: 'Before merging, use Review & Confirm to check differences in weapon traits, armor sets and mods, and subclass Supers, Aspects, and Fragments. Older loadouts show when gear details are unavailable.',
      },
    ],
  },
  {
    id: '2026-12-31',
    date: 'December 31, 2026',
    title: 'Review and Restore Merged Builds',
    changes: [
      {
        type: 'feature',
        text: 'Open the Merged tab on your primary loadout to compare gear and match activity since the merge. Restore an archived build and its matches, or make it the primary while keeping the group’s combined match history.',
      },
    ],
  },
  {
    id: '2026-12-30-merged-loadout-tab',
    date: 'December 30, 2026',
    title: 'Merged Sources on Loadout Details (Preview)',
    changes: [
      {
        type: 'feature',
        text: 'In the Merged tab preview, restore an archived loadout with its matches or make it the primary while keeping the group’s combined history.',
      },
      {
        type: 'improvement',
        text: 'Where merged loadout review is enabled, open the Merged tab on your primary loadout and expand an archived source to compare its gear and match activity since the merge.',
      },
    ],
  },
  {
    id: '2026-12-30-session-merge-diffs',
    date: 'December 30, 2026',
    title: 'Gear Differences in Session Merges (Preview)',
    changes: [
      {
        type: 'improvement',
        text: 'Where the comparison preview is enabled, review weapon traits, armor set bonuses and piece counts, and subclass choices before merging Session Loadouts. Older snapshots show when gear details are unavailable.',
      },
    ],
  },
  {
    id: '2026-12-29-armor-mod-diffs',
    date: 'December 29, 2026',
    title: 'Armor Mod Differences in Similar Loadouts (Preview)',
    summary:
      'Where the Similar Loadouts preview is enabled, you can see exactly which armor mod changed in a side-by-side comparison.',
    changes: [
      {
        type: 'feature',
        text: 'The preview shows which armor slot and mod changed (for example, Solar Holster vs. Arc Holster on Legs) in the comparison badge, Compare with Primary panel, and Review & Confirm dialog.',
      },
      {
        type: 'improvement',
        text: 'Stacked duplicate armor mods are counted accurately, and older snapshots missing armor socket details show an explicit Unavailable indicator.',
      },
    ],
  },
  {
    id: '2026-12-29-mobile-loadout-tabs',
    date: 'December 29, 2026',
    title: 'Cleaner Mobile Loadout Tab Bar',
    summary:
      'All four loadout tabs and their count badges now fit cleanly on narrow phone screens without clipping or scrollbars.',
    changes: [
      {
        type: 'fix',
        text: 'Tightened mobile spacing and hid the native horizontal scrollbar on the Loadout detail tab bar so Loadout, Metrics, Sessions, and Similar counts stay visible on 390px screens.',
      },
    ],
  },
  {
    id: '2026-12-25-metrics-discovery',
    date: 'December 25, 2026',
    title: 'Redesigned Character Metrics Discovery Flow',
    summary:
      'Find your strongest builds faster with a focused gear launchpad, guided Gun Type to Weapon drill-down, and in-page loadout previews.',
    changes: [
      {
        type: 'feature',
        text: 'Metrics now opens with a clean discovery launchpad featuring one-tap Quick Filters (leading with your top Exotic armor and Kinetic/Energy weapons), searchable slot pickers, and a clear option to view all matches unfiltered.',
      },
      {
        type: 'feature',
        text: 'Browse Weapon Breakdown as a guided Gun Type -> Frame -> Weapon funnel and click any played weapon to jump straight into its Metrics view and layer companion filters.',
      },
      {
        type: 'improvement',
        text: 'Preview recommended and top-performing loadouts from Map Fit and Map Telemetry inside a slide-over drawer (bottom sheet on mobile) without leaving the Metrics page.',
      },
      {
        type: 'improvement',
        text: 'Metrics now focuses slot dropdowns on specific weapons (while Loadouts keeps weapon type and trait filtering) and shows a clear positive status when a build holds up across every eligible map.',
      },
      {
        type: 'fix',
        text: 'Show a helpful empty state with one-click recovery buttons when a selected time window or game mode has no recorded matches.',
      },
    ],
  },
  {
    id: '2026-12-25',
    date: 'December 25, 2026',
    title: 'Invite Fireteam Members to 1 Trick',
    summary:
      'See teammates in your Destiny 2 fireteam who have not joined 1 Trick yet and invite them with a single click.',
    changes: [
      {
        type: 'feature',
        text: 'Fireteam Overview now shows party members who have not signed in to 1 Trick yet with a "Not on 1 Trick" badge and a one-click Share 1 Trick button to invite them.',
      },
      {
        type: 'improvement',
        text: 'Start Fireteam Sessions automatically skips teammates who have not joined yet so you can start tracking sessions for everyone else without interruption.',
      },
      {
        type: 'fix',
        text: 'Deleting a loadout opened from a filtered Loadouts list now returns you to that same filtered view instead of clearing your active filters.',
      },
      {
        type: 'fix',
        text: 'Map Fit no longer flags maps where you are winning well above your baseline solely due to a slight K/D dip, and swap suggestions skip alternatives with much lower win rates.',
      },
    ],
  },
  {
    id: '2026-12-20',
    date: 'December 20, 2026',
    title: 'Weapon Archetypes in Metrics',
    changes: [
      {
        type: 'feature',
        text: 'Use Gear filters on Character Metrics to choose a frame for each weapon slot and preview the match count before applying. Switch between equipped slots in the insights to compare companion frames and see which maps favor another frame.',
      },
      {
        type: 'fix',
        text: 'Archetype Pairings groups frames by weapon slot, so you can compare alternatives for the same slot. With all three frames selected, Metrics shows eligible map swaps without repeating the selected pairings.',
      },
      {
        type: 'feature',
        text: 'Switch between Gear and Weapon breakdown in Character Metrics. Choose a weapon type and frame in Weapon breakdown to see the guns and companion weapons behind its results.',
      },
    ],
  },
  {
    id: '2026-12-19',
    date: 'December 19, 2026',
    title: 'Loadout Sessions History Tab',
    summary:
      'Jump straight from any loadout to every tracked session where you or another Guardian ran it, complete with match usage and loadout-specific results.',
    changes: [
      {
        type: 'fix',
        text: 'Deleted loadout links now show a clear message with a link back to the Guardian’s loadouts.',
      },
      {
        type: 'fix',
        text: 'Performance charts use neutral labels when you view another Guardian’s sessions or metrics, so it’s clear whose stats you’re seeing.',
      },
      {
        type: 'feature',
        text: 'Open the new Sessions tab on any loadout page to browse every active and completed session that used that loadout, visible to both profile owners and visitors.',
      },
      {
        type: 'feature',
        text: 'See how many matches in each session used that loadout alongside its W-L record and K/D so multi-loadout sessions stay easy to read.',
      },
      {
        type: 'improvement',
        text: 'While signed in, spot when you’re viewing another player’s profile by the sky-blue border around their active Guardian’s emblem.',
      },
    ],
  },
  {
    id: '2026-12-18',
    date: 'December 18, 2026',
    title: 'Clearer Profile Inspection & One-Tap Return. Plus UI Enhancements',
    summary:
      'Always know when you are viewing another Guardian’s profile and jump straight back to your own Overview on desktop or mobile.',
    changes: [
      {
        type: 'improvement',
        text: 'When signed in and browsing another Guardian’s profile on desktop, their navigation links are now framed in a blue Inspecting panel with a prominent Back to My Profile button right below Search.',
      },
      {
        type: 'improvement',
        text: 'On mobile, a slim sticky banner stays pinned beneath the header while viewing another player’s profile so you can always see whose stats are on screen and tap Return to My Profile.',
      },
      {
        type: 'fix',
        text: 'Signed-out visitors browsing a public profile can now jump between that Guardian’s Overview, Sessions, Loadouts, and Metrics directly from the sidebar.',
      },
      {
        type: 'improvement',
        text: 'Simplified Search results, Fireteam cards, Session cards, Similar Loadout headers, and mobile Scoreboards so key stats and actions stand out cleanly without nested boxes.',
      },
      {
        type: 'improvement',
        text: 'Community Sessions now display in a roomier 3-column desktop grid, Loadouts scale to 2 columns on wider screens, and Armor sets transition smoothly across tablet and desktop widths.',
      },
      {
        type: 'improvement',
        text: 'Pagination controls, empty states, section links, and filter bars now share a consistent look and behavior across Sessions, Loadouts, Search, Map Telemetry, and Community pages.',
      },
    ],
  },
  {
    id: '2026-12-17',
    date: 'December 17, 2026',
    title: 'Smarter Fireteam Guardian Detection & Retry Cooldown',
    summary:
      'Start Fireteam sessions on everyone’s active online Guardian automatically, pin a specific Guardian for a run when needed, and see clear retry countdowns if Destiny 2 servers throttle requests.',
    changes: [
      {
        type: 'feature',
        text: 'Fireteam overview now pre-selects your active online Guardian automatically and defaults inactive teammates to Auto (Online Guardian) so sessions start on the Guardian each player is actually playing instead of yesterday’s selection.',
      },
      {
        type: 'improvement',
        text: 'Pin a specific Guardian on any inactive teammate card for a single Fireteam start and reset back to Auto (Online Guardian) in one click.',
      },
      {
        type: 'improvement',
        text: 'Streamlined Fireteam starts around the single Start Fireteam bar and per-card Include toggles, removing redundant per-card Start buttons.',
      },
      {
        type: 'improvement',
        text: 'When Destiny 2 servers throttle or reject a Fireteam start request, Start Fireteam displays a live retry countdown until it is safe to try again.',
      },
    ],
  },
  {
    id: '2026-12-15',
    date: 'December 15, 2026',
    title:
      'Weapon Roll Comparisons, Perk Filtering, Shareable Metrics & Unified Colors',
    summary:
      'Compare weapon rolls head-to-head, filter Metrics by active trait perks, share exact filtered views, flip map rankings, and enjoy unified status and rarity colors.',
    changes: [
      {
        type: 'improvement',
        text: 'Live and active session indicators across Fireteam and Session pages now share a single orange accent so running sessions are easy to spot at a glance.',
      },
      {
        type: 'improvement',
        text: 'Exotic and Legendary weapon and armor names now use higher-contrast yellow and purple styling across loadouts, armor pieces, and tooltips in both Light and Dark mode.',
      },
      {
        type: 'improvement',
        text: 'Win Rate, K/D, Efficiency, match outcome banners, and Similar Loadout diff badges now follow consistent green, red, sky, and slate category colors while preserving true Exotic and Legendary weapon rarity.',
      },
      {
        type: 'feature',
        text: 'Filter character Metrics by active weapon trait perks (such as Kill Clip, Precision Instrument, or Slideshot) globally or scoped to your selected weapon and weapon type, with shareable filter links.',
      },
      {
        type: 'feature',
        text: 'Compare multiple rolls or toggled perk configurations of the same weapon head-to-head on Metrics with a new Roll vs. Roll insight card—complete with Comp/Trials vs. Control/Iron Banner mode leaders, weapon precision crit-kill percentages, and one-click roll focusing.',
      },
      {
        type: 'feature',
        text: 'Share filtered Metrics views with a single click—links now preserve your chosen date range, game mode, weapon, trait perk, roll, and Exotic armor selections, and map filters so friends see the exact same slice.',
      },
      {
        type: 'fix',
        text: 'Toggle map telemetry sorting between descending and ascending order by clicking the active column header on desktop or using the new sort direction button on mobile.',
      },
    ],
  },
  {
    id: '2026-12-14',
    date: 'December 14, 2026',
    title: 'Compare Loadouts, Manage Goals, and Steadier Fireteam Starts',
    changes: [
      {
        type: 'feature',
        text: 'See actionable insight cards when filtering character Metrics by weapon, weapon type, or Exotic armor—highlighting your strongest companion weapon pairing with kill share splits, best Exotic armor pairing, and maps where switching gear outperforms your baseline, with clear sample-size guidance and quick range expansion when a slice needs more matches.',
      },
      {
        type: 'improvement',
        text: 'Filter Metrics across longer timeframes with new Last 3 Months, Last 6 Months, and Last Year date presets, and see gear filter match counts update automatically to reflect your selected date range and game mode.',
      },
      {
        type: 'feature',
        text: 'Filter character Metrics by Kinetic, Energy, or Power weapon or type and Exotic armor to compare gear pairings across your history, with dynamic option narrowing and shareable links.',
      },
      {
        type: 'feature',
        text: 'Hover or tap total kills on Metrics to see a weapon kill-share breakdown alongside Abilities / Other kills for your active filter window.',
      },
      {
        type: 'feature',
        text: 'Compare up to three loadouts by map, mode, and fireteam status. See overall win rates and per-match K/D, switch between stacked bars and compact columns, and open gear details when you need them.',
      },
      {
        type: 'feature',
        text: 'Edit the target of an active rolling K/D or win-rate goal, or abandon it, right from Home.',
      },
      {
        type: 'fix',
        text: 'Keep the delete confirmation dialog open with a clear error message instead of leaving the page if deleting a session or loadout fails.',
      },
      {
        type: 'improvement',
        text: 'Match loadout card titles with session cards for cleaner, more consistent browsing across your builds and sessions.',
      },
      {
        type: 'fix',
        text: 'Starting a session for a single teammate from the Fireteam page now keeps their card and selected Guardian in place if Destiny 2 briefly stops reporting them while swapping characters or loading in, with clear guidance so you can retry right away without refreshing.',
      },
      {
        type: 'fix',
        text: 'Turning on Track Competitive Score and pressing Start Fireteam right after starting sessions without Competitive tracking now upgrades all running teammates in place instead of appearing to clear their active sessions.',
      },
    ],
  },
  {
    id: '2026-12-13',
    date: 'December 13, 2026',
    title: 'Session Weapon Kill Breakdown',
    changes: [
      {
        type: 'feature',
        text: 'See how much each weapon contributed to your session kills, including precision kills and kills from abilities. Filter a session by teammate, mode, or loadout to see how the breakdown changes.',
      },
      {
        type: 'feature',
        text: 'Hover or tap a weapon under By Loadout in Session Metrics to see its kill count, share, and crit percentage for the selected session matches.',
      },
    ],
  },
  {
    id: '2026-12-12',
    date: 'December 12, 2026',
    title: 'Crucible Performance Goals',
    changes: [
      {
        type: 'feature',
        text: 'Pick a rolling K/D or win-rate target, start tracking from your goals, and check your progress after a Crucible session.',
      },
    ],
  },
  {
    id: '2026-12-11',
    date: 'December 11, 2026',
    title: 'Start a Session from Home',
    changes: [
      {
        type: 'feature',
        text: 'See your equipped build on Home even when you’re offline. Capture your equipped loadout when you start a session, revisit a loadout you’ve tracked before, and see your match count, K/D, and win rate for up to 50 recent Crucible matches.',
      },
    ],
  },
  {
    id: '2026-12-09',
    date: 'December 9, 2026',
    title: 'Competitive Tracking for Active Fireteams',
    changes: [
      {
        type: 'improvement',
        text: 'Use Start Fireteam to turn on Competitive tracking for active teammates and start sessions for the rest of your selected fireteam in one step.',
      },
    ],
  },
  {
    id: '2026-12-08',
    date: 'December 8, 2026',
    title: 'Mid-Session Competitive Tracking',
    changes: [
      {
        type: 'feature',
        text: 'Select Track Comp on an active session to start recording Competitive rank without restarting. If you forget, tracking starts after your first Competitive match and shows when your rank baseline was captured.',
      },
      {
        type: 'improvement',
        text: 'Spot your top Exotic and Legendary weapons at a glance on session cards, with gold and purple names in both light and dark mode.',
      },
      {
        type: 'improvement',
        text: 'Open shared loadouts as DIM templates to recreate a build using your own armor while keeping its Exotic, set bonuses, mods, weapons, and subclass.',
      },
    ],
  },
  {
    id: '2026-12-07',
    date: 'December 7, 2026',
    title: 'Faster Session Pages and a Compact Preview Badge',
    changes: [
      {
        type: 'improvement',
        text: 'Session pages and share previews load match results, fireteam details, and loadout previews together in a smaller download.',
      },
      {
        type: 'improvement',
        text: 'Open the floating Preview badge on a phone or desktop to see the full branch name, backend service, and Firestore database without taking up a row at the top of the page.',
      },
    ],
  },
  {
    id: '2026-12-06',
    date: 'December 6, 2026',
    title: 'One-Click Open in DIM for Loadouts',
    summary:
      'Launch any 1 Trick loadout straight into Destiny Item Manager (DIM) with one click—complete with your weapons, armor, mods, and full subclass setup.',
    changes: [
      {
        type: 'feature',
        text: 'Launch any loadout directly in Destiny Item Manager (DIM) with the new Open in DIM button—preloading your weapons, armor, armor mods, and full subclass setup (Super, abilities, aspects, and fragments) straight into DIM’s Loadout Drawer so you can preview, equip, or save the build in seconds.',
      },
    ],
  },
  {
    id: '2026-11-30',
    date: 'November 30, 2026',
    title: 'Clearer Loadout Merging, Reliable Share Previews & Faster Profiles',
    summary:
      'Merge duplicate session loadouts with unmistakable keep-vs-remove clarity, side-by-side differences, and a dedicated confirmation step—alongside faster public profiles, reliable Discord share previews, and cleaner filter links.',
    changes: [
      {
        type: 'feature',
        text: 'Review every session loadout merge on a dedicated two-step flow showing which loadout is kept vs. removed, side-by-side gear and stat differences, and a one-click Swap Direction control.',
      },
      {
        type: 'improvement',
        text: 'Tell similarly named session loadouts apart at a glance with clearer "Merge Into This Loadout" actions, difference highlights in the picker, and an explicit reminder that merges apply globally across all sessions.',
      },
      {
        type: 'fix',
        text: 'Share session and loadout links in Discord and other apps with fast, reliable rich preview cards instead of blank or timed-out embeds.',
      },
      {
        type: 'fix',
        text: 'Display the complete 1 Trick footer cleanly along the bottom of every shared session and loadout preview image without clipping.',
      },
      {
        type: 'improvement',
        text: 'Automatically refresh shared session preview cards as new matches are recorded, when a session is renamed, or when an active session finishes.',
      },
      {
        type: 'improvement',
        text: 'Load public Guardian profiles, loadouts, and completed sessions faster with improved response caching for guest visits.',
      },
      {
        type: 'fix',
        text: 'Keep Loadouts and Sessions pagination and filter links clean and reliable, automatically recovering malformed or duplicated links so shared URLs always open on the right page.',
      },
    ],
  },
  {
    id: '2026-11-29',
    date: 'November 29, 2026',
    title: 'Fireteam Exclusion Filters & Smoother Mobile Metrics',
    summary:
      'Filter out specific fireteam teammates in Session Games and Metrics to isolate solo or custom squad matches, alongside redesigned map telemetry, trend charts, filters, pagination, and Guardian selection across phones, tablets, and laptops.',
    changes: [
      {
        type: 'feature',
        text: 'Exclude specific fireteam teammates in Session Games and Metrics by clicking a teammate pill twice—making it easy to isolate solo matches or compare custom combinations like playing with one teammate without another.',
      },
      {
        type: 'improvement',
        text: 'Scan map performance more easily on phones, tablets, and small laptops with a redesigned stacked Map Telemetry view showing K/D, Efficiency, Win Rate, and full top loadout names, plus quick info tooltips on Strong Maps and Swap Candidates.',
      },
      {
        type: 'fix',
        text: 'Read decimal chart ticks and match tooltips cleanly on mobile without clipping along the edges, with roomier chart margins and clearer match-window controls.',
      },
      {
        type: 'fix',
        text: 'Pick custom date ranges and filter game modes comfortably on narrow screens with full-width dropdowns and a single-month mobile calendar.',
      },
      {
        type: 'improvement',
        text: 'Navigate pages and controls effortlessly on touchscreens with aligned Previous/Next pagination across Community Sessions, Search, and Map Telemetry, plus larger touch targets and no iOS input zoom.',
      },
      {
        type: 'fix',
        text: 'Read Guardian classes and titles cleanly on small phones without class names truncating, with improved banner contrast and no extra page scrolling on Character Select.',
      },
    ],
  },
  {
    id: '2026-11-28',
    date: 'November 28, 2026',
    title:
      'Clearer Performance Colors, Consistent Metrics & Unified Typography',
    summary:
      'Refined colors, typography, and metric labels across sessions, loadouts, maps, and scoreboards so every stat, gear name, and page header reads cleanly and consistently from mobile to desktop.',
    changes: [
      {
        type: 'improvement',
        text: 'Scan stats, map tables, match scoreboards, gear lists, and editable session or loadout titles more comfortably with crisp, aligned numerals and cleaner display headings across Overview, Sessions, Loadouts, Metrics, and Activity Detail.',
      },
      {
        type: 'improvement',
        text: 'Read consistent metric labels and win-loss records everywhere—K/D, Efficiency, Win Rate, Matches, and W–L records now follow the same format across cards, tables, and charts.',
      },
      {
        type: 'fix',
        text: 'Compare match lines without mental gymnastics—Session game cards now display Kills, Deaths, and Assists in standard K/D/A order matching the Activity Detail scoreboard.',
      },
      {
        type: 'improvement',
        text: 'Read negative performance at a glance—negative win rates, negative win-loss records, downward trend deltas, and Competitive relegations now display in clear red across Overview, Sessions, and Loadouts.',
      },
      {
        type: 'improvement',
        text: 'Track Efficiency (KDA) and Assists with a consistent sky-blue accent across performance trend charts and map breakdowns, keeping yellow reserved for Exotic gear, enhanced weapons, Power levels, and Guardian titles.',
      },
      {
        type: 'fix',
        text: 'Enjoy better readability in dark mode on Loadout Details—class stat radar charts now stay vibrant 1 Trick orange instead of switching to low-contrast blue.',
      },
    ],
  },
  {
    id: '2026-11-27',
    date: 'November 27, 2026',
    title: 'Fireteam Companions on Sessions & Teammate Filtering',
    summary:
      'See who ran with you across every Crucible session, filter both Games and Metrics by one or more teammates at once, and inspect your squad’s K/D and equipped weapons right inside your session game log.',
    changes: [
      {
        type: 'feature',
        text: 'Spot who you queued with directly on session cards with compact fireteam badges showing each teammate, shared match count, and your win-loss record together.',
      },
      {
        type: 'feature',
        text: 'Filter both the Games and Metrics tabs by one or more teammates at once—requiring every selected teammate to be in the match—and jump straight to any teammate’s linked session, even when they swapped Guardians mid-run.',
      },
      {
        type: 'feature',
        text: 'Review fireteam companions inline on shared match rows with their emblem, K/D, subclass, and equipped weapon icons at a glance, while solo sessions stay completely clean and clutter-free.',
      },
    ],
  },
  {
    id: '2026-11-26',
    date: 'November 26, 2026',
    title:
      'Full Match Scoreboards, Enhanced Weapons & One-Click Fireteam Sessions',
    summary:
      'Review every Guardian in a Crucible match side-by-side with a slide-over loadout inspector, spot enhanced weapons and Exotic catalysts at a glance, and launch tracking sessions for your fireteam in one click.',
    changes: [
      {
        type: 'feature',
        text: 'Inspect the full post-game match roster grouped by Alpha and Bravo teams (or standings in Free-for-All modes), complete with emblem, class, light level, K/D/A, efficiency, color-coded fireteam stack bars, dimmed rows for players who left early, and weapon kill summaries for every Guardian.',
      },
      {
        type: 'feature',
        text: 'Spot Guardians tracked in 1 Trick right on the scoreboard with live subclass and exotic armor previews, then tap any highlighted row to open a responsive side drawer (or mobile bottom sheet) to browse full subclass builds, stats, weapon rolls, and switch between multiple tracked players without losing your place.',
      },
      {
        type: 'feature',
        text: 'Spot enhanced weapons, enhanced perks, and Exotic catalysts at a glance with Destiny-style yellow borders and catalyst sockets across Loadout Cards, Loadout Details, Similar Loadouts, and Activity Performance views.',
      },
      {
        type: 'feature',
        text: 'Start tracking sessions for multiple fireteam teammates at once from the Fireteam page, complete with per-teammate Guardian selection and an optional Competitive Score tracking toggle.',
      },
      {
        type: 'feature',
        text: 'Spot which teammates are already tracking at a glance with live status badges on each fireteam card and one-click links straight to their active session.',
      },
      {
        type: 'improvement',
        text: 'Fireteam bulk starts automatically skip teammates who already have an active session and give clear per-player confirmation feedback so no one is double-tracked.',
      },
      {
        type: 'improvement',
        text: 'Load the Fireteam page faster with active session statuses resolved up front in a single pass.',
      },
      {
        type: 'fix',
        text: 'Navigate cleanly between matches and sessions—post-game match reports now show the originating session in the breadcrumb trail, and profile sections like Sessions, Loadouts, Metrics, and Fireteam no longer repeat Overview alongside your Guardian name.',
      },
    ],
  },
  {
    id: '2026-11-25',
    date: 'November 25, 2026',
    title: 'Mobile Loadout Readability, Touch Controls & Tap-to-Open Tooltips',
    summary:
      'Read loadouts effortlessly on your phone with larger text across every build view, hit every weapon, perk, and sub-page control comfortably, and tap any gear, perk, or stat badge to inspect full tooltip details.',
    changes: [
      {
        type: 'fix',
        text: 'Tap any weapon, armor piece, perk socket, kill stat, or set bonus badge on mobile to open and dismiss its tooltip—including tapping gear pills directly on Loadout and Session cards without accidentally leaving the page.',
      },
      {
        type: 'improvement',
        text: 'Read loadout names, weapon titles, subclass headers, armor pieces, and stat breakdowns much more easily on mobile with larger, higher-legibility typography across Loadouts, Overview, Sessions, and Activity views.',
      },
      {
        type: 'improvement',
        text: 'Tap loadout links, weapon perk expanders, perk and mod sockets, sub-page tabs, and loadout filters comfortably on phones with generously sized touch targets.',
      },
    ],
  },
  {
    id: '2026-11-24',
    date: 'November 24, 2026',
    title: 'Faster Page Loads, Snappier Navigation & Reliable Loadout Merging',
    summary:
      'Open 1 Trick faster even after quiet periods, move across Guardian views smoothly without full-screen loading overlays, enjoy steadier real-time session tracking, and merge multiple similar loadouts at once reliably.',
    changes: [
      {
        type: 'improvement',
        text: 'Load Guardian and Loadout Metrics significantly faster with broader match history, more accurate game mode filtering, and a clear indicator when viewing the most recent subset of your tracked matches.',
      },
      {
        type: 'improvement',
        text: 'Get into your Guardian profile, sessions, and loadouts much faster—even when visiting 1 Trick after quiet periods.',
      },
      {
        type: 'improvement',
        text: 'Browse completed Crucible sessions more smoothly with lighter page downloads, loading live match updates only when a session is actively recording.',
      },
      {
        type: 'improvement',
        text: 'Jump between sidebar views, Guardian characters, and Session or Loadout tabs noticeably faster with hover-warmed transitions.',
      },
      {
        type: 'improvement',
        text: 'Filter, sort, and paginate loadouts or switch between Session and Loadout sub-tabs seamlessly—subtle progress indicators replace the full-screen blurred loading overlay so your controls stay accessible.',
      },
      {
        type: 'fix',
        text: 'Eliminated duplicate background page loads and rapid back-to-back refreshes during active sessions for faster, steadier live stat tracking.',
      },
      {
        type: 'fix',
        text: 'Fixed the loadout stats radar chart collapsing on desktop screens so all six stat labels display cleanly without clipping.',
      },
      {
        type: 'fix',
        text: 'Merge multiple similar loadouts at once reliably without hitting unexpected errors.',
      },
      {
        type: 'improvement',
        text: 'Show clearer error details if a loadout merge request fails instead of reporting a generic network error.',
      },
    ],
  },
  {
    id: '2026-11-23',
    date: 'November 23, 2026',
    title:
      'Guardian-Wide Metrics, Map Swap Insights & Active Armor Set Bonuses',
    summary:
      'Explore a dedicated Metrics view across all recorded loadouts with rolling 5-match trends and strong vs. swap-candidate maps, plus inspect active Armor 3.0 set bonuses across loadouts and comparisons.',
    changes: [
      {
        type: 'feature',
        text: 'Open the new Metrics page from your Guardian sidebar to analyze K/D, Efficiency, Win %, and per-map performance across all of your recorded sessions and loadouts in one place.',
      },
      {
        type: 'feature',
        text: 'Spot Strong maps to keep equipped and Swap Candidate maps where a build struggles, complete with one-tap links to your top-performing loadout on each map.',
      },
      {
        type: 'feature',
        text: 'View active Armor Set Bonuses—including 2-piece, 4-piece, and 2+2 split builds—directly alongside your equipped armor on Loadout Details with set names, tier badges, perk icons, and descriptions.',
      },
      {
        type: 'feature',
        text: 'Spot active armor set bonuses at a glance on Loadout Cards with compact set bonus badges and hover or tap tooltips detailing every unlocked perk.',
      },
      {
        type: 'feature',
        text: 'Compare active Armor Set Bonuses when merging Similar Loadouts to immediately see whether candidate loadouts match or differ from your primary build.',
      },
      {
        type: 'improvement',
        text: 'Read performance clearly with Win/Loss match dots and a 5-game rolling average on focused windows, while large All Time histories stay clean with headline summary numbers.',
      },
      {
        type: 'improvement',
        text: 'Browse large Crucible map pools effortlessly on both desktop and mobile with search, Strong/Swap filters, sortable stats, and a clean open mobile layout.',
      },
      {
        type: 'improvement',
        text: 'Jump into Guardian Overview and individual Loadout pages right away—recent sessions and loadout details now appear immediately while top loadouts and similar-build counts load seamlessly in place.',
      },
      {
        type: 'fix',
        text: 'Eliminated misleading drops in long-term performance charts caused by inactive weeks or months between Crucible sessions.',
      },
    ],
  },
  {
    id: '2026-11-22',
    date: 'November 22, 2026',
    title: 'Compact Guardian Switcher & Seamless Tab Swapping',
    summary:
      'Keep the spotlight on your active Guardian with a compact emblem header, one-tap crest tabs, and a quick-swap menu that keeps your place across Loadouts, Sessions, and Fireteam.',
    changes: [
      {
        type: 'improvement',
        text: 'Focus on your active Guardian emblem while keeping your other characters one tap away via stepped crest tabs or the quick Swap menu on desktop and mobile.',
      },
      {
        type: 'improvement',
        text: 'Stay right where you are when switching Guardians—swapping characters from Loadouts, Sessions, or Fireteam now keeps you on that same view instead of resetting to Overview.',
      },
    ],
  },
  {
    id: '2026-11-21',
    date: 'November 21, 2026',
    title: 'Search Guardians by Bungie Name',
    summary:
      'Find any Destiny 2 Guardian directly from the sidebar—jump straight into recorded 1 Trick profiles and character overviews, or share 1 Trick with friends who have not started recording yet.',
    changes: [
      {
        type: 'feature',
        text: 'Search for Guardians by Bungie Name (such as Guardian#1234) directly from the Search link in the sidebar, whether you are signed in or browsing as a guest.',
      },
      {
        type: 'feature',
        text: 'Jump straight into recorded 1 Trick profiles and individual Hunter, Titan, or Warlock character pages directly from search results.',
      },
      {
        type: 'feature',
        text: 'Invite friends who have not recorded on 1 Trick yet with one-click Share 1 Trick and Start Recording prompts on unrecorded Guardian results.',
      },
    ],
  },
  {
    id: '2026-11-17',
    date: 'November 17, 2026',
    title: 'Competitive Division & Score Tracking Across Sessions',
    summary:
      'Opt in to track your Competitive Division rank and score whenever you start a session, and see your starting rank, ending rank, promotions, and net point gain or loss across active and completed sessions.',
    changes: [
      {
        type: 'feature',
        text: 'Enable "Track Competitive Score" when starting a session from your Overview, Sessions, or Fireteam page to automatically snapshot your current Competitive Division rank and points.',
      },
      {
        type: 'feature',
        text: 'See your starting Competitive Division badge and score while your session is live, and review your full start-to-end rank progression, promotions or relegations, and net point delta (+ / - pts) once the session completes.',
      },
    ],
  },
  {
    id: '2026-11-16',
    date: 'November 16, 2026',
    title:
      'One-Click Session Controls, Recent Form Trends & Rich Social Link Previews',
    summary:
      'Start or stop live Crucible sessions directly from your Overview page, track your recent win rate and K/D momentum at a glance, compare your top loadouts side by side, and share rich visual preview cards across Discord, X/Twitter, and iMessage.',
    changes: [
      {
        type: 'feature',
        text: 'Start or stop live Crucible tracking sessions with a single click directly from your Overview page without leaving your dashboard.',
      },
      {
        type: 'feature',
        text: 'See your recent Crucible momentum at a glance with the new Recent Form summary, complete with win rate and K/D trend indicators and quick links to previous sessions.',
      },
      {
        type: 'feature',
        text: 'Share any Session link to automatically display a rich visual summary card featuring your Guardian emblem, session status, total matches, win rate, K/D ratio, and efficiency.',
      },
      {
        type: 'feature',
        text: 'Share any Loadout link to showcase a custom visual build card highlighting your subclass, Kinetic, Energy, and Power weapons, and Exotic armor.',
      },
      {
        type: 'feature',
        text: 'Copy a ready-to-paste Destiny Item Manager (DIM) search query for all of your equipped weapons and armor directly from any Loadout page to quickly highlight and equip your exact build in DIM.',
      },
      {
        type: 'improvement',
        text: 'Compare your top 3 performing loadouts side by side on desktop in a streamlined horizontal layout with a clear "All Modes · Min. 10 Games" qualification badge.',
      },
      {
        type: 'improvement',
        text: 'Switch between Guardians more easily on mobile with a compact character header and jump straight to your Fireteam from the Overview page.',
      },
      {
        type: 'improvement',
        text: 'Shared Activity and Character Overview links now display the Crucible map artwork and your Guardian emblem banner in social previews.',
      },
      {
        type: 'fix',
        text: 'Browser tab titles, descriptions, and shared link previews now update accurately as you navigate across every page and tab.',
      },
    ],
  },
  {
    id: '2026-11-15',
    date: 'November 15, 2026',
    title: 'Similar Loadouts Comparison, Multi-Merge & Faster Mobile Loading',
    summary:
      'Easily find, compare, and batch-merge similar loadouts into a single primary build, inspect gear rolls and stat differences on hover, and enjoy faster page loads on mobile connections.',
    changes: [
      {
        type: 'feature',
        text: 'Filter your loadouts with the new "Has Similar Loadouts" toggle and see at a glance how many similar builds exist directly on each loadout card.',
      },
      {
        type: 'feature',
        text: 'See loadouts that are similar in the new "Similar" tab and merge them together so your stats are more easily tracked—complete with High and Base Similarity groups, one-click Primary target swapping, and a live preview of your combined Matches, Win Rate, and K/D.',
      },
      {
        type: 'improvement',
        text: 'Hover over any gear item, Exotic armor badge, Power weapon badge, or class stat difference to compare weapon perks, armor stat rolls, and stat totals side by side.',
      },
      {
        type: 'improvement',
        text: 'Streamlined session loadout merging to only list compatible builds sharing the same weapons and subclass, with clear status feedback while match history is reassigned.',
      },
      {
        type: 'improvement',
        text: 'Significantly faster Loadouts page and character banner loading on 3G and 4G mobile networks.',
      },
    ],
  },
  {
    id: '2026-08-29',
    date: 'August 29, 2026',
    title: 'Session & Loadout Management & Non-Blocking Updates',
    summary:
      'Easily manage sessions and loadouts with streamlined delete dialogs, instant link sharing, non-blocking form saves, and visual toast notifications.',
    changes: [
      {
        type: 'improvement',
        text: 'Updated the Overview page to feature a single active session or most recent session card instead of listing multiple past sessions.',
      },
      {
        type: 'improvement',
        text: 'Featured an interactive K/D and Efficiency timeline performance graph directly on the session overview page.',
      },
      {
        type: 'improvement',
        text: 'Added class stats radar charts and class armor loadout breakdowns with socket mods and individual stat bars on session views.',
      },
      {
        type: 'improvement',
        text: 'Redesigned Top Loadouts cards to showcase weapon and exotic gear icons along with item names and exotic rarity highlighting.',
      },
      {
        type: 'improvement',
        text: 'Standardized loadout performance metrics (Games, Win Rate, K/D, Efficiency) with HUD labels and positive/negative win rate indicators matching the session cards.',
      },
      {
        type: 'improvement',
        text: 'Enhanced visual identity with a futuristic boxy header font (Iceland) paired with clean body text (Inter) across titles, sidebar branding, and stat callouts.',
      },
      {
        type: 'improvement',
        text: 'Standardized numeric stat callouts (Matches, Win Rate, K/D, Efficiency) and uppercase HUD labels across session feeds, game lists, and metrics summaries for improved readability.',
      },
      {
        type: 'improvement',
        text: 'View comprehensive session performance summaries—including matches played, win rate, K/D ratios, game modes, and top weapons—at a glance directly from the session list.',
      },
      {
        type: 'feature',
        text: 'Easily delete unwanted sessions or loadout snapshots with a quick confirmation prompt.',
      },
      {
        type: 'feature',
        text: 'Share your loadout and session links with a single click and instant clipboard copy feedback.',
      },
      {
        type: 'improvement',
        text: 'Cleaned up session and loadout headers by separating the delete action into a compact trash icon button with a hover description.',
      },
      {
        type: 'improvement',
        text: 'Save session and loadout details seamlessly in the background without losing your place or reloading the page.',
      },
      {
        type: 'improvement',
        text: 'Receive instant visual confirmation via toast notifications whenever you save changes to a session or loadout.',
      },
    ],
  },
  {
    id: '2026-08-28',
    date: 'August 28, 2026',
    title: 'Navigation Suite, Condensed Loadouts & Activity Breakdown',
    summary:
      'Mobile back button with safe history fallbacks, dynamic breadcrumbs featuring real Session and Loadout names, exact sidebar route highlighting, and condensed loadout views.',
    changes: [
      {
        type: 'feature',
        text: 'Added a mobile back button with safe history fallback handling so users can navigate backwards without leaving the app.',
      },
      {
        type: 'feature',
        text: 'Introduced dynamic breadcrumbs displaying actual Session, Loadout, Activity, and Profile names.',
      },
      {
        type: 'improvement',
        text: 'Added exact route matching and visual active state highlighting to the sidebar navigation.',
      },
      {
        type: 'improvement',
        text: 'Directly navigate signed-in users with a selected character to their Overview page from the home landing CTA.',
      },
      {
        type: 'improvement',
        text: 'Improved the Activity page layout and design. Showing more information the user in a more digestible format.',
      },
      {
        type: 'improvement',
        text: 'Renamed categories to make them clearer as to what they lead to.',
      },
      {
        type: 'improvement',
        text: 'Sorted weapons in PlayerCard automatically by Destiny 2 equipment slots (Kinetic → Energy → Power) and kills.',
      },
      {
        type: 'fix',
        text: 'Fixed weapon card width constraints to allow full-width grid column alignment across screen breakpoints.',
      },
    ],
  },
  {
    id: '2026-08-25',
    date: 'August 25, 2026',
    title: 'Community Sessions & Modernized Date Formatting',
    summary:
      'Browse PvP sessions across Guardians with pagination, filter active vs completed runs, and enjoy faster, error-free date rendering.',
    changes: [
      {
        type: 'feature',
        text: 'Introduced paginated Sessions page with status filters for active and completed runs.',
      },
      {
        type: 'improvement',
        text: 'Updated Top Loadouts empty states to explain actions to the user',
      },
      {
        type: 'improvement',
        text: 'Renamed public tracking feed to "Sessions" and user profile logs to "My Sessions".',
      },
      {
        type: 'fix',
        text: 'Eliminated server hydration mismatches and modernized relative time formatting.',
      },
    ],
  },
];
