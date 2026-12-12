# Weapons (from weapons/*.lua + projectiles/*.lua)

| Weapon | Ammo | Rate | Damage | Effective range | Notes |
|---|---|---|---|---|---|
| M16 | 25 | 7.5/s auto | 15 | 75-200 m atten | default weapon, tight spread |
| Beretta | 12 | 5/s semi | 15 | 40-80 m atten | pistol, no spread, fast reload |
| Shotgun | 10 | 1.5/s | 15×3=45 max | 15-30 m atten | 15 pellets, 6.5° spread |

Damage attenuates linearly from `attenStart` to `maxRange`. Recoil adds
aim error per shot (M16 +0.75°, Beretta +3°, Shotgun +10°) recovering at
7.5°/s. Enemy versions share stats but with per-enemy aim error.

Melee (both player and thugs): strike & kick, 15 damage, ~1.6 m reach,
front 120° arc — but a hit from **behind** deals 115 (the +100 backstab
bonus in player_base.lua). Stealth kills are the fastest takedown.
