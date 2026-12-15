<div align="center">

# FormPulse Enterprise — Client Intake Portal Prototype

**A front-end prototype for branded client questionnaires, intake portals, and an admin-style client directory.**

![HTML](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/Vanilla%20JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=111111)
![Node.js](https://img.shields.io/badge/Node.js-static%20server-339933?style=flat-square&logo=nodedotjs&logoColor=white)

</div>

---

## Overview

FormPulse is an interactive UI prototype for an L&D/client-intake workflow. It demonstrates how an internal team could create branded questionnaires, review a client directory, preview a client-facing portal, and guide a respondent through a multi-step form.

The repository currently contains a static front end and a small Node.js file server. It is intended for local demonstration and interface exploration, not production use.

## Prototype features

- Admin-style dashboard with summary cards, recent activity, and a client directory.
- Client search, status filtering, and sorting.
- Form builder flow with client branding, logo preview, and sample question schema.
- Client portal preview with multi-step questionnaire state.
- Direct portal links using query-string client IDs.
- Light and dark theme styling.
- UI feedback for publishing and export actions.

## Important limitations

This is a front-end prototype. The current implementation uses in-memory sample data and simulated interactions:

- The admin session is pre-authenticated in the client-side state; the login screen is not real authentication.
- Client records and questionnaire responses are not stored in a database.
- Portal creation changes in-memory state and is not persisted between server restarts or page reloads.
- PDF and CSV export controls currently show interface feedback; they do not generate real export files.
- Sample client names, response counts, and audit entries are demo data, not live customer records.
- The local Node.js server serves files; it does not provide a production API or authorization layer.

Do not use this prototype to collect real personal, financial, health, or other sensitive client information.

## Run locally

### Requirements

- Node.js 18 or later

### Start the static server

```bash
git clone https://github.com/yehia-official/hi.git
cd hi
node server.js
```

Open http://localhost:3000 in your browser.

### Sample client portals

The server prints the following direct links when it starts. They use the same IDs as the in-memory client records in app.js:

| Sample client | Local URL |
|---|---|
| Apex Global Financial | http://localhost:3000/?client=cli_101 |
| Nexa Health Systems | http://localhost:3000/?client=cli_102 |
| Vertex Capital Partners | http://localhost:3000/?client=cli_103 |
| Lumina Global Tech | http://localhost:3000/?client=cli_104 |

## Project files

```text
hi/
├── index.html   # Admin dashboard and application shell
├── form.html    # Client-facing intake form
├── app.js       # Demo state, navigation, form flows, and UI interactions
├── styles.css   # Shared dashboard styles
├── server.js    # Small Node.js static file server
└── vercel.json  # Static hosting rewrites
```

## Author

[Yehia Mohammed](https://github.com/yehia-official)