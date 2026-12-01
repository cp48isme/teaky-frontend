# Where is…

One line per thing a person can see, from rev 43 to rev 49: what you are looking for → where → the page and how you get there → who sees it. A shop has **one shell**: the floor's menu on the left (the production screens, and **Settings** at its foot, where Company, Team, Admin, Floor, Portals, Hotel orders, Notifications, Integrations, Stripe and the Audit Trail live as tabs). A hotel's buyers see **the ordering page** (the hotel's own page). The Teaky **dashboard** is the platform operator's alone. Words in bold are the words on the screen. The search box on the Help page looks through this table and the four walks.

## One shell — where you land and how you get around

| What you are looking for | Shell | Page (how you get there) | Who sees it |
|---|---|---|---|
| Where you land after signing in | the one shell | **Batches** for a shop with a floor; **Settings → Portals** for a shop with portals and no floor; the read-only sign-in lands on **Batches** too | staff |
| The shop's settings | the one shell | **Settings** at the foot of the menu, or the round button with your initials → **Settings** | staff (a read-only sign-in has none) |
| The old addresses (`/settings/…`, `/portals/…`, `/orders/…`) | — | they still open: each goes to its place in the one shell | everyone |
| This manual | everywhere | the **?** in the header, or **Help** in the footer of every page | everyone |
| Your **Account**: change password, **Sessions**, **Sign out everywhere** | everywhere | the round button with your initials → **Account** (the floor also has **Account · sign out** at the foot of its menu; the ordering page has **Account** in its header) | everyone |
| **Theme: System / Light / Dark** | the one shell | the round button with your initials → **Theme** | everyone on the floor |
| The shop's own mark and **Powered by Teaky** | the one shell | the dark bar at the top of every page | everyone on the floor |

## What each page is for — the line under its title

| Page | Its sentence (the Teaky Floor Guide's line, as the screen shows it) |
|---|---|
| **All Channel Orders** | Every line from every channel, the moment it arrives. For anyone asking what has come in and what it waits on. |
| **Batches** | The press schedule: pooled lines grouped by stock into runs of 24. For whoever decides what prints next. |
| A batch's page | One batch in full: its lines, what goes with it, its actions, its proposals, its record. |
| **Push out** | The one confirmed decision that sends a batch to the press and to DocketManager. |
| **Proposals** | Asking before doing: an action with a reason, applied when a person approves it. |
| **Held** | Lines that cannot move yet, grouped by who clears them. |
| **Stocked goods** | The pick list: catalogue items picked from the shelf and shipped, never printed. |
| **Products** | The product library and its stock rulings, with who ruled what. |
| **Floor** | This device's station: scan each batch ticket when it arrives and when it leaves. |
| **Settings** → **Company** | The shop's name, mark and contact details; the reply-to on every invitation. |
| **Settings** → **Team** | Invite people and set what they see. |
| **Settings** → **Admin** | Members, roles, and the ledger of every admin act. |
| **Settings** → **Audit Trail** | Every recorded act on the shop, newest first. |

The other pages (Where did this order go, Floor settings, Notifications, Integrations, Stripe, Portals, Hotel orders) carry a provisional line until the Guide names them.

## Orders, batches and what happens to them

| What you are looking for | Shell | Page (how you get there) | Who sees it |
|---|---|---|---|
| Every order from every channel, with its **Lane** (Press run / Stocked goods), **Customer** and tags | the floor | **All Channel Orders** | printer admin; the read-only sign-in |
| **Where did this order go** (its units, scans, what was pushed, what it waits on) | the floor | **All Channel Orders** → the order's **where** link | printer admin; read-only |
| A batch: its lines, what goes with it (job ticket, imposed sheet, art), its actions, its proposals, its audit trail | the floor | **Batches** → the card or the row → the batch page | printer admin; read-only reads |
| Batches as **Cards** or a **List**; **Open · Pushed out · Done · All**; the search | the floor | **Batches** | printer admin; read-only |
| **Push out** a batch: the files, the empty positions and the Docket order shown first; one **Confirm** | the floor | the batch page → **Push out** → the confirmation page | printer admin |
| Whether a push-out is **sent to DocketManager or only recorded** (the Docket send switch) | the floor | the banner on the push-out page; the switch itself is **Settings** → **Integrations** | printer admin |
| **Mark done** (a batch finished by hand, with a reason) | the floor | the batch page → **Mark done…** | printer admin |
| A **half batch** (12 positions), and what stays / what goes back to the pool | the floor | the batch page → **Propose a short run** → the proposal | printer admin |
| **Proposals**: propose with a reason, approve, decline, withdraw; **Waiting** and **Decided** | the floor | **Proposals** in the floor's menu (the one home; **Batches** shows "N proposals waiting →"); a batch's own proposals on its page | printer admin; read-only reads |
| Propose something for a **held order** without finding it again | the floor | **Held** → the order's **Propose…** link (opens the form on the Proposals page, filled in) | printer admin |
| Why an action was **refused** | the floor | in words, beside the button that was pressed | printer admin |
| **Held** orders: stock unknown, two stocks, oversize, proof not approved, missing art; **Split by stock**, **Always split** | the floor | **Held** | printer admin |
| Tags on an order: the chips, the filter, editing them | the floor | **All Channel Orders** and **Batches** (the row's editor); the hotel order's page → **Details** | printer admin |
| **Tags by customer** (the rule intake applies) | Settings | **Settings** → **Floor** → **Tags by customer** | printer admin |
| **Stocked goods**: to pick / picked, **Mark picked…**, the shipping row file | the floor | **Stocked goods** | printer admin |
| The **stock ruling** for a product (the one dropdown; the history behind **Details**) | the floor | **Products** | printer admin |
| The station page: **Scan with the camera**, **Arrived** / **Done**, **hold this batch** | the floor | **Floor** | printer admin |
| **Batches opens as** Cards or List for the whole shop; **Bridge writes batch files** off / on | Settings | **Settings** → **Floor** | printer admin |

## Settings — the hotels, the orders they place, the team, the shop

| What you are looking for | Shell | Page (how you get there) | Who sees it |
|---|---|---|---|
| Hotel orders: search by **order #, RGI # or portal**; **Missing RGI order #**; **Held for proof** | Settings | **Settings** → **Hotel orders**; an order opens on the floor's order page with the list as the way back | every staff role |
| **RGI order #**, **Download Invoice**, the order's tags | the order page | the hotel order → **Details** | staff |
| **Proofs**: Submit Proof, Approve with Signature, Reject | the order page | the hotel order → **Proofs** | printer admin, sales roles |
| **Costs and gross profit** | the order page | the hotel order → the costs panel | staff with costs (never buyers) |
| The hotels: a portal's details, **Set once** classification and share rate, **Invite Users**, **Manage Products**, **Open storefront** | Settings | **Settings** → **Portals** → the hotel (first in the tabs for a shop with no floor) | every staff role |
| The team: **Invite Team Member**, roles, **Edit**, **Admin…**; **Revoke** an invitation | Settings | **Settings** → **Team** | printer admin invites; others read |
| Members' state, last sign-in, sessions; **Deactivate / Reactivate / Change role / Remove** as proposals; **Resend / Revoke** an invitation; the **Second approver** switches | Settings | **Settings** → **Admin** | printer admin only |
| The shop's **Company** page: name, logo, contact details (the address staff invitations reply to) | Settings | **Settings** → **Company** | printer admin edits; others read |
| **Notifications** and their preferences | Settings | the bell → **View all**, or **Settings** → **Notifications** | every staff role |
| **Integrations** (DocketManager and its send switch, QuickBooks) | Settings | **Settings** → **Integrations** | printer admin |
| The **Audit Trail** (filters, **Export CSV / JSON**) | Settings | **Settings** → **Audit Trail**; a batch's own trail is on its page | printer admin |
| The Teaky **Dashboard** (Active Portals, Orders, Revenue, Pending Proofs, **Held for proof**), **Quotes**, **Analytics**, **Agents**, **Messages** | the Teaky dashboard | signing in as the platform operator | the platform operator (Teaky) alone |
| **Report a bug**, **Privacy**, **Terms**, **Contact Teaky**, **Help** | everywhere | the footer of every page | everyone |

## The ordering page

| What you are looking for | Shell | Page (how you get there) | Who sees it |
|---|---|---|---|
| **Products**, a product's packs and artwork, **Cart**, **Checkout**, **My Orders**, an order's groups and **Proof: pending / approved**, **Reorder** | the ordering page | the hotel's page → its header | the hotel's buyers |
| Signing in; a forgotten password | — | **Sign in** (`/login`) | everyone |

*Not on any screen (nothing to point at):* the production export, the bridge's history upload, the security headers, the access matrix, the scanners, the probe rows, the critical-path suite, the OpenAPI types, the frontend pin.
