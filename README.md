# portfolio_profile

Personal portfolio of Pyae Phyo Maung. It is a static site in `public/`, deployed on Vercel.

## Live project demos

Each project on the Projects page can be tried in the browser at `/demos/<project>/`:

| Demo | Source | Backend |
| --- | --- | --- |
| `demos/restaurant` | restaurant_ordering_system | `demos/_mocks/restaurant.js` |
| `demos/cosmic` | A-Node.js-MySQL-backend-system-powering-a-gamified-wellness-platform | `demos/_mocks/cosmic.js` |
| `demos/retail` | Retail_Transaction_System | `demos/_mocks/retail.js` + precomputed `api/*.json` |
| `demos/internship` | InternshipSystem (Java Swing) | rebuilt by hand in HTML/JS |
| `demos/cybervault` | CyberVault-Security-Landing-Page | none needed |

The demos use each project's own frontend files. The real projects need a Node.js server
and a database, so a small in-browser server (`demos/_shared/demo-kit.js`) answers their
`fetch()` calls instead. It uses the same routes and rules as the original, with sample
data kept in `localStorage`. A floating bar in each demo links back to the portfolio,
resets the data and shows a short guide.

To rebuild the demos after a project changes, download the repos into one folder and run:

```
node tools/build-demos.mjs <folder containing the repos>
```

The InternshipSystem port (`public/demos/internship/`) and the mocks in `public/demos/_mocks/`
are written by hand and are not touched by the build.

`vercel.json` turns on `cleanUrls`, so `/demos/restaurant/dashboard` serves `dashboard.html`,
just like the Express routes did.
