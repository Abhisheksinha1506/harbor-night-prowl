# Enemies — the Harbor Area roster

All 12 fielded thugs from `levels/harbor_area.lua` (13 defined; one is a
cut-scene decoy). Each has patrol path/idle post, weapon, and AI knobs
(stupidity, aggressiveness, chicken, shootDelay, aimInaccuracy,
healthLowThreshold, hearingLimit, visionLimit).

| Thug | Weapon | Post | Notes |
|---|---|---|---|
| Exit Guard | M16 | pier exit patrol | toughest, covers the goal |
| Backup | M16 | NE yard | fast shootDelay 0.3, aim err 10 |
| Jack | M16 | north container yard | long vision 40-55 m |
| George | Shotgun | forklift corner (idle) | shotgun ambush |
| Tim | Shotgun | sand fence patrol | |
| Bert | Beretta | storage SE patrol | low hp threshold → retreats |
| Sam | Shotgun | south yard patrol | retreats when hurt (chicken .2) |
| Shooter | Shotgun | west yard patrol | max aggression |
| Joe | Shotgun | storage north patrol | max aggression |
| Hart | Beretta | storage east aisle | very alert (hearing .45, vision .05) |
| Bill | Beretta | sand pile patrol | easiest to sneak (hearing .25) |
| Ronald | Beretta | south idle post | stationary target |

AI states (thug_AI.lua): **patrol** along waypoint loops with head-turning
scans → **alert** on sight/noise, investigates last-known position for up
to 20 s → **fight**: closes to ~14 m, strafes, fires in bursts, melees
inside 1.6 m, evades, and retreats toward spawn when hp drops below its
threshold and the chicken roll succeeds.
