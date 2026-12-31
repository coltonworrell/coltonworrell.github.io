# coltonworrell.github.io

Colton Worrell's project site: playable builds and downloads. Everything in this repository is public.

## Change the site

1. Edit `src/` (pages, project tabs, styles) or `public/` (files served as they are).
2. Look at it: `node tools/build.mjs`, then `node tools/serve.mjs` and open http://localhost:4173. No packages to install.
3. Commit and push to `master`. The **Deploy site** workflow puts it online in about two minutes.

| Path | What it is |
| --- | --- |
| `src/pages/*.html` | One page each. The first line holds its title and address. |
| `src/layout.html` | The frame around every page. |
| `src/projects.json` | Every project, in tab order. `"gated": true` puts it on the Workshop page, behind the passkey. `"alsoInWorkshop": true` gives a public project a second tab there, with the text of `src/projects/<id>.workshop.html`. `"ownTab": true` leaves a gated project out of the Workshop because the main menu in `src/layout.html` links straight to it. |
| `src/projects/<id>.html` | What a project's tab says. `{{play}}` and `{{downloads}}` mark where the build goes. |
| `tools/publish.ps1` | Puts a project's new build on the site. |
| `tools/collect/<id>.ps1` | Where that project's build comes from. |
| `builds/` | Finished builds on this PC. Git ignores it; the uploaded copies are files of the GitHub release `builds`. |

## Project builds

Projects live in their own folders and send their builds here:

```powershell
C:\Git\coltonworrell.github.io\tools\publish.ps1 <id>
```

This collects the build, checks it for private things, uploads it and starts the deploy. With `-Background` it returns at once and writes the result to `builds\<id>.log`. With `-LocalOnly` it uploads nothing, so you can look at it first.

`publishOn` in `src/projects.json` says what starts it:

- `commit`: a commit or merge on the project's main branch, through a git hook. `tools/install-hooks.ps1` adds the hooks. Run it again on a new PC or after cloning a project anew.
- `build`: the project's own release script (`release.ps1 itch` for Resilience, `tools\export-friends-pack.ps1` for Minecraft Party, `src\build.ps1` for LemnisCouch).
- `hand`: nothing does. Run the command after a change.

When a project gains or loses a feature, also update its tab in `src/projects/<id>.html`.

### Add a project

1. Add it to `src/projects.json` and write `src/projects/<id>.html`.
2. Write `tools/collect/<id>.ps1`. It gets the project's folder and an output folder, fills `web\` (needs an `index.html` and relative addresses) or `downloads\`, and returns the version and download names.
3. Check it: `tools\publish.ps1 <id> -LocalOnly`, then build and look.
4. Run `tools\install-hooks.ps1` for `commit`, or call `publish.ps1 <id> -Background` at the end of the project's build script.
5. Add an `AGENTS.md` to the project like the ones in the other projects.

## Rules

- No street address, phone number, birthday, names of family members, PC names, network addresses or keys. `tools/scan.ps1` stops builds that contain them; its list of names is `tools/private-words.txt`, which stays out of git. If it finds something, fix the project. Do not weaken the scan.
- The passkey only keeps casual visitors out. The files behind it are public to anyone who looks for them, so nothing secret goes there either.
- The site is about the projects only. No resume, employer, job titles, testimonials or biography: Colton took them off on purpose.
- Pushes and publishing use the GitHub account `coltonworrell`, also while another account is active in `gh`. `tools/install-hooks.ps1` sets that up.
- KidTube's download is a build without its update key (`-PkidPublic`). Never upload the APKs from its own releases.
