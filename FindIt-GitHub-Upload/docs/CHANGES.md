# Problems found and how they were fixed

This version is the result of a full review of FindIt. Each fix in the first table is covered by an automated test in [`tests/improvements.test.js`](../tests/improvements.test.js) or was checked in the browser.

## Main problems

| # | Problem | Fix | Code |
|---|---|---|---|
| 1 | After a search, the admin panel could show the name of one report with the details of another. An admin could approve or delete the wrong one. | Details and buttons appear only for the record that is open. A search closes the open record. | `frontend/src/pages/Admin.jsx`: `select`, `filterList` |
| 2 | If only one student confirmed a direct collection, nobody could finish or cancel it. | The student can undo a confirmation. The admin can complete or cancel the collection, with a reason saved in the audit log. | `backend/features/collections.js`: `Undo`; `backend/features/admin.js`: `changeClaim` |
| 3 | Selecting Approve on an item awaiting collection silently rejected its approved claim. | The server refuses this and the button is no longer shown. | `backend/features/admin.js`: `changeReport` |
| 4 | Photos were stored in the same 12 MB document as all other data. About 80 large photos could stop every save, including sign-in. | Photos have their own collection. Existing photos are moved automatically. Sign-in keeps working near the limit. | `backend/store.js`: `migratePhotos`, `transact` |
| 5 | Anyone could register with an invented university email and see published items. | Items and photos are visible only after an administrator verifies the student. | `backend/helpers/records.js`: `requireVerified` |
| 6 | The login limit could be shared by all visitors on Vercel, so one person could block others. | Wrong passwords are counted per account and network address, in the database. An account also has a total limit for attackers who change address. | `backend/core.js`: `attemptKey`; `backend/app.js`: `clientIp` |
| 7 | The MongoDB package had a critical security advisory. | Updated to version 7.9 or later. | `package.json` |

## Smaller problems

| Problem | Fix |
|---|---|
| Editing a Stationery report as admin cleared its category | The admin form uses the same category list as students |
| Numbers on the admin dashboard had no labels | Every card has a label and opens the matching list |
| A short network problem erased the claim being typed | Background updates no longer replace the open page |
| Lost and Found tabs on the Claims page opened all reports | Each tab opens its own list |
| A claim from an archived student could be approved | Archiving a student cancels their claims |
| A broken link such as `#/%` showed an empty page | It opens the home page |

## Code organisation

The backend rules were in one file of about 1,000 lines. They are now split by feature in `backend/features/` and `backend/helpers/`. Both main folders have a guide: [frontend](../frontend/README.md) and [backend](../backend/README.md).

## New features

- WhatsApp contact between the owner and finder, visible only to those two students after claim approval and consent from both
- Public support WhatsApp number, set by the administrator
- Password change, and a new recovery code issued by the administrator after an ID check
- Photos in lists, and notifications that open the related item
- Help page, site icon and a new design for computers and phones

## Known limits

- All text records share one database document. This suits a university project; a much larger system would use separate collections.
- Email codes need an email service. Without one, the administrator verifies each student.
