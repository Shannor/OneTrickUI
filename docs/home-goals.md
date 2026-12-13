# Crucible goals on Home

The equipped loadout gives players something familiar when they land on Home.
Crucible goals give them a reason to start their next session.

Keep **Equipped Build** and its **Start a session** button at the top of the owner
view. Keep **Recent Crucible** under the equipped gear and place **Crucible goals**
directly below it. Goal actions are secondary to starting a session. A player can
start tracking whether or not they have picked a goal.

## Before the first tracked match

### Recent Crucible history is available

Offer only the starter goals returned by the Goals API. For the demo Hunter with
a 2.00 K/D and 50% win rate, the section reads:

> **Crucible goals**
>
> **Aim for a 2.10 K/D** over 20 tracked matches. Your recent K/D is 2.00.
>
> **Set K/D goal**
>
> **Aim for a 55% win rate** over 20 tracked matches. Your recent win rate is 50%.
>
> **Set win-rate goal**

Setting a starter goal saves it in one click and replaces the suggestion with
the active goal. With zero tracked matches, show the target and **0 of 20
matches tracked · Waiting for your first match**. Display the first measured
value when eligible matches arrive.

### No history or tracked matches

> **Crucible goals**
>
> Play a Crucible match in your first session to see your K/D and get a starter goal.

The equipped gear and **Start a session** action are already visible above this
copy. A player who has a target in mind can use a secondary **Set your own goal**
action.

## Returning with active goals

| Goal | Current | Target | Tracked matches |
| --- | ---: | ---: | ---: |
| Rolling K/D | 1.60 | 2.10 | 2 of 20 |
| Rolling win rate | 50% | 70% | 2 of 20 |

Display the current value as soon as the API provides one. Use the tracked count
to show how much of the rolling window has filled. Render percentages from the
API's fractional win-rate values. Stack the goal rows on narrow screens and
keep the current value, target, and tracked count readable together.

While a goal is active, offer **Edit target** and **Archive goal** under a
secondary management action. A custom goal lets the player choose K/D or win
rate, enter a target, and use the default 20-match window or choose a window of
1 to 50 matches. Allow up to three active goals per character.

When the API marks a goal complete, show **Goal reached** with the recorded
result and a **Set another goal** action. A new tracked match, a full window,
and a value at or above the target are required for completion.

## Data and rollout

- Load goals independently of the equipped loadout and session control. Refresh
  the suggestions after Recent Crucible populates the cache if goals arrived
  first. Use the Goals API empty-data signal after the requests settle and use a
  retry state for a failed goal request.
- Scope goal data and actions to the owner and selected character. Refresh the
  goal list after goal mutations and when the player returns from a session.
- Generate the UI client from the rolling goals API once the backend contract is
  available on the integration base. [Backend PR #128](https://github.com/Shannor/OneTrick/pull/128)
- The first pass covers rolling K/D and win rate. Connect Focus Loadout goals
  after the pinning and coaching work lands.

## Verify the implementation

- Open Home with an equipped loadout and a recent baseline. Adopt a goal in one
  click, then confirm that **Start a session** still starts the existing flow.
- Repeat with an empty baseline and zero tracked matches. Check the empty copy,
  then record the first match and verify that goals can use it.
- Return to Home with a partial window, a completed goal, and a custom win-rate
  goal. Check actual values, counts, and completion on desktop and mobile.
- Delay the Goals API and visit as a public viewer. Check that the owner can
  still start a session immediately and that the viewer sees no goal controls.
