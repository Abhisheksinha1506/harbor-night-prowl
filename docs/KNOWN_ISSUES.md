# Known Issues
- No cut scenes (source has scripted intro/harbor_area_cut_scene_1 Lua).
- No audio (original had 3D positional audio + material footstep sounds).
- Vision is deterministic cone+distance+light; original used probabilistic
  light-effect model — close but not identical.
- Enemy fight "sequences" are simplified to strafe/shoot/melee/evade/retreat
  rather than the scripted event timelines in harbor_area.lua.
- Ammo reserve is unlimited (mags refill on reload); original tracked
  shellsRemaining across clips.
