# Battle and strike effects

Geometric paper, drawn in SVG over the map (`codebase/src/features/fx/`),
clipped to the province outline plus 6 px. Cosmetic only: not saved, never read
by the sim. Spec: FLAGS_AND_FX_SPEC.md section 2.

| Effect | Started by |
|---|---|
| ground, air, missile, naval, drone, artillery, nuclear | the strike feed (P-018) |
| ground, looped | a march stopped against an enemy we are at war with |
| unrest, looped | a live insurgency |
| coup | a coup or failed coup, at the capital |
| terror | an assassination, at the capital (no terror-attack feed yet) |

About 5 s at speed 1 (3.5 s and 2.5 s faster). Scorch stays 30 game days,
wasteland 365. Reduced motion shows a still of the aftermath.

**Review:** run the dev server and add `?fx=1`; the panel plays any effect on the
selected province (or your capital), with the outcome you pick.

![ground](img/fx/ground.jpg)
![air](img/fx/air.jpg)
![nuclear](img/fx/nuclear.jpg)
![coup](img/fx/coup.jpg)
