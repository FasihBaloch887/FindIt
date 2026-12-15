# FindIt project structure

```text
FindIt/
├── frontend/                 React + Vite user interface
│   ├── index.html            HTML entry page
│   ├── vite.config.js        Vite development/build configuration
│   └── src/
│       ├── App.jsx           Main app, navigation, session state
│       ├── api.js            Calls the backend API
│       ├── styles.css        Original responsive design styles
│       ├── components/       Shared layout, buttons, cards, fields
│       └── pages/            Account, Reports, Claims, Admin
├── backend/                  Node.js + Express backend
│   ├── app.js                Express app and request handling
│   ├── core.js               Main API/business rules by feature section
│   ├── index.js              Local Express server
│   └── store.js              Memory, local-file, and MongoDB storage
├── api/
│   └── [...route].js         Vercel serverless API entry point
├── tests/                    Backend workflow tests
├── docs/                      Viva guide, deployment notes, test results
├── design-reference/          Original design reference screenshots
├── .env.example               Safe example environment variables
├── package.json               Commands and dependencies
└── vercel.json                Vercel build/output configuration
```

The original visual design and feature behavior are retained. `frontend/` and `backend/` are separate. The small `api/` folder is required by Vercel so online API requests can reach Express.
