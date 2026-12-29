# Tripo prompts for the body model

**Replaced 2026-12-28.** The app's body is no longer the Tripo model. Josh wanted each muscle to be a whole piece that
lifts off a skeleton, and Tripo makes one shape at a time with no way to fit 40 muscles to one set of bones. The app
now uses BodyParts3D (`tools/body/build.py`, credit in the README). This page is kept for the history; the prototype
still uses the Tripo body.

Recommendation: generate **one whole body** and colour its muscle groups in code. That avoids generating 14
separate pieces that won't match in style, scale or fit, and it skips Blender.

How the code side works: on load, each vertex is assigned to the nearest muscle-group anchor point (the same anchor
positions as the prototype's mannequin), using the vertex normal to tell front from back (chest vs upper back,
quads vs hamstrings). Each group then gets its tier colour, and a tap picks the face under the finger, which gives
its group. Clear muscle definition in the model makes the boundaries look right.

Plan: the free plan is enough to start. Models are public and CC BY 4.0, so the app credits Tripo and the model
on its About screen. Pro ($15.90/month) makes models private and removes the attribution need. Only worth it if
you'd rather the model not be public.

## Main prompt (text to 3D)

> Stylized athletic adult male figure, full body, standing in A-pose with arms angled 30 degrees away from the
> torso and feet shoulder-width apart, palms facing forward. Clearly defined major muscle groups: pectorals,
> deltoids, biceps, triceps, forearms, abdominals, obliques, trapezius, latissimus dorsi, lower back, glutes,
> quadriceps, hamstrings, calves. Smooth sculpted surface, like a bronze statue or a stylized game character
> sculpt. No clothing, no hair, no facial detail, simple smooth head. Single uniform matte material.
> Symmetrical. Clean, watertight mesh.

Negative prompt (if the form offers one):

> clothing, hair, text, logo, base, pedestal, props, weapon, skin texture, realistic face, exposed organs,
> skeleton, cartoon proportions, chibi

Settings:

- **Output:** GLB.
- **Texture:** off, or plain. Colour comes from the app.
- **Mesh:** smooth or quad if offered; aim for 20,000 to 60,000 faces so it stays light on a phone.
- **Style:** the default realistic style, not cartoon.
- Generate 3 or 4 variants, then pick the one with the cleanest muscle separation and an A-pose (arms clear of
  the body).

If the text result looks generic, try **image to 3D** instead, from a reference image of an écorché or statue
whose licence allows it. Generating the image first in an image tool also works.

## Alternative: one piece per muscle group

Only if the whole-body route gives muddy boundaries. Use the same style words each time and ask for the left
side only; the app mirrors it. Each piece needs scaling and positioning by hand afterwards, which is the main
cost.

| Group | Prompt core (add the style words above) |
| --- | --- |
| Chest | single pectoralis major muscle, left side, anatomical shape |
| Front shoulders | anterior deltoid muscle, left side |
| Rear shoulders | posterior deltoid muscle, left side |
| Upper back | trapezius muscle, upper and middle fibres, both sides as one piece |
| Lats | latissimus dorsi muscle, left side |
| Lower back | erector spinae muscle group, lumbar region, both sides as one piece |
| Abs | rectus abdominis with obliques, front abdominal wall as one piece |
| Biceps | biceps brachii muscle, left arm |
| Triceps | triceps brachii muscle, left arm |
| Forearms | forearm flexor and extensor muscles, left forearm as one piece |
| Glutes | gluteus maximus muscle, left side |
| Quads | quadriceps femoris group, left thigh front as one piece |
| Hamstrings | hamstring muscle group, left thigh back as one piece |
| Calves | gastrocnemius and soleus, left lower leg back as one piece |

You'd also need a plain body base (the main prompt with "smooth mannequin, no muscle definition") for the pieces
to sit on.

## What happened (2026-12-06)

Round 1 with the prompt above gave four bodybuilder-style figures in a T-pose, all with a sculpted brief.
Josh is 6'4" and about 220 lb, so round 2 asked for a "tall lean athletic ... rower and swimmer build", arms
hanging at 30 degrees, and "featureless sculpture like a store mannequin" (Tripo's content filter rejects
plainer wording for the hips). Josh picked round-2 body 7 (seed 7707). Abs still came out more cut than asked,
and a faint brief line remains. API notes: `https://openapi.tripo3d.ai/v3`, `POST /generation/text-to-model`,
model `v3.1-20260211`, `texture:false`, `face_limit:40000`, 10 credits each.

## After generating

Put the chosen GLB in the project files, or commit it to `prototype/models/`. A session then wires it into the
prototype.
