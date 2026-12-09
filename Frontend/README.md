# StagePass Frontend

Next.js App Router application for the StagePass interfaces. The frontend calls
the separate Express API; all database access belongs in `../Backend`.

Copy `.env.example` to `.env.local`, install dependencies with `npm install`,
then run `npm run dev` to serve the frontend at `http://localhost:3000`.

Run `npm run lint` and `npx tsc --noEmit` to validate changes. Production builds
require `NEXT_PUBLIC_API_BASE_URL` to be set to the HTTPS API URL; for a local
production build, set it to `https://api.example.com/api` before running
`npm run build`.

## Illustrative event photography

These locally stored WebP images are illustrative stock photography, not official
documentation of the named StagePass events. Each linked Pexels source page marks
the image as free to download under the Pexels License.

| Local asset | Photographer | Source |
| --- | --- | --- |
| `public/stagepass-acoustic-stage.webp` | Alena Darmel | [Acoustic guitar performance](https://www.pexels.com/photo/man-playing-acoustic-guitar-7715347/) |
| `public/stagepass-indie-band.webp` | Pavel Danilyuk | [Indie band on stage](https://www.pexels.com/photo/a-band-performing-on-the-stage-7803619/) |
| `public/stagepass-jazz-sax.webp` | cottonbro studio | [Saxophone performance](https://www.pexels.com/photo/person-holding-brass-saxophone-9418650/) |
| `public/stagepass-festival-crowd.webp` | Vishnu R Nair | [Concert crowd](https://www.pexels.com/photo/people-at-concert-1105666/) |
| `public/stagepass-night-crowd.webp` | Tomáš Malík | [Night concert crowd](https://www.pexels.com/photo/people-watching-a-concert-2990835/) |
| `public/stagepass-dj-console.webp` | Israyosoy S. | [DJ in a club](https://www.pexels.com/photo/dj-playing-on-console-in-a-club-20612481/) |
| `public/stagepass-soul-crowd.webp` | Wolfgang | [Concert audience](https://www.pexels.com/photo/photo-of-people-clapping-2747448/) |
| `public/stagepass-folk-performance.webp` | Rene Terp | [Live band performance](https://www.pexels.com/photo/woman-playing-guitar-1327426/) |

Assets are resized and served as WebP from the existing `public` directory.
