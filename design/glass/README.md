# Glass design (source of truth for the app look)

Exported from the design canvas, section "10. Шилэн дизайн: таны видео дэвсгэртэй".

- `GlassReception.dc.html` - staff web dashboard (reception / admin / doctor roles), 1440x810
- `PatientGlass.dc.html` - patient app (/app), 390x844
- `MainGlass.dc.html` - public online booking (/book), 390x844
- `bg-loop.mp4` - moving background video (looped, muted), now at `public/media/bg-loop.mp4`
- `bg-poster.jpg` - still frame of the video (poster / reduced-motion fallback), now at `public/media/bg-poster.jpg`

In the .dc.html files: `/_blob/fe0ca5c2...` = bg-loop.mp4, `/_blob/36f53d2d...` = bg-poster.jpg.
The other /_blob/ ids (d1-d5) are demo doctor photos; real photos come from the database.
These files are design references, not app code.
